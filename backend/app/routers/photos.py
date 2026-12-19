"""프로필·자기소개서 사진 바이트 서빙 (<img src>로 쓰이므로 인증 헤더 대신 추측 불가능한 key가 접근 권한)"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import CardPhoto, Photo

router = APIRouter(tags=["photos"])


@router.get("/photos/{key}")
def get_photo(key: str, db: Session = Depends(get_db)):
    photo = None
    if 16 <= len(key) <= 64:
        photo = db.execute(select(Photo).where(Photo.key == key)).scalar_one_or_none()
        if photo is None:
            photo = db.execute(select(CardPhoto).where(CardPhoto.key == key)).scalar_one_or_none()
    if photo is None:
        raise HTTPException(status_code=404, detail="사진을 찾을 수 없습니다.")
    return Response(
        content=bytes(photo.data),
        media_type=photo.mime,
        headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"},
    )
