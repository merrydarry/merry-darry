"""서비스 안 알림 (모임 제안 · 참가 · 취소 · 매칭 보고)."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import User
from ..services import notify

router = APIRouter(prefix="/notifications", tags=["notifications"])


class ReadIn(BaseModel):
    ids: Optional[list[str]] = None  # 없으면 전부 읽음 처리


@router.get("")
def list_notifications(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return notify.listing(db, user.id)


@router.post("/read")
def read_notifications(body: Optional[ReadIn] = None, user: User = Depends(current_user), db: Session = Depends(get_db)):
    notify.mark_read(db, user.id, body.ids if body is not None else None)
    db.commit()
    return notify.listing(db, user.id)
