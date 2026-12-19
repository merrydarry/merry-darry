"""루돌프의 기억(RAG): 프로필·자기소개서·업로드 문서를 청크로 쪼개 pgvector에 저장, 주인별로만 검색"""
from __future__ import annotations

import logging
import re
from typing import Any, Optional

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from ..models import AppMeta, Document, Event, IntroCard, MemoryChunk, Rudolph, User
from ..profile import normalise_profile
from . import embeddings

log = logging.getLogger("merrydarry.memory")

CHUNK_SIZE = 500
CHUNK_OVERLAP = 80
MAX_DOC_CHARS = 200_000
PROFILE_LABEL = "프로필"
CARD_LABEL = "자기소개서"


# ── 프로필 → 청크 ───────────────────────────────────────────────────────────


def _join(items: list[str]) -> str:
    return ", ".join(items)


def profile_chunks(user: User) -> list[str]:
    """의미 단위(필드 묶음)마다 한 청크 (검색 결과가 그대로 읽히도록 문장으로 작성)

    - 모든 자기소개서가 공유하는 정보만 포함
    - 자기소개·취미·가치관은 소개서마다 다르므로 card_chunks에서 따로 작성
    """
    p = normalise_profile(user.profile)
    name = user.nickname
    chunks: list[str] = []

    basics = []
    if p["job"]:
        basics.append(f"직업은 {p['job']}")
    if p["age"]:
        basics.append(f"나이는 {p['age']}세")
    if p["region"]:
        basics.append(f"주로 지내는 곳은 {p['region']}")
    if p["mbti"]:
        basics.append(f"MBTI는 {p['mbti']}")
    if basics:
        chunks.append(f"[기본 정보] {name}님의 {', '.join(basics)}입니다.")
    ideal = []
    if p["ideal_type"]:
        ideal.append(f"이상형은 {p['ideal_type']}")
    if p["dealbreakers"]:
        ideal.append(f"절대 안 되는 것은 {p['dealbreakers']}")
    if ideal:
        chunks.append(f"[이상형] {name}님의 {' / '.join(ideal)}.")
    xmas = []
    if p["christmas_wish"]:
        xmas.append(f"크리스마스에 하고 싶은 것은 {p['christmas_wish']}")
    if p["availability"]:
        xmas.append(f"가능한 일정은 {_join(p['availability'])}")
    if xmas:
        chunks.append(f"[크리스마스 조건] {name}님의 {' / '.join(xmas)}.")
    if p["talk_style"]:
        chunks.append(f"[대화 스타일] {name}님의 대화 스타일: {p['talk_style']}")
    return chunks


def rebuild_profile_memory(db: Session, user: User) -> int:
    db.execute(delete(MemoryChunk).where(MemoryChunk.user_id == user.id, MemoryChunk.source == "profile"))
    texts = profile_chunks(user)
    if texts:
        vectors = embeddings.embed_documents(texts)
        for text, vec in zip(texts, vectors):
            db.add(MemoryChunk(user_id=user.id, source="profile", label=PROFILE_LABEL, content=text, embedding=vec))
    db.flush()
    return len(texts)


# 프로필에서 없앤 항목(1인당 예산)이 예전 기억 조각에 남아 있을 때의 표식
# 없앤 항목(예산)과 화면에 쓰지 않는 용어가 남은 조각의 표지
_RETIRED_MARKS = ("데이트 예산은 1인당", "(딜브레이커)")


def drop_retired_profile_facts(db: Session) -> int:
    """없앤 프로필 항목이나 옛 용어가 남은 기억 조각을 현재 프로필로 재작성 → 다시 쓴 주인 수

    - 해당 조각이 없으면 조회 한 번으로 종료 (콜드 스타트마다 호출해도 무방)
    """
    user_ids = db.execute(
        select(MemoryChunk.user_id)
        .where(MemoryChunk.source == "profile", or_(*[MemoryChunk.content.contains(mark) for mark in _RETIRED_MARKS]))
        .distinct()
    ).scalars().all()
    for user_id in user_ids:
        user = db.get(User, user_id)
        if user is not None:
            rebuild_profile_memory(db, user)
    if user_ids:
        db.commit()
        log.info("rewrote profile memory without retired fields for %d users", len(user_ids))
    return len(user_ids)


