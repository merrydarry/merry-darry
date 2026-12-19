"""자기소개서: 목적별로 여러 장을 두고, 소개팅·모임마다 한 장을 골라 들려 보냄

- 한 장 = 소개 문구 + 강조할 점(취미·가치관) + 사진
- 이름·나이·직업 같은 기본 정보는 users.profile에 있고 모든 소개서가 공유
- 기본 소개서: 온보딩 답변으로 생성, users.profile의 intro·hobbies·values와 항상 같은 내용 (어느 쪽을 고쳐도 함께 변경)
- 궁합 벡터: 기본 소개서는 rudolphs의 벡터, 그 밖의 소개서는 intro_cards에 따로 저장
"""
from __future__ import annotations

import logging
import math
import re
from typing import Any, Iterable, Optional

from fastapi import HTTPException
from sqlalchemy import exists, func, or_, select, text, update
from sqlalchemy.orm import Session

from ..models import CardPhoto, EventParticipant, IntroCard, MemoryChunk, Photo, Rudolph, User, utcnow
from ..profile import merge_profile, normalise_profile
from . import embeddings, memory

log = logging.getLogger("merrydarry.intro_cards")

MAX_CARDS = 6
DEFAULT_TITLE = "소개팅용"
MAX_HOBBIES = 8
MAX_VALUES = 6
# 예전 방식(소개 항목이 프로필 조각에 들어 있던 때)의 조각 머리말
_LEGACY_PREFIXES = ("[자기소개]", "[취미]", "[가치관]")
BACKFILL_LIMIT = 200


def _fail(message: str, status: int = 422) -> None:
    raise HTTPException(status_code=status, detail=message)


# ── 조회 ────────────────────────────────────────────────────────────────────


def list_cards(db: Session, user_id: str) -> list[IntroCard]:
    """기본 소개서 → 만든 순서"""
    return list(
        db.execute(
            select(IntroCard)
            .where(IntroCard.user_id == user_id)
            .order_by(IntroCard.is_default.desc(), IntroCard.created_at, IntroCard.id)
        ).scalars()
    )


def default_card(db: Session, user_id: str) -> Optional[IntroCard]:
    return db.execute(
        select(IntroCard)
        .where(IntroCard.user_id == user_id, IntroCard.is_default.is_(True))
        .order_by(IntroCard.created_at, IntroCard.id)
        .limit(1)
    ).scalar_one_or_none()


def default_cards(db: Session, user_ids: Iterable[str]) -> dict[str, IntroCard]:
    """user_id → 기본 소개서"""
    ids = list({uid for uid in user_ids})
    if not ids:
        return {}
    rows = db.execute(
        select(IntroCard).where(IntroCard.user_id.in_(ids), IntroCard.is_default.is_(True)).order_by(IntroCard.created_at.desc())
    ).scalars()
    return {card.user_id: card for card in rows}


def by_ids(db: Session, card_ids: Iterable[Optional[str]]) -> dict[str, IntroCard]:
    ids = list({cid for cid in card_ids if cid})
    if not ids:
        return {}
    return {card.id: card for card in db.execute(select(IntroCard).where(IntroCard.id.in_(ids))).scalars()}


def get_owned(db: Session, user: User, card_id: str) -> IntroCard:
    card = db.get(IntroCard, card_id) if card_id else None
    if card is None or card.user_id != user.id:
        _fail("자기소개서를 찾을 수 없습니다.", 404)
    return card


def resolve(db: Session, user: User, card_id: Optional[str]) -> IntroCard:
    """고른 소개서, 고르지 않았으면 기본 소개서"""
    if card_id:
        return get_owned(db, user, card_id)
    return ensure_default(db, user)


# ── 기본 소개서 ─────────────────────────────────────────────────────────────


