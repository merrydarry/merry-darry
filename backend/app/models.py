from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, LargeBinary, Sequence, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

EMBED_DIM = 1024


def new_id() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class AppMeta(Base):
    __tablename__ = "app_meta"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    # 구글 계정 식별자(sub) — 데모 주민과 아직 구글로 로그인하지 않은 예전 계정은 NULL
    google_sub: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True, nullable=True)
    nickname: Mapped[str] = mapped_column(String(40))
    gender: Mapped[str] = mapped_column(String(10), default="other")
    seeking: Mapped[str] = mapped_column(String(10), default="any")
    contact: Mapped[str] = mapped_column(String(200), default="")
    profile: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Rudolph(Base):
    __tablename__ = "rudolphs"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    name: Mapped[str] = mapped_column(String(40))
    style: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    tone: Mapped[str] = mapped_column(String(16), default="formal")
    briefing: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    self_vec: Mapped[Optional[list[float]]] = mapped_column(Vector(EMBED_DIM), nullable=True)
    want_vec: Mapped[Optional[list[float]]] = mapped_column(Vector(EMBED_DIM), nullable=True)


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # 값이 있으면 그 소개서 전용 자료, 없으면 모든 소개서가 함께 참고하는 공통 자료
    card_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("intro_cards.id", ondelete="CASCADE"), nullable=True, index=True
    )
    filename: Mapped[str] = mapped_column(String(255))
    chars: Mapped[int] = mapped_column(Integer, default=0)
    chunks: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MemoryChunk(Base):
    __tablename__ = "memory_chunks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(16), default="profile")  # 'profile' | 'doc' | 'card'
    doc_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=True, index=True
    )
    # source='card'일 때만 값 있음 (그 소개서를 들고 간 미팅에서만 검색)
    card_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("intro_cards.id", ondelete="CASCADE"), nullable=True, index=True
    )
    label: Mapped[str] = mapped_column(String(255), default="프로필")
    content: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBED_DIM))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


room_no_seq = Sequence("meeting_room_no_seq", metadata=Base.metadata)


class Meeting(Base):
    __tablename__ = "meetings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    room_no: Mapped[int] = mapped_column(Integer, room_no_seq, server_default=room_no_seq.next_value(), index=True)
    a_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    b_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # running → judging → planning → matched | passed | error
    status: Mapped[str] = mapped_column(String(16), default="running", index=True)
    turn: Mapped[int] = mapped_column(Integer, default=0)
    max_turns: Mapped[int] = mapped_column(Integer, default=8)
    similarity: Mapped[float] = mapped_column(Float, default=0.0)
    # - 각자 들고 온 자기소개서 (a: 출근시킨 주인이 고른 것, b: 상대의 기본 소개서)
    # - 소개서가 지워져도 보고서에 남도록 이름을 함께 기록
    a_card_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    b_card_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    a_card_title: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    b_card_title: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    verdict_a: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    verdict_b: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    plan: Mapped[Optional[dict[str, Any]]] = mapped_column(JSONB, nullable=True)
    score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    engine: Mapped[str] = mapped_column(String(10), default="claude")
    lock_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class MeetingMessage(Base):
    __tablename__ = "meeting_messages"
    __table_args__ = (Index("ix_meeting_messages_meeting_seq", "meeting_id", "seq", unique=True),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    meeting_id: Mapped[str] = mapped_column(String(36), ForeignKey("meetings.id", ondelete="CASCADE"))
    seq: Mapped[int] = mapped_column(Integer)
    speaker_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"))
    content: Mapped[str] = mapped_column(Text)
    sources: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    engine: Mapped[str] = mapped_column(String(10), default="claude")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Match(Base):
    __tablename__ = "matches"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    meeting_id: Mapped[str] = mapped_column(String(36), ForeignKey("meetings.id", ondelete="CASCADE"), unique=True)
    a_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    b_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    a_decision: Mapped[str] = mapped_column(String(10), default="pending")
    b_decision: Mapped[str] = mapped_column(String(10), default="pending")
    # - 각자 결재한 시각
    # - 데모 주민은 실제 주인의 수락 시각 기준으로 조금 뒤에 응답
    a_decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    b_decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    # pending → connected | declined, connected → ended (한쪽이 대화방을 나감)
    status: Mapped[str] = mapped_column(String(10), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    connected_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_by: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    match_id: Mapped[str] = mapped_column(String(36), ForeignKey("matches.id", ondelete="CASCADE"), index=True)
    sender_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Outbox(Base):
    __tablename__ = "outbox"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    match_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("matches.id", ondelete="CASCADE"), nullable=True, index=True
    )
    to_email: Mapped[str] = mapped_column(String(255))
    subject: Mapped[str] = mapped_column(String(300))
    html: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="preview")  # sent | preview | failed | skipped
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ── 프로필 사진 ─────────────────────────────────────────────────────────────


