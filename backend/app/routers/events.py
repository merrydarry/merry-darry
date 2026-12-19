"""커뮤니티 모임 — 누구나 호스트 가능, 모임이 열리면 루돌프들이 관심사에 맞는 주인에게 알림으로 제안"""
from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import Event, EventMessage, EventParticipant, Notification, User
from ..schemas import CardPick, ChatIn
from ..serializers import busy_user_ids, get_rudolph, iso, load_pairs, public_rudolph
from ..services import events as svc
from ..services import intro_cards
from ..services.cards import owner_card

log = logging.getLogger("merrydarry.events")
router = APIRouter(prefix="/events", tags=["events"])

MAX_TAGS = 6
MAX_TAG_LENGTH = 12  # 프론트 칩 입력(CHIP_MAX_LENGTH)과 같은 값


class EventIn(BaseModel):
    title: str = Field(max_length=200)
    description: str = Field(default="", max_length=4000)
    category: str = Field(default="기타", max_length=60)
    tags: list[str] = Field(default_factory=list)
    date: str
    time: str
    place: str = Field(default="", max_length=300)
    capacity: int
    # 호스트가 이 모임에 내놓을 자기소개서 (없으면 기본 소개서)
    card_id: Optional[str] = Field(default=None, max_length=36)


def _fail(message: str, status: int = 422) -> None:
    raise HTTPException(status_code=status, detail=message)


def _clean_input(body: EventIn) -> dict[str, Any]:
    title = re.sub(r"\s+", " ", body.title).strip()
    if not 2 <= len(title) <= 60:
        _fail("모임 이름은 2~60자로 입력해 주세요.")
    description = body.description.replace("\r", "").strip()
    if len(description) > 1000:
        _fail("모임 소개는 1000자 이하로 입력해 주세요.")
    category = re.sub(r"\s+", " ", body.category).strip()[:20] or "기타"
    tags: list[str] = []
    for raw in body.tags:
        tag = re.sub(r"\s+", " ", str(raw)).strip().lstrip("#").strip()
        if len(tag) > MAX_TAG_LENGTH:
            _fail(f"키워드는 {MAX_TAG_LENGTH}자 이하로 입력해 주세요.")
        if tag and tag not in tags:
            tags.append(tag)
    if len(tags) > MAX_TAGS:
        _fail(f"태그는 최대 {MAX_TAGS}개까지 달 수 있습니다.")
    try:
        date = datetime.strptime(body.date.strip(), "%Y-%m-%d").strftime("%Y-%m-%d")
    except ValueError:
        _fail("날짜는 YYYY-MM-DD 형식으로 입력해 주세요.")
    if date < svc.today():
        _fail("지난 날짜로는 모임을 열 수 없습니다.")
    try:
        time = datetime.strptime(body.time.strip(), "%H:%M").strftime("%H:%M")
    except ValueError:
        _fail("시간은 HH:MM 형식으로 입력해 주세요.")
    place = re.sub(r"\s+", " ", body.place).strip()
    if not 1 <= len(place) <= 80:
        _fail("장소는 1~80자로 입력해 주세요.")
    if not 2 <= body.capacity <= 50:
        _fail("정원은 2~50명 사이로 정해 주세요.")
    return {
        "title": title, "description": description, "category": category, "tags": tags,
        "date": date, "time": time, "place": place, "capacity": int(body.capacity),
    }


def _get_event(db: Session, event_id: str) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="모임을 찾을 수 없습니다.")
    return event


def _open_events(db: Session) -> list[Event]:
    return list(db.execute(select(Event).where(Event.status != "cancelled")).scalars().all())