def ensure_default(db: Session, user: User) -> IntroCard:
    """기본 소개서가 없으면 프로필의 소개 항목으로 생성

    - 같은 주인에 대해 동시에 불려도 한 장만 만들도록 주인별 잠금 사용
    - 예전 방식으로 남아 있는 프로필 조각(자기소개·취미·가치관)은 새로 임베딩하지 않고 소개서 조각으로 옮김
    """
    card = default_card(db, user.id)
    if card is not None:
        return card
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": f"intro_card:{user.id}"})
    card = default_card(db, user.id)
    if card is not None:
        return card
    p = normalise_profile(user.profile)
    card = IntroCard(
        user_id=user.id, title=DEFAULT_TITLE, intro=p["intro"], hobbies=list(p["hobbies"]), values=list(p["values"]),
        is_default=True,
    )
    db.add(card)
    db.flush()
    label = f"{memory.CARD_LABEL} · {card.title}"
    moved = db.execute(
        update(MemoryChunk)
        .where(
            MemoryChunk.user_id == user.id,
            MemoryChunk.source == "profile",
            or_(*[MemoryChunk.content.startswith(prefix) for prefix in _LEGACY_PREFIXES]),
        )
        .values(source="card", card_id=card.id, label=label)
        .execution_options(synchronize_session=False)
    ).rowcount
    if not moved:
        memory.rebuild_card_memory(db, user, card)
    return card


def backfill_default_cards(db: Session) -> int:
    """채용을 마쳤는데 소개서가 없는 주인(예전 가입자·데모 주민)에게 기본 소개서를 만들어 줌

    - 주인마다 따로 commit (중간에 끊겨도 다음 기동에서 이어서 진행)
    """
    users = db.execute(
        select(User)
        .where(User.onboarded.is_(True), ~exists(select(IntroCard.id).where(IntroCard.user_id == User.id)))
        .limit(BACKFILL_LIMIT)
    ).scalars().all()
    for user in users:
        ensure_default(db, user)
        db.commit()
    if users:
        log.info("created default intro cards for %d owners", len(users))
    return len(users)


def effective_profile(user: User, card: Optional[IntroCard]) -> dict[str, Any]:
    """공유 프로필에 그 소개서의 소개 문구·취미·가치관을 얹은 것"""
    p = normalise_profile(user.profile)
    if card is not None and not card.is_default:
        p["intro"] = (card.intro or "").strip()
        p["hobbies"] = [str(x) for x in (card.hobbies or [])]
        p["values"] = [str(x) for x in (card.values or [])]
    return p


# ── 궁합 벡터 ───────────────────────────────────────────────────────────────


def compute_vectors(user: User, cards: Iterable[IntroCard]) -> None:
    """기본 소개서가 아닌 소개서의 self/want 벡터 계산 (여러 장이어도 임베딩 호출은 한 번)"""
    targets = [card for card in cards if not card.is_default]
    if not targets:
        return
    texts: list[str] = []
    for card in targets:
        p = effective_profile(user, card)
        texts.append(memory.self_text(user, None, p) or card.title)
        texts.append(memory.want_text(user, p) or card.title)
    vectors = embeddings.embed_documents(texts)
    for i, card in enumerate(targets):
        card.self_vec, card.want_vec = vectors[2 * i], vectors[2 * i + 1]


def recompute_all_vectors(db: Session) -> None:
    """임베더가 바뀌었을 때: 모든 주인의 소개서 벡터를 다시 계산"""
    cards = db.execute(select(IntroCard).where(IntroCard.is_default.is_(False))).scalars().all()
    owners = {u.id: u for u in db.execute(select(User).where(User.id.in_({c.user_id for c in cards}))).scalars()} if cards else {}
    for user_id, user in owners.items():
        compute_vectors(user, [c for c in cards if c.user_id == user_id])


def vectors(card: Optional[IntroCard], rudolph: Rudolph) -> tuple[Any, Any]:
    """(self_vec, want_vec) — 기본 소개서는 루돌프의 벡터"""
    if card is None or card.is_default or card.self_vec is None or card.want_vec is None:
        return rudolph.self_vec, rudolph.want_vec
    return card.self_vec, card.want_vec


