from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import Match, Meeting, User
from ..serializers import busy_user_ids, load_pairs, meeting_cards, meeting_out
from ..services import matching

router = APIRouter(prefix="/meetings", tags=["meetings"])


def _my_meeting(db: Session, meeting_id: str, user: User) -> Meeting:
    meeting = db.get(Meeting, meeting_id)
    if meeting is None:
        raise HTTPException(status_code=404, detail="미팅을 찾을 수 없습니다.")
    if user.id not in (meeting.a_user_id, meeting.b_user_id):
        raise HTTPException(status_code=403, detail="이 미팅의 참석자가 아닙니다.")
    return meeting


@router.get("")
def list_meetings(user: User = Depends(current_user), db: Session = Depends(get_db)):
    meetings = db.execute(
        select(Meeting)
        .where(or_(Meeting.a_user_id == user.id, Meeting.b_user_id == user.id))
        .order_by(Meeting.created_at.desc())
        .limit(100)
    ).scalars().all()
    if not meetings:
        return []
    ids = {uid for m in meetings for uid in (m.a_user_id, m.b_user_id)}
    pairs = load_pairs(db, ids)
    busy = busy_user_ids(db, ids)
    match_ids = dict(
        db.execute(select(Match.meeting_id, Match.id).where(Match.meeting_id.in_([m.id for m in meetings]))).all()
    )
    cards = meeting_cards(db, meetings)
    return [
        meeting_out(db, m, user.id, with_messages=False, pairs=pairs, busy=busy, match_id=match_ids.get(m.id), cards=cards)
        for m in meetings
    ]


@router.get("/{meeting_id}")
def get_meeting(meeting_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return meeting_out(db, _my_meeting(db, meeting_id, user), user.id)


@router.post("/{meeting_id}/step")
def step_meeting(meeting_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """미팅 한 스텝 진행 (발언 1개 → … → 양쪽 평가 → 약속 초안·매칭), 참석자 누구나 호출 가능"""
    meeting = _my_meeting(db, meeting_id, user)
    if meeting.status in ("running", "judging", "planning"):
        matching.step(db, meeting_id)
        db.expire_all()
        meeting = db.get(Meeting, meeting_id)
    return meeting_out(db, meeting, user.id)