# ── 자기소개서 → 청크 ───────────────────────────────────────────────────────


def card_chunks(user: User, card: IntroCard) -> list[str]:
    """소개서 한 장의 소개 문구·취미·가치관 (그 소개서를 들고 간 자리에서만 검색)"""
    name = user.nickname
    hobbies = [str(x) for x in (card.hobbies or [])]
    values = [str(x) for x in (card.values or [])]
    chunks: list[str] = []
    if (card.intro or "").strip():
        chunks.append(f"[자기소개] {name}님이 직접 쓴 자기소개: {card.intro.strip()}")
    if hobbies:
        chunks.append(f"[취미] {name}님이 평소 즐기는 것: {_join(hobbies)}.")
    if values:
        chunks.append(f"[가치관] {name}님이 사람을 만날 때 중요하게 여기는 것: {_join(values)}.")
    return chunks


def rebuild_card_memory(db: Session, user: User, card: IntroCard) -> int:
    db.execute(delete(MemoryChunk).where(MemoryChunk.card_id == card.id, MemoryChunk.source == "card"))
    texts = card_chunks(user, card)
    if texts:
        label = f"{CARD_LABEL} · {card.title}"[:255]
        vectors = embeddings.embed_documents(texts)
        for text, vec in zip(texts, vectors):
            db.add(
                MemoryChunk(user_id=user.id, source="card", card_id=card.id, label=label, content=text, embedding=vec)
            )
    db.flush()
    return len(texts)


# ── 문서 → 청크 ─────────────────────────────────────────────────────────────

_BOUNDARY = re.compile(r"(\n|(?<=[.!?。])\s|(?<=다\.)\s)")


def chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    text = re.sub(r"[ \t\u00a0]+", " ", text.replace("\r", ""))
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if not text:
        return []
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            # 창의 뒤쪽 30% 안에서 문장/문단 경계를 찾아 그 지점에서 절단
            window = text[start:end]
            cut = -1
            for m in _BOUNDARY.finditer(window):
                if m.end() >= int(size * 0.7):
                    cut = m.end()
            if cut > 0:
                end = start + cut
        piece = text[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def ingest_document(db: Session, user: User, filename: str, text: str, card_id: Optional[str] = None) -> Document:
    """card_id가 있으면 그 소개서를 들고 간 자리에서만 검색되는 자료"""
    pieces = chunk_text(text)
    doc = Document(user_id=user.id, card_id=card_id, filename=filename[:255], chars=len(text), chunks=len(pieces))
    db.add(doc)
    db.flush()
    vectors = embeddings.embed_documents(pieces)
    for piece, vec in zip(pieces, vectors):
        db.add(
            MemoryChunk(
                user_id=user.id, source="doc", doc_id=doc.id, card_id=card_id, label=filename[:255], content=piece,
                embedding=vec,
            )
        )
    db.flush()
    return doc


# ── 검색 ────────────────────────────────────────────────────────────────────


def retrieve(db: Session, user_id: str, query: str, k: int = 4, card_id: Optional[str] = None) -> list[dict[str, str]]:
    """해당 주인의 기억에서만 코사인 거리 기준 top-k

    - 공유 정보(프로필·공통 자료)와, 이번에 들고 온 소개서(card_id)의 조각(소개 문구·그 소개서에 올린 자료)만 검색
    - 다른 소개서에 적거나 올린 내용은 섞이지 않음
    """
    if not query or not query.strip():
        return []
    qvec = embeddings.embed_query(query)
    scope = MemoryChunk.card_id.is_(None)
    if card_id:
        scope = or_(scope, MemoryChunk.card_id == card_id)
    rows = db.execute(
        select(MemoryChunk.label, MemoryChunk.content)
        .where(MemoryChunk.user_id == user_id, scope)
        .order_by(MemoryChunk.embedding.cosine_distance(qvec))
        .limit(k)
    ).all()
    return [{"label": label, "content": content} for label, content in rows]


def top_chunks(db: Session, user_id: str, limit: int = 8) -> list[dict[str, str]]:
    """브리핑 작성용: 공통 자료의 조각을 앞에서부터 (소개서 전용 자료는 그 소개서의 자리에서만 사용)"""
    rows = db.execute(
        select(MemoryChunk.label, MemoryChunk.content)
        .where(MemoryChunk.user_id == user_id, MemoryChunk.source == "doc", MemoryChunk.card_id.is_(None))
        .order_by(MemoryChunk.created_at, MemoryChunk.id)
        .limit(limit)
    ).all()
    return [{"label": label, "content": content} for label, content in rows]


def to_sources(chunks: list[dict[str, str]]) -> list[dict[str, str]]:
    out = []
    for chunk in chunks:
        snippet = re.sub(r"\s+", " ", chunk["content"]).strip()
        snippet = re.sub(r"^\[[^\]]+\]\s*", "", snippet)
        if len(snippet) > 80:
            snippet = snippet[:79].rstrip() + "…"
        out.append({"label": chunk["label"], "snippet": snippet})
    return out


# ── 매칭용 벡터 ─────────────────────────────────────────────────────────────


def self_text(user: User, briefing: dict[str, Any] | None, profile: Optional[dict[str, Any]] = None) -> str:
    """profile을 넘기면 그 값으로 계산 (기본 소개서가 아닌 소개서의 궁합 계산용)"""
    p = profile if profile is not None else normalise_profile(user.profile)
    parts = [
        p["job"],
        p["intro"],
        f"취미: {_join(p['hobbies'])}" if p["hobbies"] else "",
        f"가치관: {_join(p['values'])}" if p["values"] else "",
        f"대화 스타일: {p['talk_style']}" if p["talk_style"] else "",
        p["region"],
        p["mbti"],
    ]
    if briefing:
        parts.append(str(briefing.get("one_liner", "")))
        parts.extend(str(x) for x in briefing.get("selling_points", []) or [])
    return ". ".join(part for part in parts if part)


def want_text(user: User, profile: Optional[dict[str, Any]] = None) -> str:
    p = profile if profile is not None else normalise_profile(user.profile)
    parts = [
        f"이상형: {p['ideal_type']}" if p["ideal_type"] else "",
        f"크리스마스에 하고 싶은 것: {p['christmas_wish']}" if p["christmas_wish"] else "",
        f"중요하게 여기는 가치: {_join(p['values'])}" if p["values"] else "",
        f"좋아하는 것: {_join(p['hobbies'])}" if p["hobbies"] else "",
    ]
    return ". ".join(part for part in parts if part)


def compute_vectors(user: User, rudolph: Rudolph) -> None:
    self_vec, want_vec = embeddings.embed_documents([self_text(user, rudolph.briefing), want_text(user)])
    rudolph.self_vec = self_vec
    rudolph.want_vec = want_vec


# ── 임베더가 바뀌면 전부 다시 임베딩 ────────────────────────────────────────


def sync_embedder(db: Session) -> None:
    active = embeddings.active_embedder()
    meta = db.get(AppMeta, "embedder")
    if meta is None:
        db.add(AppMeta(key="embedder", value=active))
        db.commit()
        return
    if meta.value == active:
        return
    log.warning("embedder changed %s → %s: re-embedding everything", meta.value, active)
    chunks = db.execute(select(MemoryChunk)).scalars().all()
    for i in range(0, len(chunks), 64):
        batch = chunks[i:i + 64]
        for chunk, vec in zip(batch, embeddings.embed_documents([c.content for c in batch])):
            chunk.embedding = vec
    pairs = db.execute(select(User, Rudolph).join(Rudolph, Rudolph.user_id == User.id)).all()
    for user, rudolph in pairs:
        if rudolph.self_vec is not None or user.onboarded:
            compute_vectors(user, rudolph)
    # 기본 소개서가 아닌 소개서의 벡터도 같은 공간으로
    from . import intro_cards  # 순환 import 방지

    intro_cards.recompute_all_vectors(db)
    # 커뮤니티 모임 글도 같은 공간에 있어야 주인 벡터와 비교 가능
    from .events import event_text  # 순환 import 방지

    events = db.execute(select(Event)).scalars().all()
    for i in range(0, len(events), 64):
        batch = events[i:i + 64]
        texts = [event_text(e.title, e.description, e.category, list(e.tags or []), e.place) for e in batch]
        for event, vec in zip(batch, embeddings.embed_documents(texts)):
            event.embedding = vec
    meta.value = active
    db.commit()
