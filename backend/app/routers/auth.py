from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Rudolph, User
from ..profile import DEFAULT_STYLE, default_profile
from ..schemas import LoginIn, SignupIn, TokenIn
from ..security import magic_token, read_token, session_token
from ..serializers import me_out
from ..services import mailer

router = APIRouter(prefix="/auth", tags=["auth"])

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_email(raw: str) -> str:
    email = raw.strip().lower()
    if not _EMAIL.match(email):
        raise HTTPException(status_code=422, detail="이메일 형식을 확인해 주세요.")
    return email


@router.post("/signup")
def signup(body: SignupIn, db: Session = Depends(get_db)):
    email = _clean_email(body.email)
    nickname = body.nickname.strip()
    if not 1 <= len(nickname) <= 20:
        raise HTTPException(status_code=422, detail="닉네임은 1~20자로 입력해 주세요.")
    if db.execute(select(User.id).where(User.email == email)).first():
        raise HTTPException(status_code=409, detail="이미 가입된 이메일입니다. 로그인해 주세요.")

    user = User(email=email, nickname=nickname, profile=default_profile())
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="이미 가입된 이메일입니다. 로그인해 주세요.")
    db.add(Rudolph(user_id=user.id, name=f"{nickname} 비서", style=dict(DEFAULT_STYLE), tone="formal"))
    db.commit()
    return {"token": session_token(user.id), "me": me_out(db, user)}


@router.post("/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    email = _clean_email(body.email)
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="가입되지 않은 이메일입니다. 먼저 루돌프를 채용해 주세요.")
    if user.is_demo:
        raise HTTPException(status_code=403, detail="데모 주민 계정으로는 로그인할 수 없습니다.")

    if settings.smtp_configured:
        url = f"{settings.app_url}/magic?token={magic_token(user.id)}"
        subject, html, text = mailer.magic_link_mail(user.nickname, url)
        row = mailer.deliver(db, user, subject, html, text)
        db.commit()
        if row.status != "sent":
            raise HTTPException(status_code=502, detail="로그인 메일 발송에 실패했습니다. 잠시 후 다시 시도해 주세요.")
        return {"sent": True}
    # SMTP 미설정(개발 모드): 메일 확인 없이 바로 로그인
    return {"token": session_token(user.id), "me": me_out(db, user)}


@router.post("/magic")
def magic(body: TokenIn, db: Session = Depends(get_db)):
    payload = read_token(body.token, "magic")
    if not payload:
        raise HTTPException(status_code=400, detail="로그인 링크가 만료되었거나 올바르지 않습니다.")
    user = db.get(User, payload["u"])
    if user is None:
        raise HTTPException(status_code=404, detail="존재하지 않는 계정입니다.")
    return {"token": session_token(user.id), "me": me_out(db, user)}