def cosine(a: Any, b: Any) -> float:
    if a is None or b is None:
        return 0.0
    xs, ys = [float(x) for x in a], [float(y) for y in b]
    norm = math.sqrt(sum(x * x for x in xs)) * math.sqrt(sum(y * y for y in ys))
    return sum(x * y for x, y in zip(xs, ys)) / norm if norm else 0.0


# ── 프로필과 맞추기 ─────────────────────────────────────────────────────────


def sync_from_profile(db: Session, user: User, renamed: bool = False) -> None:
    """프로필이 바뀐 뒤 호출

    - 기본 소개서의 내용을 프로필의 소개 항목과 같게 유지
    - 다른 소개서의 궁합 벡터 재계산 (직업·지역·이상형 같은 공유 정보가 벡터에 들어가므로)
    """
    cards = list_cards(db, user.id)
    default = next((card for card in cards if card.is_default), None)
    if default is None:
        if user.onboarded:
            ensure_default(db, user)
        return
    p = normalise_profile(user.profile)
    content = (p["intro"], list(p["hobbies"]), list(p["values"]))
    if (default.intro or "", list(default.hobbies or []), list(default.values or [])) != content or renamed:
        default.intro, default.hobbies, default.values = content
        default.updated_at = utcnow()
        memory.rebuild_card_memory(db, user, default)
    others = [card for card in cards if not card.is_default]
    if others and user.onboarded:
        compute_vectors(user, others)
        if renamed:  # 조각 문장에 닉네임이 들어 있음
            for card in others:
                memory.rebuild_card_memory(db, user, card)


# ── 만들기 · 고치기 · 지우기 ────────────────────────────────────────────────


def _clean_list(value: Any, limit: int) -> list[str]:
    return normalise_profile({"hobbies": value if isinstance(value, (list, tuple, str)) else []})["hobbies"][:limit]


def clean_input(
    title: Optional[str], intro: Optional[str], hobbies: Any, values: Any, current: Optional[IntroCard] = None
) -> dict[str, Any]:
    """검증을 거친 값 (None으로 온 항목은 current의 값을 유지)"""
    if title is None and current is not None:
        title = current.title
    title = re.sub(r"\s+", " ", title or "").strip()
    if not 1 <= len(title) <= 20:
        _fail("소개서 이름은 1~20자로 입력해 주세요.")
    if intro is None and current is not None:
        intro = current.intro
    intro = (intro or "").replace("\r", "").strip()
    if len(intro) > 1200:
        _fail("소개 문구는 1200자 이하로 입력해 주세요.")
    hobby_list = _clean_list(hobbies if hobbies is not None else (current.hobbies if current else []), MAX_HOBBIES)
    value_list = _clean_list(values if values is not None else (current.values if current else []), MAX_VALUES)
    if not intro and not hobby_list:
        _fail("소개 문구를 적거나, 강조할 취미를 하나 이상 넣어 주세요.")
    return {"title": title, "intro": intro, "hobbies": hobby_list, "values": value_list}


def _check_title(db: Session, user: User, title: str, except_id: Optional[str] = None) -> None:
    stmt = select(IntroCard.id).where(IntroCard.user_id == user.id, IntroCard.title == title)
    if except_id:
        stmt = stmt.where(IntroCard.id != except_id)
    if db.execute(stmt.limit(1)).first():
        _fail(f"‘{title}’ 소개서가 이미 있습니다. 다른 이름을 써 주세요.", 409)


def create(db: Session, user: User, data: dict[str, Any]) -> IntroCard:
    if not user.onboarded:
        _fail("루돌프 채용을 마친 뒤에 자기소개서를 추가할 수 있습니다.", 400)
    ensure_default(db, user)
    count = db.execute(select(func.count()).select_from(IntroCard).where(IntroCard.user_id == user.id)).scalar_one()
    if count >= MAX_CARDS:
        _fail(f"자기소개서는 최대 {MAX_CARDS}장까지 만들 수 있습니다.", 400)
    _check_title(db, user, data["title"])
    card = IntroCard(user_id=user.id, is_default=False, **data)
    db.add(card)
    db.flush()
    compute_vectors(user, [card])
    memory.rebuild_card_memory(db, user, card)
    return card