class Photo(Base):
    """주인의 프로필 사진 (URL의 key가 곧 접근 권한 → 저장할 때마다 key 재발급)"""

    __tablename__ = "photos"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    mime: Mapped[str] = mapped_column(String(32))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ── 자기소개서 ──────────────────────────────────────────────────────────────


class IntroCard(Base):
    """목적별 자기소개서 한 장 = 소개 문구 + 강조할 점(취미·가치관) + 사진

    - 이름·나이·직업 같은 기본 정보는 users.profile에 있고 모든 소개서가 공유
    - 기본 소개서(is_default): 온보딩 답변으로 생성, users.profile의 intro·hobbies·values와 항상 같은 내용
    - 기본 소개서의 사진은 photos, 그 밖의 소개서가 따로 올린 사진은 card_photos
    """

    __tablename__ = "intro_cards"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(60))
    intro: Mapped[str] = mapped_column(Text, default="")
    hobbies: Mapped[list[str]] = mapped_column(JSONB, default=list)
    values: Mapped[list[str]] = mapped_column(JSONB, default=list)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    # 궁합 계산용 (기본 소개서는 rudolphs의 벡터와 같은 값)
    self_vec: Mapped[Optional[list[float]]] = mapped_column(Vector(EMBED_DIM), nullable=True)
    want_vec: Mapped[Optional[list[float]]] = mapped_column(Vector(EMBED_DIM), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CardPhoto(Base):
    """기본 소개서가 아닌 소개서에 따로 올린 사진 (없으면 기본 사진 사용)"""

    __tablename__ = "card_photos"

    card_id: Mapped[str] = mapped_column(String(36), ForeignKey("intro_cards.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    key: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    mime: Mapped[str] = mapped_column(String(32))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ── 내 루돌프와 대화 (HITL 수정) ────────────────────────────────────────────


class AssistantProposal(Base):
    __tablename__ = "assistant_proposals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    # - [{field, label, before, after, value}] — value는 승인 시 실제로 반영할 값(문자열 또는 문자열 목록)
    # - 자기소개서 제안은 항목마다 card(대상 소개서 id, 새로 만들면 'new')가 붙음
    changes: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, default=list)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending | approved | rejected | expired
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


assistant_seq = Sequence("assistant_message_seq", metadata=Base.metadata)


class AssistantMessage(Base):
    __tablename__ = "assistant_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    seq: Mapped[int] = mapped_column(Integer, assistant_seq, server_default=assistant_seq.next_value(), index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # 'user' | 'assistant'
    content: Mapped[str] = mapped_column(Text)
    proposal_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("assistant_proposals.id", ondelete="SET NULL"), nullable=True
    )
    engine: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # 'claude' | 'mock' | None(주인 메시지)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ── 커뮤니티 모임 · 알림 ────────────────────────────────────────────────────


class Event(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    host_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String(20), default="기타")
    tags: Mapped[list[str]] = mapped_column(JSONB, default=list)
    date: Mapped[str] = mapped_column(String(10), index=True)  # 'YYYY-MM-DD'
    time: Mapped[str] = mapped_column(String(5), default="19:00")  # 'HH:MM'
    place: Mapped[str] = mapped_column(String(100), default="")
    capacity: Mapped[int] = mapped_column(Integer, default=6)
    embedding: Mapped[Optional[list[float]]] = mapped_column(Vector(EMBED_DIM), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="open")  # open | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EventParticipant(Base):
    __tablename__ = "event_participants"

    event_id: Mapped[str] = mapped_column(String(36), ForeignKey("events.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    # 이 모임에 들고 온 자기소개서 (없으면 기본 소개서)
    card_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EventMessage(Base):
    """모임 채팅방 메시지 — 호스트를 포함한 참가자만 읽고 쓰기"""

    __tablename__ = "event_messages"
    __table_args__ = (Index("ix_event_messages_event_created", "event_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    event_id: Mapped[str] = mapped_column(String(36), ForeignKey("events.id", ondelete="CASCADE"))
    sender_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # event_suggestion | event_joined | event_cancelled | match_created | match_connected | match_declined | match_ended
    kind: Mapped[str] = mapped_column(String(24), index=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str] = mapped_column(String(200), default="")
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, default=dict)
    actor_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
