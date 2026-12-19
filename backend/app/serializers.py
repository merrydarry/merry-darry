"""ORM → 프론트엔드 계약(JSON) 변환."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Iterable, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .models import ChatMessage, Document, Match, Meeting, MeetingMessage, Outbox, Photo, Rudolph, User
from .profile import DEFAULT_STYLE, TONES, normalise_profile, normalise_style
from .services.cards import briefing_is_current

ACTIVE_STATUSES = ("running", "judging", "planning")


def iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def get_rudolph(db: Session, user: User) -> Rudolph:
    rudolph = db.get(Rudolph, user.id)
    if rudolph is None:
        rudolph = Rudolph(user_id=user.id, name=f"{user.nickname} 비서", style=dict(DEFAULT_STYLE), tone="formal")
        db.add(rudolph)
        db.flush()
    return rudolph


def _briefing_trusted(user: User, rudolph: Rudolph) -> bool:
    """이 브리핑을 주인에 대한 사실로 보여 줘도 되는가 (cards.Owner.trusted_briefing과 같은 기준)."""
    return bool(rudolph.briefing) and (
        bool(user.is_demo)
        or briefing_is_current(rudolph.briefing, user.nickname, user.gender, normalise_profile(user.profile))
    )


def clean_briefing(user: User, rudolph: Rudolph) -> Optional[dict[str, Any]]:
    briefing = rudolph.briefing
    if not briefing:
        return None
    return {
        "one_liner": str(briefing.get("one_liner", "")),
        "selling_points": [str(x) for x in briefing.get("selling_points") or []],
        "cautions": [str(x) for x in briefing.get("cautions") or []],
        "pitch": str(briefing.get("pitch", "")),
        # 예전 형식이거나 그 뒤 프로필·자료가 바뀐 브리핑. 화면은 내용을 숨기고 새로 받아 온다.
        "stale": not _briefing_trusted(user, rudolph),
    }


def photo_path(key: Optional[str]) -> Optional[str]:
    return f"/api/photos/{key}" if key else None


def photo_urls(db: Session, user_ids: Iterable[str]) -> dict[str, str]:
    """user_id → '/api/photos/<key>'. 사진이 없는 사람은 결과에 없다."""
    ids = list({uid for uid in user_ids})
    if not ids:
        return {}
    rows = db.execute(select(Photo.user_id, Photo.key).where(Photo.user_id.in_(ids))).all()
    return {user_id: f"/api/photos/{key}" for user_id, key in rows}


def me_out(db: Session, user: User) -> dict[str, Any]:
    rudolph = get_rudolph(db, user)
    docs = db.execute(
        select(Document).where(Document.user_id == user.id).order_by(Document.created_at.desc())
    ).scalars().all()
    return {
        "id": user.id,
        "email": user.email,
        "nickname": user.nickname,
        "gender": user.gender,
        "seeking": user.seeking,
        "contact": user.contact or "",
        "onboarded": bool(user.onboarded),
        "photo_url": photo_urls(db, [user.id]).get(user.id),
        "profile": normalise_profile(user.profile),
        "rudolph": {
            "name": rudolph.name,
            "style": normalise_style(rudolph.style),
            "tone": rudolph.tone if rudolph.tone in TONES else "formal",
            "briefing": clean_briefing(user, rudolph),
        },
        "documents": [
            {"id": d.id, "filename": d.filename, "chunks": d.chunks, "chars": d.chars, "created_at": iso(d.created_at)}
            for d in docs
        ],
    }


def _one_liner(user: User, rudolph: Rudolph) -> str:
    if _briefing_trusted(user, rudolph) and rudolph.briefing.get("one_liner"):
        return str(rudolph.briefing["one_liner"])
    p = normalise_profile(user.profile)
    bits = [p["job"]] if p["job"] else []
    if p["hobbies"]:
        bits.append(f"{p['hobbies'][0]} 좋아함")
    return ", ".join(bits) or "루돌프가 아직 주인님을 파악 중입니다"


def public_rudolph(user: User, rudolph: Rudolph, me_id: Optional[str], in_meeting: bool) -> dict[str, Any]:
    p = normalise_profile(user.profile)
    return {
        "user_id": user.id,
        "nickname": user.nickname,
        "rudolph_name": rudolph.name,
        "style": normalise_style(rudolph.style),
        "tone": rudolph.tone if rudolph.tone in TONES else "formal",
        "one_liner": _one_liner(user, rudolph),
        "job": p["job"],
        "region": p["region"],
        "age": p["age"],
        "mbti": p["mbti"],
        "is_demo": bool(user.is_demo),
        "is_me": user.id == me_id,
        "status": "meeting" if in_meeting else "idle",
    }


def load_pairs(db: Session, user_ids: Iterable[str]) -> dict[str, tuple[User, Rudolph]]:
    ids = list({uid for uid in user_ids})
    if not ids:
        return {}
    rows = db.execute(
        select(User, Rudolph).join(Rudolph, Rudolph.user_id == User.id).where(User.id.in_(ids))
    ).all()
    return {user.id: (user, rudolph) for user, rudolph in rows}


def busy_user_ids(db: Session, user_ids: Optional[Iterable[str]] = None) -> set[str]:
    """진행 중인 미팅에 들어가 있는 사용자."""
    stmt = select(Meeting.a_user_id, Meeting.b_user_id).where(Meeting.status.in_(ACTIVE_STATUSES))
    if user_ids is not None:
        ids = list(user_ids)
        stmt = stmt.where(or_(Meeting.a_user_id.in_(ids), Meeting.b_user_id.in_(ids)))
    busy: set[str] = set()
    for a_id, b_id in db.execute(stmt).all():
        busy.add(a_id)
        busy.add(b_id)
    return busy


def message_out(m: MeetingMessage) -> dict[str, Any]:
    return {
        "id": m.id,
        "seq": m.seq,
        "speaker_id": m.speaker_id,
        "content": m.content,
        "sources": [
            {"label": str(s.get("label", "")), "snippet": str(s.get("snippet", ""))} for s in (m.sources or [])
        ],
        "engine": m.engine,
        "created_at": iso(m.created_at),
    }


def meeting_out(
    db: Session,
    meeting: Meeting,
    me_id: Optional[str],
    with_messages: bool = True,
    pairs: Optional[dict[str, tuple[User, Rudolph]]] = None,
    busy: Optional[set[str]] = None,
    match_id: Optional[str] = "__lookup__",
) -> dict[str, Any]:
    pairs = pairs or load_pairs(db, [meeting.a_user_id, meeting.b_user_id])
    active = meeting.status in ACTIVE_STATUSES
    if busy is None:
        busy = {meeting.a_user_id, meeting.b_user_id} if active else busy_user_ids(db, [meeting.a_user_id, meeting.b_user_id])
    a_user, a_rud = pairs[meeting.a_user_id]
    b_user, b_rud = pairs[meeting.b_user_id]
    messages: list[dict[str, Any]] = []
    if with_messages:
        rows = db.execute(
            select(MeetingMessage).where(MeetingMessage.meeting_id == meeting.id).order_by(MeetingMessage.seq)
        ).scalars().all()
        messages = [message_out(m) for m in rows]
    if match_id == "__lookup__":
        match_id = db.execute(select(Match.id).where(Match.meeting_id == meeting.id)).scalar_one_or_none()
    return {
        "id": meeting.id,
        "room_no": meeting.room_no,
        "status": meeting.status,
        "a": public_rudolph(a_user, a_rud, me_id, a_user.id in busy),
        "b": public_rudolph(b_user, b_rud, me_id, b_user.id in busy),
        "turn": meeting.turn,
        "max_turns": meeting.max_turns,
        "similarity": int(round(meeting.similarity or 0)),
        "messages": messages,
        "verdict_a": meeting.verdict_a,
        "verdict_b": meeting.verdict_b,
        "plan": meeting.plan,
        "score": meeting.score,
        "match_id": match_id,
        "engine": meeting.engine,
        "created_at": iso(meeting.created_at),
        "finished_at": iso(meeting.finished_at),
    }


def chat_out(m: ChatMessage) -> dict[str, Any]:
    return {"id": m.id, "sender_id": m.sender_id, "content": m.content, "created_at": iso(m.created_at)}


def chat_list(db: Session, match_id: str) -> list[dict[str, Any]]:
    rows = db.execute(
        select(ChatMessage).where(ChatMessage.match_id == match_id).order_by(ChatMessage.created_at, ChatMessage.id)
    ).scalars().all()
    return [chat_out(m) for m in rows]


def match_out(
    db: Session,
    match: Match,
    me: User,
    meeting: Optional[Meeting] = None,
    pairs: Optional[dict[str, tuple[User, Rudolph]]] = None,
    photos: Optional[dict[str, str]] = None,
) -> dict[str, Any]:
    meeting = meeting or db.get(Meeting, match.meeting_id)
    pairs = pairs or load_pairs(db, [match.a_user_id, match.b_user_id])
    if photos is None:
        photos = photo_urls(db, [match.a_user_id, match.b_user_id])
    i_am_a = match.a_user_id == me.id
    partner_id = match.b_user_id if i_am_a else match.a_user_id
    me_user, me_rud = pairs[me.id]
    partner_user, partner_rud = pairs[partner_id]
    busy = busy_user_ids(db, [me.id, partner_id])
    my_verdict = (meeting.verdict_a if i_am_a else meeting.verdict_b) if meeting else None
    connected = match.status == "connected"
    return {
        "id": match.id,
        "meeting_id": match.meeting_id,
        "room_no": meeting.room_no if meeting else 0,
        "status": match.status,
        "me": public_rudolph(me_user, me_rud, me.id, me.id in busy),
        "partner": public_rudolph(partner_user, partner_rud, me.id, partner_id in busy),
        "my_decision": match.a_decision if i_am_a else match.b_decision,
        "partner_decision": match.b_decision if i_am_a else match.a_decision,
        "score": int(meeting.score or 0) if meeting else 0,
        "plan": meeting.plan if meeting else None,
        "headline": str((my_verdict or {}).get("headline", "")),
        # 연락처는 양쪽 주인이 모두 수락해 connected가 된 뒤에만 내보낸다.
        "partner_contact": (partner_user.contact or "연락처 미등록") if connected else None,
        "my_contact": me_user.contact or "",
        # 사진은 매칭 화면에서만, 매칭이 살아 있는 동안(pending·connected)만 당사자에게 공개한다.
        "partner_photo_url": None if match.status == "declined" else photos.get(partner_id),
        "my_photo_url": photos.get(me.id),
        "partner_gender": partner_user.gender if partner_user.gender in ("male", "female", "other") else "other",
        "created_at": iso(match.created_at),
        "connected_at": iso(match.connected_at),
    }


def match_detail_out(db: Session, match: Match, me: User) -> dict[str, Any]:
    meeting = db.get(Meeting, match.meeting_id)
    pairs = load_pairs(db, [match.a_user_id, match.b_user_id])
    out = match_out(db, match, me, meeting=meeting, pairs=pairs)
    out["meeting"] = meeting_out(db, meeting, me.id, with_messages=True, pairs=pairs, match_id=match.id)
    # 주인끼리의 대화는 연락처와 함께, 양쪽이 수락한 뒤에만 내보낸다.
    out["chat"] = chat_list(db, match.id) if match.status == "connected" else []
    mail = db.execute(
        select(Outbox)
        .where(Outbox.match_id == match.id, Outbox.user_id == me.id)
        .order_by(Outbox.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    out["email"] = {"status": mail.status, "to": mail.to_email} if mail else None
    return out
