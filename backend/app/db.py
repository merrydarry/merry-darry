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
    # 서버리스: 인스턴스마다 풀을 들고 있지 않는다 (Neon pooler가 풀링 담당).
    # PgBouncer(트랜잭션 풀링) 뒤에서는 서버 측 prepared statement가 깨질 수 있어 끈다.
    _engine_kwargs = {"poolclass": NullPool, "future": True, "connect_args": {"prepare_threshold": None}}

engine = create_engine(settings.database_url, **_engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False, future=True)

_init_lock = threading.Lock()
_initialised = False


def ensure_db() -> None:
    """프로세스당 한 번: pgvector 확장, 테이블, HNSW 인덱스, 임베더 일치 확인, 데모 주민·모임 시드."""
    global _initialised
    if _initialised:
        return
    with _init_lock:
        if _initialised:
            return
        with engine.begin() as conn:
            # 콜드 스타트가 동시에 일어나도 DDL이 겹치지 않게 한다.
            conn.execute(text("SELECT pg_advisory_xact_lock(72190425)"))
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            Base.metadata.create_all(conn)
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_memory_chunks_embedding_hnsw "
                    "ON memory_chunks USING hnsw (embedding vector_cosine_ops)"
                )
            )
        # 순환 import 방지를 위해 여기서 import
        from .services import demo, memory

        with SessionLocal() as db:
            memory.sync_embedder(db)
            if settings.seed_demo:
                demo.seed_demo_residents(db)
                demo.seed_demo_events(db)
        _initialised = True
        log.info("database ready")


def get_db() -> Iterator[Session]:
    ensure_db()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