@router.get("")
def list_events(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """취소된 모임은 빼고 다가오는 모임을 날짜순으로, 지난 모임은 맨 뒤 (최근에 끝난 것부터)"""
    today = svc.today()
    events = _open_events(db)
    upcoming = sorted((e for e in events if e.date >= today), key=lambda e: (e.date, e.time, e.created_at))
    past = sorted((e for e in events if e.date < today), key=lambda e: (e.date, e.time), reverse=True)
    return svc.events_out(db, upcoming + past, user)


@router.post("")
def create_event(body: EventIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not user.onboarded:
        raise HTTPException(status_code=400, detail="루돌프 채용(프로필·브리핑)을 마친 뒤에 모임을 열 수 있습니다.")
    data = _clean_input(body)
    card = intro_cards.get_owned(db, user, body.card_id) if body.card_id else None
    event = Event(host_id=user.id, **data)
    svc.embed_event(event)
    db.add(event)
    db.flush()
    # 호스트는 자동 참가
    db.add(EventParticipant(event_id=event.id, user_id=user.id, card_id=card.id if card is not None else None))
    db.flush()

    db.commit()  # 모임 자체는 여기서 확정 (아래 '루돌프들의 탐색'이 실패해도 개최는 유효)

    try:
        notified, invited_ids = svc.fan_out(db, event, user)
    except Exception:  # noqa: BLE001
        log.exception("event %s fan-out failed", event.id)
        db.rollback()
        notified, invited_ids = 0, []

    pairs = load_pairs(db, invited_ids)
    busy = busy_user_ids(db, invited_ids) if invited_ids else set()
    invited = [public_rudolph(*pairs[uid], user.id, uid in busy) for uid in invited_ids if uid in pairs]
    return {"event": svc.event_out(db, event, user), "notified": notified, "invited": invited}


@router.post("/scout")
def scout_events(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """내 루돌프가 열려 있는 모임 중 관심사에 맞는 것을 최대 3개 알림으로 제안 (여러 번 불러도 같은 모임은 한 번만 제안)"""
    rudolph = get_rudolph(db, user)
    if not user.onboarded or rudolph.self_vec is None:
        raise HTTPException(status_code=400, detail="루돌프가 아직 주인님을 파악하지 못했습니다. 프로필과 브리핑을 먼저 완료해 주세요.")
    today = svc.today()
    mine = set(db.execute(select(EventParticipant.event_id).where(EventParticipant.user_id == user.id)).scalars())
    already = {
        data.get("event_id")
        for data in db.execute(
            select(Notification.data).where(Notification.user_id == user.id, Notification.kind == "event_suggestion")
        ).scalars()
        if isinstance(data, dict)
    }
    events = {e.id: e for e in _open_events(db) if e.date >= today}
    fresh = [e for e in events.values() if e.host_id != user.id and e.id not in mine and e.id not in already]
    counts = {e.id: svc.joined_count(db, e.id) for e in fresh}
    fresh = [e for e in fresh if counts[e.id] < e.capacity]

    ranked = [row for row in svc.rank_events(db, user, rudolph, fresh) if row[1] >= svc.MIN_SCORE][:6]
    candidates = [(svc.event_dict(event), score, hits) for event, score, hits in ranked]
    owner = owner_card(user, rudolph)
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않음

    picks, engine = svc.pick_events(owner, candidates)
    created_ids: list[str] = []
    for info, score, reason in picks:
        try:
            if svc.push_suggestion(db, user.id, info, score, reason, engine, source="scout"):
                created_ids.append(info["id"])
        except IntegrityError:  # pragma: no cover
            db.rollback()
    db.commit()

    # 응답: 새로 찾은 모임을 앞에, 그 뒤로 전에 제안했고 아직 열려 있는(참가 전) 모임
    earlier = [eid for eid in already if eid in events and eid not in mine and eid not in created_ids]
    earlier.sort(key=lambda eid: (events[eid].date, events[eid].time))
    out = svc.events_out(db, [events[eid] for eid in created_ids + earlier], user)
    return {"suggestions": [e for e in out if e["status"] == "open"], "created": len(created_ids)}


@router.get("/{event_id}")
def get_event(event_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return svc.event_out(db, _get_event(db, event_id), user)


@router.post("/{event_id}/join")
def join_event(
    event_id: str, body: Optional[CardPick] = None, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    """모임 참여: 고른 자기소개서를 들고 참가 (이미 참가 중이면 들고 온 소개서만 교체)

    - 이 모임의 참가자에게는 고른 소개서의 사진과 소개만 공개
    - card_id가 없으면 기본 소개서
    """
    card = intro_cards.get_owned(db, user, body.card_id) if body is not None and body.card_id else None
    # 정원 경쟁 방지: 모임 행을 잠근 뒤 인원 집계
    event = db.execute(select(Event).where(Event.id == event_id).with_for_update()).scalar_one_or_none()
    if event is None:
        raise HTTPException(status_code=404, detail="모임을 찾을 수 없습니다.")
    row = db.get(EventParticipant, (event.id, user.id))
    if row is not None and card is not None:
        row.card_id = card.id
    if row is None:
        if event.status == "cancelled":
            raise HTTPException(status_code=409, detail="취소된 모임입니다.")
        if event.date < svc.today():
            raise HTTPException(status_code=409, detail="이미 지난 모임입니다.")
        count = svc.joined_count(db, event.id)
        if count >= event.capacity:
            raise HTTPException(status_code=409, detail="정원이 찼습니다.")
        db.add(EventParticipant(event_id=event.id, user_id=user.id, card_id=card.id if card is not None else None))
        db.flush()
        host = db.get(User, event.host_id)
        if host is not None:
            svc.push_joined(db, event, host, user, count + 1)
    db.commit()
    return svc.event_out(db, event, user)


@router.delete("/{event_id}/join")
def leave_event(event_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    event = _get_event(db, event_id)
    if event.host_id == user.id:
        raise HTTPException(status_code=400, detail="호스트는 모임에서 나갈 수 없습니다. 모임을 취소해 주세요.")
    row = db.get(EventParticipant, (event.id, user.id))
    if row is not None:
        db.delete(row)
        db.commit()
    return svc.event_out(db, event, user)


@router.delete("/{event_id}", status_code=204)
def cancel_event(event_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    event = _get_event(db, event_id)
    if event.host_id != user.id:
        raise HTTPException(status_code=403, detail="호스트만 모임을 취소할 수 있습니다.")
    if event.status != "cancelled":
        event.status = "cancelled"
        svc.push_cancelled(db, event, user)
        db.commit()
    return Response(status_code=204)


# ── 모임 채팅방 ─────────────────────────────────────────────────────────────
# - 지금 참가 중인 사람(호스트 포함)만 읽고 쓰기 → 참여를 취소하면 바로 못 봄
# - 취소된 모임은 읽기만


CHAT_LIMIT = 200


def _member_event(db: Session, event_id: str, user: User) -> Event:
    event = _get_event(db, event_id)
    if db.get(EventParticipant, (event.id, user.id)) is None:
        raise HTTPException(status_code=403, detail="모임에 참여한 분만 채팅방에 들어갈 수 있습니다.")
    return event


def _event_chat(db: Session, event: Event, me: User) -> dict[str, Any]:
    rows = db.execute(
        select(EventMessage)
        .where(EventMessage.event_id == event.id)
        .order_by(EventMessage.created_at.desc(), EventMessage.id.desc())
        .limit(CHAT_LIMIT)
    ).scalars().all()
    rows = list(reversed(rows))
    pairs = load_pairs(db, {m.sender_id for m in rows})
    messages = []
    for m in rows:
        sender = pairs.get(m.sender_id)
        messages.append(
            {
                "id": m.id,
                "sender_id": m.sender_id,
                "nickname": sender[0].nickname if sender else "떠난 주민",
                "style": public_rudolph(*sender, me.id, False)["style"] if sender else None,
                "is_host": m.sender_id == event.host_id,
                "content": m.content,
                "created_at": iso(m.created_at),
            }
        )
    return {"messages": messages, "read_only": event.status == "cancelled"}


@router.get("/{event_id}/chat")
def get_event_chat(event_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _event_chat(db, _member_event(db, event_id, user), user)


@router.post("/{event_id}/chat")
def post_event_chat(event_id: str, body: ChatIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    event = _member_event(db, event_id, user)
    if event.status == "cancelled":
        raise HTTPException(status_code=409, detail="취소된 모임에서는 메시지를 보낼 수 없습니다.")
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="메시지를 입력해 주세요.")
    db.add(EventMessage(event_id=event.id, sender_id=user.id, content=content))
    db.commit()
    return _event_chat(db, event, user)