def apply_update(db: Session, user: User, rudolph: Rudolph, card: IntroCard, data: dict[str, Any]) -> IntroCard:
    """기본 소개서를 고치면 프로필의 소개 항목도 함께 변경 (브리핑은 화면이 새로 요청)"""
    _check_title(db, user, data["title"], except_id=card.id)
    changed = (card.intro or "", list(card.hobbies or []), list(card.values or [])) != (
        data["intro"], data["hobbies"], data["values"]
    )
    retitled = card.title != data["title"]
    card.title, card.intro, card.hobbies, card.values = data["title"], data["intro"], data["hobbies"], data["values"]
    card.updated_at = utcnow()
    if card.is_default and changed:
        user.profile = merge_profile(
            user.profile, {"intro": data["intro"], "hobbies": data["hobbies"], "values": data["values"]}
        )
        if user.onboarded:
            memory.compute_vectors(user, rudolph)
    elif changed:
        compute_vectors(user, [card])
    if changed or retitled:
        memory.rebuild_card_memory(db, user, card)
    db.flush()
    return card


def remove(db: Session, user: User, card: IntroCard) -> None:
    if card.is_default:
        _fail("기본 소개서는 지울 수 없습니다. 내용을 고쳐서 써 주세요.", 400)
    # 이 소개서로 참여한 모임은 기본 소개서로 되돌림
    db.execute(
        update(EventParticipant)
        .where(EventParticipant.user_id == user.id, EventParticipant.card_id == card.id)
        .values(card_id=None)
    )
    db.delete(card)  # 기억 조각·사진·이 소개서에 올린 자료는 FK ON DELETE CASCADE로 함께 삭제
    db.flush()


# ── 사진 ────────────────────────────────────────────────────────────────────


def _path(key: Optional[str]) -> Optional[str]:
    return f"/api/photos/{key}" if key else None


def photo_urls(db: Session, cards: Iterable[IntroCard]) -> dict[str, Optional[str]]:
    """card_id → 사진 주소 (따로 올린 사진이 없으면 그 주인의 기본 사진, 그것도 없으면 None)"""
    cards = list(cards)
    if not cards:
        return {}
    own = dict(
        db.execute(
            select(CardPhoto.card_id, CardPhoto.key).where(CardPhoto.card_id.in_([c.id for c in cards if not c.is_default]))
        ).all()
    )
    base = dict(db.execute(select(Photo.user_id, Photo.key).where(Photo.user_id.in_({c.user_id for c in cards}))).all())
    return {card.id: _path(own.get(card.id) or base.get(card.user_id)) for card in cards}


def photo_url(db: Session, user_id: str, card: Optional[IntroCard]) -> Optional[str]:
    if card is not None:
        return photo_urls(db, [card]).get(card.id)
    return _path(db.execute(select(Photo.key).where(Photo.user_id == user_id)).scalar_one_or_none())


# ── 직렬화 ──────────────────────────────────────────────────────────────────


def card_brief(card: Optional[IntroCard]) -> Optional[dict[str, Any]]:
    return {"id": card.id, "title": card.title, "is_default": bool(card.is_default)} if card is not None else None


def cards_out(db: Session, user: User) -> list[dict[str, Any]]:
    cards = list_cards(db, user.id)
    if not cards:
        return []
    urls = photo_urls(db, cards)
    own = set(db.execute(select(CardPhoto.card_id).where(CardPhoto.card_id.in_([c.id for c in cards]))).scalars())
    return [
        {
            "id": card.id,
            "title": card.title,
            "intro": card.intro or "",
            "hobbies": [str(x) for x in (card.hobbies or [])],
            "values": [str(x) for x in (card.values or [])],
            "is_default": bool(card.is_default),
            "photo_url": urls.get(card.id),
            # 이 소개서만의 사진을 올렸는지 여부 (기본 소개서는 프로필 사진이 곧 자기 사진)
            "own_photo": bool(card.is_default) or card.id in own,
        }
        for card in cards
    ]
