"""로그인 — 구글 계정 하나로만 (가입과 로그인이 같은 절차)"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Rudolph, User
from ..profile import DEFAULT_STYLE, default_profile
from ..schemas import GoogleIn
from ..security import session_token
from ..serializers import me_out
from ..services import google_auth
from ..services.google_auth import GoogleIdentity

router = APIRouter(prefix="/auth", tags=["auth"])

# 화면의 닉네임 입력 칸과 같은 길이
NICKNAME_MAX = 12


@router.get("/config")
def config():
    """화면이 구글 로그인 버튼을 그릴 때 쓰는 공개 설정 (클라이언트 ID는 비밀 값 아님)"""
    return {"google_client_id": settings.google_client_id}


def _by_sub(db: Session, sub: str) -> Optional[User]:
    return db.execute(select(User).where(User.google_sub == sub)).scalar_one_or_none()


def _by_email(db: Session, email: str) -> Optional[User]:
    return db.execute(select(User).where(User.email == email)).scalar_one_or_none()


def _claim_legacy(legacy: User, who: GoogleIdentity) -> User:
    """구글 로그인 도입 전에 이메일로 만든 계정을 이 구글 계정에 연결"""
    if legacy.is_demo:
        raise HTTPException(status_code=403, detail="데모 주민 계정으로는 로그인할 수 없습니다.")
    if legacy.google_sub:
        raise HTTPException(status_code=409, detail="이 이메일은 이미 다른 구글 계정에 연결되어 있습니다.")
    if not who.authoritative:
        # 구글이 주소의 현재 소유를 보증하지 않는 계정: 남의 예전 계정을 넘겨받지 못하도록 차단
        raise HTTPException(
            status_code=409,
            detail="같은 이메일로 만든 예전 계정이 있어 자동으로 연결할 수 없습니다. Gmail 계정으로 로그인해 주세요.",
        )
    legacy.google_sub = who.sub
    return legacy


def _sign_in(db: Session, who: GoogleIdentity) -> tuple[User, bool]:
    """구글 계정에 해당하는 사용자 반환 (없으면 생성) — (사용자, 새로 만들었는지)"""
    user = _by_sub(db, who.sub)
    if user is not None:
        # 구글 쪽 이메일 변경 반영 (다른 계정이 쓰는 주소면 기존 값 유지)
        if user.email != who.email and _by_email(db, who.email) is None:
            user.email = who.email
        return user, False

    legacy = _by_email(db, who.email)
    if legacy is not None:
        return _claim_legacy(legacy, who), False

    nickname = who.name[:NICKNAME_MAX].strip() or "주인님"
    user = User(email=who.email, google_sub=who.sub, nickname=nickname, profile=default_profile())
    db.add(user)
    db.flush()
    db.add(Rudolph(user_id=user.id, name=f"{nickname} 비서", style=dict(DEFAULT_STYLE), tone="formal"))
    return user, True


@router.post("/google")
def google_login(body: GoogleIn, db: Session = Depends(get_db)):
    """구글 로그인 버튼이 돌려준 ID 토큰으로 로그인 — 처음 온 계정은 그 자리에서 가입"""
    try:
        who = google_auth.verify(body.credential)
    except google_auth.GoogleAuthError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)

    try:
        user, created = _sign_in(db, who)
        db.commit()
    except IntegrityError:
        # 같은 계정의 첫 로그인이 동시에 들어온 경우: 먼저 만들어진 쪽 사용
        db.rollback()
        user, created = _by_sub(db, who.sub), False
        if user is None:
            raise HTTPException(status_code=409, detail="로그인을 처리하지 못했습니다. 다시 시도해 주세요.")
    return {"token": session_token(user.id), "me": me_out(db, user), "created": created}
