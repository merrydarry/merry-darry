from __future__ import annotations

import logging
import threading
from typing import Iterator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from .config import settings
from .models import Base

log = logging.getLogger("merrydarry.db")

_engine_kwargs: dict = {"pool_pre_ping": True, "future": True}
if settings.on_vercel:
    # 서버리스: 인스턴스마다 풀을 두지 않음 (Neon pooler가 풀링 담당)
    # PgBouncer(트랜잭션 풀링) 뒤에서는 서버 측 prepared statement가 깨질 수 있어 비활성화
    _engine_kwargs = {"poolclass": NullPool, "future": True, "connect_args": {"prepare_threshold": None}}

engine = create_engine(settings.database_url, **_engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)

_init_lock = threading.Lock()
_initialised = False


# - create_all은 기존 테이블에 컬럼을 추가하지 않음
# - 테이블 생성 뒤에 늘어난 컬럼은 여기에 기재
_ADDED_COLUMNS: dict[tuple[str, str], str] = {
    ("users", "google_sub"): "VARCHAR(255)",
    ("matches", "a_decided_at"): "TIMESTAMPTZ",
    ("matches", "b_decided_at"): "TIMESTAMPTZ",
    ("matches", "ended_by"): "VARCHAR(36)",
    ("matches", "ended_at"): "TIMESTAMPTZ",
    ("meetings", "a_card_id"): "VARCHAR(36)",
    ("meetings", "b_card_id"): "VARCHAR(36)",
    ("meetings", "a_card_title"): "VARCHAR(60)",
    ("meetings", "b_card_title"): "VARCHAR(60)",
    ("event_participants", "card_id"): "VARCHAR(36)",
    ("memory_chunks", "card_id"): "VARCHAR(36) REFERENCES intro_cards(id) ON DELETE CASCADE",
    ("documents", "card_id"): "VARCHAR(36) REFERENCES intro_cards(id) ON DELETE CASCADE",
}


def _add_missing_columns(conn) -> None:
    tables = sorted({table for table, _ in _ADDED_COLUMNS})
    have = {
        (table, column)
        for table, column in conn.execute(
            text(
                "SELECT table_name, column_name FROM information_schema.columns "
                "WHERE table_schema = current_schema() AND table_name = ANY(:tables)"
            ),
            {"tables": tables},
        )
    }
    for (table, column), ddl in _ADDED_COLUMNS.items():
        if (table, column) not in have:  # 없을 때만 ALTER (매번 테이블 잠금을 잡지 않도록)
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {ddl}"))
            log.info("added column %s.%s", table, column)


def ensure_db() -> None:
    """프로세스당 한 번: pgvector 확장, 테이블, HNSW 인덱스, 임베더 일치 확인, 데모 주민·모임 시드"""
    global _initialised
    if _initialised:
        return
    with _init_lock:
        if _initialised:
            return
        with engine.begin() as conn:
            # 동시 콜드 스타트에도 DDL이 겹치지 않도록 잠금
            conn.execute(text("SELECT pg_advisory_xact_lock(72190425)"))
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            Base.metadata.create_all(conn)
            _add_missing_columns(conn)
            # 뒤늦게 추가한 컬럼의 유니크 인덱스 (새 DB는 create_all이 같은 이름으로 생성)
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_google_sub ON users (google_sub)"))
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_memory_chunks_embedding_hnsw "
                    "ON memory_chunks USING hnsw (embedding vector_cosine_ops)"
                )
            )
        # 순환 import 방지를 위해 여기서 import
        from .services import demo, intro_cards, memory

        with SessionLocal() as db:
            memory.sync_embedder(db)
            memory.drop_retired_profile_facts(db)
            if settings.seed_demo:
                demo.seed_demo_residents(db)
                demo.seed_demo_events(db)
            intro_cards.backfill_default_cards(db)
        _initialised = True
        log.info("database ready")


def get_db() -> Iterator[Session]:
    ensure_db()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
