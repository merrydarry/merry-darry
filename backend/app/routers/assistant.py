"""내 루돌프와 대화 (HITL 수정) — 루돌프는 제안만, 반영은 주인 승인 시 서버가 수행"""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import AssistantMessage, AssistantProposal, User, utcnow
from ..serializers import get_rudolph, me_out
from ..services import account, assistant

router = APIRouter(prefix="/assistant", tags=["assistant"])


class AskIn(BaseModel):
    content: str = Field(min_length=1, max_length=1000)


class ResolveIn(BaseModel):
    decision: Literal["approve", "reject"]


def _state(db: Session, user: User, with_suggestions: bool = False) -> dict:
    rudolph = get_rudolph(db, user)
    has_any = db.execute(select(AssistantMessage.id).where(AssistantMessage.user_id == user.id).limit(1)).first()
    if not has_any:
        # 첫 방문(또는 초기화 직후): 루돌프가 현황 한 줄과 함께 먼저 인사
        ctx = assistant.build_ctx(db, user, rudolph, with_partners=False)
        db.add(AssistantMessage(user_id=user.id, role="assistant", content=assistant.greeting(ctx), engine=None))
        db.commit()
    out = {"messages": assistant.messages_out(db, user.id), "stats": assistant.compute_stats(db, user, rudolph)}
    if with_suggestions:
        out["suggestions"] = list(assistant.SUGGESTIONS)
    return out


@router.get("")
def get_assistant(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _state(db, user, with_suggestions=True)


@router.post("")
def ask(body: AskIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="메시지를 입력해 주세요.")
    _state(db, user)  # 대화가 비어 있으면 인사부터 저장
    rudolph = get_rudolph(db, user)
    history = [
        {"role": m["role"], "content": m["content"], "proposal": m["proposal"]} for m in assistant.messages_out(db, user.id)
    ]
    ctx = assistant.build_ctx(db, user, rudolph)
    db.add(AssistantMessage(user_id=user.id, role="user", content=content, engine=None))
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않음

    answer = assistant.reply(ctx, history, content)

    proposal_id = None
    if answer["changes"]:
        # 새 제안이 올라오면 답하지 않은 이전 제안은 만료 (승인 대기는 항상 하나)
        db.execute(
            update(AssistantProposal)
            .where(AssistantProposal.user_id == user.id, AssistantProposal.status == "pending")
            .values(status="expired", resolved_at=utcnow())
        )
        proposal = AssistantProposal(user_id=user.id, summary=answer["summary"], changes=answer["changes"])
        db.add(proposal)
        db.flush()
        proposal_id = proposal.id
    db.add(
        AssistantMessage(
            user_id=user.id, role="assistant", content=answer["content"], proposal_id=proposal_id, engine=answer["engine"]
        )
    )
    db.commit()
    return _state(db, user)


@router.post("/proposals/{proposal_id}")
def resolve_proposal(
    proposal_id: str, body: ResolveIn, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    proposal = db.get(AssistantProposal, proposal_id)
    if proposal is None or proposal.user_id != user.id:
        raise HTTPException(status_code=404, detail="수정 제안을 찾을 수 없습니다.")
    # 두 번 눌러도 한 번만 반영되도록 pending → 결과로 원자적 전환
    status = "approved" if body.decision == "approve" else "rejected"
    claimed = db.execute(
        update(AssistantProposal)
        .where(AssistantProposal.id == proposal_id, AssistantProposal.status == "pending")
        .values(status=status, resolved_at=utcnow())
    )
    if claimed.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="이미 처리되었거나 만료된 제안입니다.")

    rudolph = get_rudolph(db, user)
    if status == "approved":
        changes = list(proposal.changes or [])
        # - PUT /me와 같은 경로: 검증 → 반영 → 프로필 기억·매칭 벡터 재계산
        # - 실패 시 제안 상태도 함께 롤백
        try:
            account.apply_patch(db, user, rudolph, assistant.to_patch(changes))
            assistant.apply_card_changes(db, user, rudolph, changes)  # 자기소개서 만들기·고치기
        except HTTPException:
            db.rollback()
            raise
        ctx = assistant.build_ctx(db, user, rudolph, with_partners=False)
        message = assistant.approved_message(ctx, changes)
    else:
        message = assistant.REJECTED_MESSAGE
    db.add(AssistantMessage(user_id=user.id, role="assistant", content=message, engine=None))
    db.commit()
    db.refresh(proposal)
    out = _state(db, user)
    out["me"] = me_out(db, user)
    return out


@router.delete("")
def reset(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """대화 기록과 제안을 모두 지우고 인사부터 다시 시작 (이미 반영된 프로필은 유지)"""
    db.execute(delete(AssistantMessage).where(AssistantMessage.user_id == user.id))
    db.execute(delete(AssistantProposal).where(AssistantProposal.user_id == user.id))
    db.commit()
    return _state(db, user, with_suggestions=True)
