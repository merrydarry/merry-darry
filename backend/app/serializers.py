"""ORM → 프론트엔드 계약(JSON) 변환"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Iterable, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .models import ChatMessage, Document, Event, EventMessage, IntroCard, Match, Meeting, MeetingMessage, Outbox, Photo, Rudolph, User
from .profile import DEFAULT_STYLE, TONES, normalise_profile, normalise_style
from .services import intro_cards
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
    """이 브리핑을 주인에 대한 사실로 보여 줘도 되는지 여부 (cards.Owner.trusted_briefing과 같은 기준)"""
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
        # 예전 형식이거나 그 뒤 프로필·자료가 바뀐 브리핑 → 화면은 내용을 숨기고 새로 요청
        "stale": not _briefing_trusted(user, rudolph),
    }


def photo_path(key: Optional[str]) -> Optional[str]:
    return f"/api/photos/{key}" if key else None


def photo_urls(db: Session, user_ids: Iterable[str]) -> dict[str, str]:
    """user_id → '/api/photos/<key>' (사진이 없는 사람은 결과에서 제외)"""
    ids = list({uid for uid in user_ids})
    if not ids:
        return {}
    rows = db.execute(select(Photo.user_id, Photo.key).where(Photo.user_id.in_(ids))).all()
    return {user_id: f"/api/photos/{key}" for user_id, key in rows}


def document_out(doc: Document) -> dict[str, Any]:
    return {
        "id": doc.id, "filename": doc.filename, "chunks": doc.chunks, "chars": doc.chars, "created_at": iso(doc.created_at),
    }


def me_out(db: Session, user: User) -> dict[str, Any]:
    rudolph = get_rudolph(db, user)
    docs = db.execute(
        select(Document).where(Document.user_id == user.id).order_by(Document.created_at.desc())
    ).scalars().all()
    cards = intro_cards.cards_out(db, user)
    for card in cards:
        # 이 소개서에만 올린 자료 (기본 소개서는 공통 자료를 쓰므로 항상 빈 목록)
        card["documents"] = [document_out(d) for d in docs if d.card_id == card["id"]]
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
        # 공통 자료 (모든 소개서가 함께 참고)
        "documents": [document_out(d) for d in docs if d.card_id is None],
        # 자기소개서 (기본 소개서가 맨 앞)
        "cards": cards,
    }


def _one_liner(user: User, rudolph: Rudolph, card: Optional[IntroCard] = None) -> str:
    p = normalise_profile(user.profile)
    hobbies = p["hobbies"]
    if card is not None and not card.is_default:
        # 다른 소개서를 들고 온 자리: 기본 소개서를 보고 쓴 브리핑 문구는 사용 안 함
        hobbies = [str(x) for x in (card.hobbies or [])]
    elif _briefing_trusted(user, rudolph) and rudolph.briefing.get("one_liner"):
        return str(rudolph.briefing["one_liner"])
    bits = [p["job"]] if p["job"] else []
    if hobbies:
        bits.append(f"{hobbies[0]} 좋아함")
    return ", ".join(bits) or "루돌프가 아직 주인님을 파악 중입니다"


def public_rudolph(
    user: User, rudolph: Rudolph, me_id: Optional[str], in_meeting: bool, card: Optional[IntroCard] = None
) -> dict[str, Any]:
    """card: 그 자리에 들고 온 자기소개서 (한 줄 소개를 그 소개서 기준으로 작성)"""
    p = normalise_profile(user.profile)
    return {
        "user_id": user.id,
        "nickname": user.nickname,
        "rudolph_name": rudolph.name,
        "style": normalise_style(rudolph.style),
        "tone": rudolph.tone if rudolph.tone in TONES else "formal",
        "one_liner": _one_liner(user, rudolph, card),
        "job": p["job"],
        "region": p["region"],
        "age": p["age"],
        "mbti": p["mbti"],
        "is_demo": bool(user.is_demo),
        "is_me": user.id == me_id,
        "status": "meeting" if in_meeting else "idle",
    }


def meeting_cards(db: Session, meetings: Iterable[Optional[Meeting]]) -> dict[str, IntroCard]:
    """card_id → 미팅에 들고 간 자기소개서 (지워진 소개서는 빠짐)"""
    return intro_cards.by_ids(db, [cid for m in meetings if m is not None for cid in (m.a_card_id, m.b_card_id)])


def meeting_person(
    user: User,
    rudolph: Rudolph,
    me_id: Optional[str],
    in_meeting: bool,
    card_id: Optional[str],
    cards: dict[str, IntroCard],
) -> dict[str, Any]:
    """미팅·매칭에 나오는 한 사람: 한 줄 소개를 그 자리에 들고 간 소개서 기준으로 작성

    - 다른 소개서의 내용(기본 소개서로 쓴 브리핑 등)이 상대에게 새지 않게 하기 위함
    - 들고 간 소개서가 지워졌으면 직업만 표시
    """
    card = cards.get(card_id or "")
    out = public_rudolph(user, rudolph, me_id, in_meeting, card=card)
    if card_id and card is None:
        out["one_liner"] = normalise_profile(user.profile)["job"] or ""
    return out


def load_pairs(db: Session, user_ids: Iterable[str]) -> dict[str, tuple[User, Rudolph]]:
    ids = list({uid for uid in user_ids})
    if not ids:
        return {}
    rows = db.execute(
        select(User, Rudolph).join(Rudolph, Rudolph.user_id == User.id).where(User.id.in_(ids))
    ).all()
    return {user.id: (user, rudolph) for user, rudolph in rows}


def busy_user_ids(db: Session, user_ids: Optional[Iterable[str]] = None) -> set[str]:
    """진행 중인 미팅에 들어가 있는 사용자"""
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
    cards: Optional[dict[str, IntroCard]] = None,
) -> dict[str, Any]:
    pairs = pairs or load_pairs(db, [meeting.a_user_id, meeting.b_user_id])
    if cards is None:
        cards = meeting_cards(db, [meeting])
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
    # 내가 들려 보낸(또는 내 루돌프가 들고 응대한) 자기소개서 — 보고서에 기록
    my_card_title = (
        meeting.a_card_title if me_id == meeting.a_user_id else meeting.b_card_title if me_id == meeting.b_user_id else None
    )
    return {
        "id": meeting.id,
        "room_no": meeting.room_no,
        "status": meeting.status,
        "a": meeting_person(a_user, a_rud, me_id, a_user.id in busy, meeting.a_card_id, cards),
        "b": meeting_person(b_user, b_rud, me_id, b_user.id in busy, meeting.b_card_id, cards),
        "turn": meeting.turn,
        "max_turns": meeting.max_turns,
        "similarity": int(round(meeting.similarity or 0)),
        "messages": messages,
        "verdict_a": meeting.verdict_a,
        "verdict_b": meeting.verdict_b,
        "plan": meeting.plan,
        "score": meeting.score,
        "match_id": match_id,
        "my_card": {"title": my_card_title} if my_card_title else None,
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


EVENT_CHAT_LIMIT = 200


def event_chat_out(db: Session, event: Event, me: User) -> dict[str, Any]:
    """모임 채팅방: 최근 메시지(오래된 순)와 읽기 전용 여부"""
    rows = db.execute(
        select(EventMessage)
        .where(EventMessage.event_id == event.id)
        .order_by(EventMessage.created_at.desc(), EventMessage.id.desc())
        .limit(EVENT_CHAT_LIMIT)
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


def card_photo_lookup(db: Session, cards: dict[str, IntroCard]) -> dict[str, Optional[str]]:
    """card_id → 사진 주소 (미팅에 들고 간 소개서들의 사진)"""
    return intro_cards.photo_urls(db, cards.values())


def match_out(
    db: Session,
    match: Match,
    me: User,
    meeting: Optional[Meeting] = None,
    pairs: Optional[dict[str, tuple[User, Rudolph]]] = None,
    photos: Optional[dict[str, str]] = None,
    card_photos: Optional[dict[str, Optional[str]]] = None,
    cards: Optional[dict[str, IntroCard]] = None,
) -> dict[str, Any]:
    meeting = meeting or db.get(Meeting, match.meeting_id)
    pairs = pairs or load_pairs(db, [match.a_user_id, match.b_user_id])
    if photos is None:
        photos = photo_urls(db, [match.a_user_id, match.b_user_id])
    if cards is None:
        cards = meeting_cards(db, [meeting])
    if card_photos is None:
        card_photos = card_photo_lookup(db, cards)

    def photo_of(user_id: str) -> Optional[str]:
        """그 미팅에 들고 간 소개서의 사진 (소개서가 지워졌으면 기본 사진)"""
        return card_photos.get(card_id_of(user_id) or "") or photos.get(user_id)

    def card_id_of(user_id: str) -> Optional[str]:
        return (meeting.a_card_id if user_id == match.a_user_id else meeting.b_card_id) if meeting else None

    i_am_a = match.a_user_id == me.id
    partner_id = match.b_user_id if i_am_a else match.a_user_id
    me_user, me_rud = pairs[me.id]
    partner_user, partner_rud = pairs[partner_id]
    busy = busy_user_ids(db, [me.id, partner_id])
    my_verdict = (meeting.verdict_a if i_am_a else meeting.verdict_b) if meeting else None
    connected = match.status == "connected"
    my_card_title = (meeting.a_card_title if i_am_a else meeting.b_card_title) if meeting else None
    return {
        "id": match.id,
        "meeting_id": match.meeting_id,
        "room_no": meeting.room_no if meeting else 0,
        "status": match.status,
        "me": meeting_person(me_user, me_rud, me.id, me.id in busy, card_id_of(me.id), cards),
        "partner": meeting_person(partner_user, partner_rud, me.id, partner_id in busy, card_id_of(partner_id), cards),
        "my_decision": match.a_decision if i_am_a else match.b_decision,
        "partner_decision": match.b_decision if i_am_a else match.a_decision,
        "score": int(meeting.score or 0) if meeting else 0,
        "plan": meeting.plan if meeting else None,
        "headline": str((my_verdict or {}).get("headline", "")),
        # 연락처는 양쪽 주인이 모두 수락해 connected가 된 뒤에만 노출
        "partner_contact": (partner_user.contact or "연락처 미등록") if connected else None,
        "my_contact": me_user.contact or "",
        # 사진도 연락처와 같은 잠금: 양쪽이 모두 수락한 뒤에만 공개, 대화방을 나가면 다시 비공개
        "partner_photo_url": photo_of(partner_id) if connected else None,
        "my_photo_url": photo_of(me.id),
        "my_card": {"title": my_card_title} if my_card_title else None,
        # 대화방 나가기 (status == 'ended')
        "ended_by_me": match.status == "ended" and match.ended_by == me.id,
        "ended_at": iso(match.ended_at),
        "partner_gender": partner_user.gender if partner_user.gender in ("male", "female", "other") else "other",
        "created_at": iso(match.created_at),
        "connected_at": iso(match.connected_at),
    }


def match_detail_out(db: Session, match: Match, me: User) -> dict[str, Any]:
    meeting = db.get(Meeting, match.meeting_id)
    pairs = load_pairs(db, [match.a_user_id, match.b_user_id])
    cards = meeting_cards(db, [meeting])
    out = match_out(db, match, me, meeting=meeting, pairs=pairs, cards=cards)
    out["meeting"] = meeting_out(db, meeting, me.id, with_messages=True, pairs=pairs, match_id=match.id, cards=cards)
    # 주인끼리의 대화는 연락처와 함께, 양쪽이 수락한 뒤에만 노출
    out["chat"] = chat_list(db, match.id) if match.status == "connected" else []
    mail = db.execute(
        select(Outbox)
        .where(Outbox.match_id == match.id, Outbox.user_id == me.id)
        .order_by(Outbox.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()
    out["email"] = {"status": mail.status, "to": mail.to_email} if mail else None
    return out
