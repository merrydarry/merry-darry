from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import current_user
from ..models import ChatMessage, Match, Meeting, User
from ..schemas import ChatIn, DecisionIn, TokenIn
from ..security import read_token, session_token
from ..serializers import chat_list, load_pairs, match_detail_out, match_out, photo_urls
from ..services import agent, matching
from ..services.cards import owner_card

router = APIRouter(prefix="/matches", tags=["matches"])


def _my_match(db: Session, match_id: str, user: User) -> Match:
    match = db.get(Match, match_id)
    if match is None:
        raise HTTPException(status_code=404, detail="매칭을 찾을 수 없습니다.")
    if user.id not in (match.a_user_id, match.b_user_id):
        raise HTTPException(status_code=403, detail="이 매칭의 당사자가 아닙니다.")
    matching.settle_demo(db, match)
    return match


@router.get("")
def list_matches(user: User = Depends(current_user), db: Session = Depends(get_db)):
    matches = db.execute(
        select(Match)
        .where(or_(Match.a_user_id == user.id, Match.b_user_id == user.id))
        .order_by(Match.created_at.desc())
        .limit(100)
    ).scalars().all()
    if not matches:
        return []
    for match in matches:
        matching.settle_demo(db, match)
    pairs = load_pairs(db, {uid for m in matches for uid in (m.a_user_id, m.b_user_id)})
    meetings = {
        m.id: m
        for m in db.execute(select(Meeting).where(Meeting.id.in_([x.meeting_id for x in matches]))).scalars()
    }
    photos = photo_urls(db, pairs.keys())
    return [match_out(db, m, user, meeting=meetings.get(m.meeting_id), pairs=pairs, photos=photos) for m in matches]


@router.post("/open-by-token")
def open_by_token(body: TokenIn, db: Session = Depends(get_db)):
    """메일의 '상대 사진 · 대화록 보러 가기' 버튼. 결재는 하지 않고, 해당 매칭을 열 수 있는 세션 토큰만 돌려준다."""
    payload = read_token(body.token, "open")
    if not payload:
        raise HTTPException(status_code=400, detail="링크가 만료되었거나 올바르지 않습니다.")
    user = db.get(User, payload["u"])
    match = db.get(Match, payload.get("m", ""))
    if user is None or match is None or user.id not in (match.a_user_id, match.b_user_id):
        raise HTTPException(status_code=404, detail="매칭을 찾을 수 없습니다.")
    return {"token": session_token(user.id), "match_id": match.id}


@router.post("/decide-by-token")
def decide_by_token(body: TokenIn, db: Session = Depends(get_db)):
    """메일의 수락/거절 버튼. 서명된 토큰만으로 결재하고, 바로 이어서 쓸 세션 토큰을 돌려준다."""
    payload = read_token(body.token, "decide")
    if not payload or payload.get("d") not in ("accepted", "declined"):
        raise HTTPException(status_code=400, detail="링크가 만료되었거나 올바르지 않습니다.")
    user = db.get(User, payload["u"])
    match = db.get(Match, payload.get("m", ""))
    if user is None or match is None or user.id not in (match.a_user_id, match.b_user_id):
        raise HTTPException(status_code=404, detail="매칭을 찾을 수 없습니다.")
    matching.apply_decision(db, match, user.id, payload["d"])
    db.commit()
    matching.settle_demo(db, match)
    mine = match.a_decision if match.a_user_id == user.id else match.b_decision
    return {"token": session_token(user.id), "match_id": match.id, "decision": mine}


@router.get("/{match_id}")
def get_match(match_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return match_detail_out(db, _my_match(db, match_id, user), user)


@router.post("/{match_id}/decision")
def decide(match_id: str, body: DecisionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    match = _my_match(db, match_id, user)
    matching.apply_decision(db, match, user.id, body.decision)
    db.commit()
    matching.settle_demo(db, match)
    return match_detail_out(db, match, user)


# ── 주인끼리의 채팅 ─────────────────────────────────────────────────────────
# 직접 대화는 연락처와 같은 문 뒤에 있다: 두 주인이 모두 수락해 connected가 된 뒤에만 열린다.


@router.get("/{match_id}/chat")
def get_chat(match_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    match = _my_match(db, match_id, user)
    if match.status != "connected":
        return []
    return chat_list(db, match.id)


@router.post("/{match_id}/chat")
def post_chat(match_id: str, body: ChatIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    match = _my_match(db, match_id, user)
    if match.status == "declined":
        raise HTTPException(status_code=403, detail="종료된 매칭에서는 메시지를 보낼 수 없습니다.")
    if match.status != "connected":
        raise HTTPException(status_code=403, detail="두 분이 모두 수락한 뒤에 대화할 수 있습니다.")
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="메시지를 입력해 주세요.")
    db.add(ChatMessage(match_id=match.id, sender_id=user.id, content=content))
    db.commit()
    return chat_list(db, match.id)


@router.post("/{match_id}/chat/demo-reply")
def demo_reply(match_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """상대가 데모 주민이고 마지막 메시지가 내 것이면, 페르소나가 한마디 답한다. 그 외에는 아무 일도 하지 않는다."""
    match = _my_match(db, match_id, user)
    partner_id = match.b_user_id if match.a_user_id == user.id else match.a_user_id
    pairs = load_pairs(db, [partner_id])
    partner_user, partner_rudolph = pairs[partner_id]

    def last_message() -> ChatMessage | None:
        return db.execute(
            select(ChatMessage)
            .where(ChatMessage.match_id == match.id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(1)
        ).scalar_one_or_none()

    if match.status != "connected":
        return []
    last = last_message()
    if not partner_user.is_demo or last is None or last.sender_id != user.id:
        return chat_list(db, match.id)

    history = [{"sender_id": m["sender_id"], "content": m["content"]} for m in chat_list(db, match.id)]
    persona = owner_card(partner_user, partner_rudolph)
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않는다

    reply, _engine = agent.demo_chat_reply(persona, user.nickname, history)
    latest = last_message()
    if latest is not None and latest.id == last.id:  # 그 사이 다른 요청이 이미 답했다면 중복으로 넣지 않는다
        db.add(ChatMessage(match_id=match.id, sender_id=partner_id, content=reply))
        db.commit()
    return chat_list(db, match.id)
