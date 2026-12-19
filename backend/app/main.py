"""메리대리 API (FastAPI) — 로컬: `uvicorn backend.app.main:app --reload --port 8000` · Vercel: `api/index.py`"""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from .config import settings
from .db import ensure_db, get_db
from .models import User
from .routers import assistant, auth, events, matches, me, meetings, notifications, photos, village
from .services import embeddings

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("merrydarry")


@asynccontextmanager
async def lifespan(_: FastAPI):
    # - 로컬: 부팅 시 DB 준비
    # - 실패해도 서버는 기동, 첫 요청에서 재시도
    try:
        ensure_db()
    except Exception as exc:  # noqa: BLE001
        log.warning("database not ready at startup: %s", exc)
    log.info("llm=%s model=%s embeddings=%s smtp=%s google_login=%s", settings.llm_mode, settings.claude_model,
             embeddings.provider(), settings.smtp_configured, bool(settings.google_client_id))
    yield


app = FastAPI(
    title="메리대리 API",
    description="제 루돌프랑 얘기하세요 — AI 루돌프 비서끼리 먼저 만나는 크리스마스 소개팅",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list({settings.app_url, "http://localhost:5173", "http://127.0.0.1:5173"}),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(part) for part in first.get("loc", []) if part not in ("body", "query", "path"))
    hint = f" ({field})" if field else ""
    return JSONResponse(status_code=422, content={"detail": f"입력값을 확인해 주세요.{hint}"})


@app.exception_handler(OperationalError)
async def database_down(_: Request, exc: OperationalError):
    log.error("database error: %s", exc)
    return JSONResponse(status_code=503, content={"detail": "데이터베이스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."})


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("unhandled error: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "서버에서 문제가 발생했습니다. 잠시 후 다시 시도해 주세요."})


@app.get("/api/health", tags=["health"])
def health(db: Session = Depends(get_db)):
    residents = db.execute(select(func.count()).select_from(User).where(User.onboarded.is_(True))).scalar_one()
    return {
        "ok": True,
        "llm": settings.llm_mode,
        "model": settings.claude_model,
        "embeddings": embeddings.provider(),
        "smtp": settings.smtp_configured,
        "google_login": bool(settings.google_client_id),
        "residents": residents,
    }


for router in (
    auth.router,
    me.router,
    photos.router,
    village.router,
    meetings.router,
    matches.router,
    assistant.router,
    events.router,
    notifications.router,
):
    app.include_router(router, prefix="/api")
