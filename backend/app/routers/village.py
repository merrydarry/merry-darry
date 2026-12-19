from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import Match, Meeting, Photo, Rudolph, User
from ..schemas import ScoutIn
from ..security import read_session
from ..serializers import busy_user_ids, get_rudolph, meeting_out, public_rudolph
from ..services import intro_cards, matching

router = APIRouter(tags=["village"])

MAX_RESIDENTS = 40


def _optional_user_id(authorization: Optional[str]) -> Optional[str]:
    if authorization and authorization.lower().startswith("bearer "):
        payload = read_session(authorization[7:].strip())
        if payload:
            return payload["u"]
    return None


@router.get("/village")
def village(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    """마을 주민(온보딩을 마친 루돌프들) — 로그인 없이 조회 가능, 로그인 시 내 루돌프에 is_me 표시"""
    me_id = _optional_user_id(authorization)
    rows = db.execute(
        select(User, Rudolph)
        .join(Rudolph, Rudolph.user_id == User.id)
        .where(User.onboarded.is_(True))
        # 나 → 실제 사용자 → 데모 주민 순, 그 안에서는 최근 가입 순
        .order_by((User.id == (me_id or "")).desc(), User.is_demo.asc(), User.created_at.desc(), User.id)
        .limit(MAX_RESIDENTS)
    ).all()
    busy = busy_user_ids(db)
    residents = [public_rudolph(user, rudolph, me_id, user.id in busy) for user, rudolph in rows]
    stats = {
        "residents": db.execute(select(func.count()).select_from(User).where(User.onboarded.is_(True))).scalar_one(),
        "meetings": db.execute(select(func.count()).select_from(Meeting)).scalar_one(),
        "matches": db.execute(select(func.count()).select_from(Match)).scalar_one(),
    }
    return {"residents": residents, "stats": stats}


@router.post("/scout")
def scout(body: Optional[ScoutIn] = None, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """내 루돌프 출근: 고른 자기소개서를 들고, pgvector로 후보를 찾아 1순위와 미팅 개설

    - card_id가 없으면 기본 소개서
    - 고른 소개서로만 상대 루돌프와 대화하고 궁합 계산
    - instant(시연 모드): 데모 주민과의 미팅을 이 요청 안에서 마치고 매칭 메일까지 발송
    """
    if not user.onboarded:
        raise HTTPException(status_code=400, detail="루돌프가 아직 주인님을 파악하지 못했습니다. 프로필과 브리핑을 먼저 완료해 주세요.")
    running = matching.active_meeting_for(db, user.id)
    if running is not None:
        return {"meeting": meeting_out(db, running, user.id), "candidates": []}
    # 서로 수락하면 상대에게 사진이 공개되므로, 새 미팅은 사진을 등록한 주인만 가능
    if not user.is_demo and db.get(Photo, user.id) is None:
        raise HTTPException(status_code=400, detail="프로필 사진을 먼저 등록해 주세요.")

    rudolph = get_rudolph(db, user)
    card = intro_cards.resolve(db, user, body.card_id if body is not None else None)
    instant = body is not None and body.instant
    if instant:
        found = matching.find_instant_partner(db, user, rudolph, card=card)
        if found is None:
            raise HTTPException(
                status_code=400, detail="시연 모드로 만날 데모 주민이 없습니다. 시연 모드를 끄고 출근시켜 주세요."
            )
        candidates = [found]
    else:
        candidates = matching.find_candidates(db, user, rudolph, limit=3, card=card)
    if not candidates:
        raise HTTPException(
            status_code=404,
            detail="지금은 새로 만나 볼 루돌프가 없습니다. 마을에 새 주민이 오면 다시 출근시켜 주세요.",
        )
    partner, _partner_rudolph, similarity = candidates[0]
    meeting = matching.create_meeting(db, user, partner, similarity, card=card)
    if instant:
        matching.run_instant(db, meeting)
    db.commit()

    busy = busy_user_ids(db)
    return {
        "meeting": meeting_out(db, meeting, user.id),
        "candidates": [
            {"rudolph": public_rudolph(c_user, c_rudolph, user.id, c_user.id in busy), "similarity": int(round(sim))}
            for c_user, c_rudolph, sim in candidates
        ],
    }
