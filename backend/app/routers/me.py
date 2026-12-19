from __future__ import annotations

import io
import logging
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import Document, MemoryChunk, Outbox, Photo, User, utcnow
from ..schemas import MePatch
from ..serializers import get_rudolph, iso, me_out
from ..services import account, agent, memory
from ..services.cards import owner_card

log = logging.getLogger("merrydarry.me")
router = APIRouter(tags=["me"])

MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # Vercel 함수의 요청 본문 한도(4.5MB)보다 작게
MAX_PHOTO_BYTES = 3 * 1024 * 1024
MAX_DOCUMENTS = 8


@router.get("/me")
def get_me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return me_out(db, user)


@router.put("/me")
def update_me(body: MePatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    account.apply_patch(db, user, get_rudolph(db, user), body)
    db.commit()
    return me_out(db, user)


# ── 프로필 사진 ─────────────────────────────────────────────────────────────


def _sniff_image(data: bytes) -> Optional[str]:
    """확장자·Content-Type은 믿지 않고 매직 바이트로만 판별한다."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@router.post("/me/photo")
def upload_photo(file: UploadFile = File(...), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """프로필 사진 등록/교체. 사진은 매칭이 성사된 상대에게만, 매칭 화면에서만 공개된다."""
    data = file.file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="사진은 3MB 이하만 올릴 수 있습니다.")
    mime = _sniff_image(data)
    if mime is None:
        raise HTTPException(status_code=415, detail="JPG, PNG, WEBP 사진만 올릴 수 있습니다.")
    photo = db.get(Photo, user.id)
    key = secrets.token_urlsafe(24)  # 저장할 때마다 새 key → 예전 URL은 즉시 무효
    if photo is None:
        db.add(Photo(user_id=user.id, key=key, mime=mime, data=data))
    else:
        photo.key, photo.mime, photo.data, photo.updated_at = key, mime, data, utcnow()
    db.commit()
    return me_out(db, user)


# ── 문서 업로드 (RAG) ───────────────────────────────────────────────────────


def _extract_text(filename: str, data: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                reader.decrypt("")
            return "\n\n".join((page.extract_text() or "") for page in reader.pages)
        except Exception as exc:
            log.warning("pdf parse failed: %s", exc)
            raise HTTPException(status_code=400, detail="PDF를 읽지 못했습니다. 암호가 걸려 있거나 손상된 파일일 수 있습니다.")
    if lower.endswith((".txt", ".md", ".markdown")):
        for encoding in ("utf-8-sig", "cp949"):
            try:
                return data.decode(encoding)
            except UnicodeDecodeError:
                continue
        return data.decode("utf-8", errors="replace")
    raise HTTPException(status_code=415, detail="PDF, TXT, MD 파일만 올릴 수 있습니다.")


@router.post("/me/documents")
def upload_document(file: UploadFile = File(...), user: User = Depends(current_user), db: Session = Depends(get_db)):
    filename = (file.filename or "document").split("/")[-1].split("\\")[-1].strip() or "document"
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="파일은 4MB 이하만 올릴 수 있습니다.")
    if not data:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")
    count = db.execute(select(func.count()).select_from(Document).where(Document.user_id == user.id)).scalar_one()
    if count >= MAX_DOCUMENTS:
        raise HTTPException(status_code=400, detail=f"문서는 최대 {MAX_DOCUMENTS}개까지 올릴 수 있습니다.")

    text = _extract_text(filename, data).replace("\x00", "").strip()
    if len(text) < 10:
        raise HTTPException(
            status_code=400, detail="문서에서 텍스트를 찾지 못했습니다. 스캔 이미지로만 된 PDF는 아직 읽지 못합니다."
        )
    if len(text) > memory.MAX_DOC_CHARS:
        raise HTTPException(
            status_code=413,
            detail=f"문서가 너무 깁니다 ({len(text):,}자). {memory.MAX_DOC_CHARS:,}자 이하로 나눠서 올려 주세요.",
        )
    memory.ingest_document(db, user, filename, text)
    _mark_briefing_stale(db, user)
    db.commit()
    return me_out(db, user)


@router.delete("/me/documents/{doc_id}")
def delete_document(doc_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    doc = db.get(Document, doc_id)
    if doc is None or doc.user_id != user.id:
        raise HTTPException(status_code=404, detail="문서를 찾을 수 없습니다.")
    db.delete(doc)  # memory_chunks는 FK ON DELETE CASCADE로 함께 지워진다
    _mark_briefing_stale(db, user)
    db.commit()
    return me_out(db, user)


# ── 브리핑 ──────────────────────────────────────────────────────────────────


def _mark_briefing_stale(db: Session, user: User) -> None:
    """올린 자료가 바뀌면 그 자료를 보고 쓴 브리핑은 더는 믿지 않는다 (지운 자료의 내용이 남지 않게).

    basis를 비워 두면 화면이 브리핑을 새로 받아 오고, 그 전까지 미팅에서는 프로필만 쓴다.
    """
    rudolph = get_rudolph(db, user)
    if rudolph.briefing:
        rudolph.briefing = {**rudolph.briefing, "basis": ""}


@router.post("/me/briefing")
def make_briefing(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rudolph = get_rudolph(db, user)
    has_profile_memory = db.execute(
        select(MemoryChunk.id).where(MemoryChunk.user_id == user.id, MemoryChunk.source == "profile").limit(1)
    ).first()
    if not has_profile_memory:
        memory.rebuild_profile_memory(db, user)
    doc_chunks = memory.top_chunks(db, user.id, limit=8)
    owner = owner_card(user, rudolph)
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않는다

    briefing, _engine = agent.write_briefing(owner, doc_chunks)
    rudolph.briefing = briefing
    memory.compute_vectors(user, rudolph)
    user.onboarded = True
    db.commit()
    return me_out(db, user)


# ── 내게 온 메일 미리보기 ───────────────────────────────────────────────────


@router.get("/outbox")
def outbox(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(Outbox).where(Outbox.user_id == user.id).order_by(Outbox.created_at.desc()).limit(10)
    ).scalars().all()
    return [
        {
            "id": row.id,
            "to": row.to_email,
            "subject": row.subject,
            "status": row.status,
            "created_at": iso(row.created_at),
            "html": row.html,
        }
        for row in rows
    ]
