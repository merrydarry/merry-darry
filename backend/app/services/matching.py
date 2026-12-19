"""스카우트(후보 탐색) · 미팅 진행(한 스텝씩) · 매칭 결재."""
from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from typing import Any, Optional

from sqlalchemy import func, or_, select, text, update
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Match, Meeting, MeetingMessage, Rudolph, User, utcnow
from ..security import open_token
from ..serializers import ACTIVE_STATUSES, load_pairs
from . import agent, embeddings, llm, mailer, memory, notify
from .cards import Owner, owner_card

log = logging.getLogger("merrydarry.matching")

DEMO_ACCEPT_DELAY = timedelta(seconds=6)
OPENING_QUERY = "주인님 소개, 직업과 취미, 크리스마스에 하고 싶은 것"


# ── 후보 탐색 (pgvector) ────────────────────────────────────────────────────


def similarity_pct(raw: float) -> float:
    """코사인 유사도 평균(raw)을 0~100 '궁합'으로. 임베더마다 분포가 달라 구간을 따로 둔다."""
    if embeddings.provider() == "voyage":
        lo, hi = 0.30, 0.75  # 실측 전의 추정 구간. Voyage 키를 붙인 뒤 분포를 보고 조정할 것.
    else:
        lo, hi = 0.05, 0.25  # 로컬 해싱 임베딩 실측(데모 주민 10명): 무관 ≈ 0.06~0.11, 취향이 겹치면 0.15~0.22
    scaled = 50 + 46 * (raw - lo) / (hi - lo)
    return float(max(30.0, min(97.0, round(scaled, 1))))


def _eligible(me: User) -> list[Any]:
    """내 루돌프가 '만나 볼 수 있는' 주민의 조건: 온보딩 완료 · 아직 안 만남 · 서로의 성별 선호가 맞음."""
    met_as_a = select(Meeting.b_user_id).where(Meeting.a_user_id == me.id)
    met_as_b = select(Meeting.a_user_id).where(Meeting.b_user_id == me.id)
    conditions: list[Any] = [
        User.onboarded.is_(True),
        User.id != me.id,
        Rudolph.self_vec.is_not(None),
        Rudolph.want_vec.is_not(None),
        User.id.not_in(met_as_a),
        User.id.not_in(met_as_b),
        or_(User.seeking == "any", User.seeking == me.gender),
    ]
    if me.seeking != "any":
        conditions.append(User.gender == me.seeking)
    return conditions


def count_candidates(db: Session, me: User, my_rudolph: Rudolph) -> int:
    """지금 궁합을 계산해 볼 수 있는(아직 안 만난) 주민 수."""
    if my_rudolph.self_vec is None or my_rudolph.want_vec is None:
        return 0
    return int(
        db.execute(
            select(func.count()).select_from(User).join(Rudolph, Rudolph.user_id == User.id).where(*_eligible(me))
        ).scalar_one()
    )


def find_candidates(db: Session, me: User, my_rudolph: Rudolph, limit: int = 3) -> list[tuple[User, Rudolph, float]]:
    """내 이상형(want) ↔ 상대(self), 상대 이상형 ↔ 나(self) 양방향 코사인 유사도 평균으로 정렬."""
    if my_rudolph.self_vec is None or my_rudolph.want_vec is None:
        return []
    raw = (
        (1 - Rudolph.self_vec.cosine_distance(my_rudolph.want_vec))
        + (1 - Rudolph.want_vec.cosine_distance(my_rudolph.self_vec))
    ) / 2
    stmt = (
        select(User, Rudolph, raw.label("raw")).join(Rudolph, Rudolph.user_id == User.id).where(*_eligible(me))
    )
    rows = db.execute(stmt.order_by(raw.desc()).limit(limit)).all()
    return [(user, rudolph, similarity_pct(float(score))) for user, rudolph, score in rows]


def active_meeting_for(db: Session, user_id: str) -> Optional[Meeting]:
    return db.execute(
        select(Meeting)
        .where(or_(Meeting.a_user_id == user_id, Meeting.b_user_id == user_id), Meeting.status.in_(ACTIVE_STATUSES))
        .order_by(Meeting.created_at.desc())
        .limit(1)
    ).scalar_one_or_none()


def create_meeting(db: Session, me: User, partner: User, similarity: float) -> Meeting:
    meeting = Meeting(
        a_user_id=me.id,
        b_user_id=partner.id,
        status="running",
        turn=0,
        max_turns=settings.meeting_turns,
        similarity=similarity,
        engine="claude" if llm.enabled() else "mock",
    )
    db.add(meeting)
    db.flush()
    db.refresh(meeting)
    return meeting


# ── 미팅 한 스텝 ────────────────────────────────────────────────────────────


def _acquire(db: Session, meeting_id: str) -> bool:
    result = db.execute(
        text(
            "UPDATE meetings SET lock_until = now() + interval '60 seconds' "
            "WHERE id = :id AND (lock_until IS NULL OR lock_until < now())"
        ),
        {"id": meeting_id},
    )
    db.commit()
    return result.rowcount == 1


def _release(db: Session, meeting_id: str) -> None:
    db.execute(update(Meeting).where(Meeting.id == meeting_id).values(lock_until=None))
    db.commit()


def _owners(db: Session, meeting: Meeting) -> tuple[Owner, Owner, User, User]:
    pairs = load_pairs(db, [meeting.a_user_id, meeting.b_user_id])
    a_user, a_rud = pairs[meeting.a_user_id]
    b_user, b_rud = pairs[meeting.b_user_id]
    return owner_card(a_user, a_rud), owner_card(b_user, b_rud), a_user, b_user


def _transcript(db: Session, meeting_id: str) -> list[dict[str, str]]:
    rows = db.execute(
        select(MeetingMessage.speaker_id, MeetingMessage.content)
        .where(MeetingMessage.meeting_id == meeting_id)
        .order_by(MeetingMessage.seq)
    ).all()
    return [{"speaker_id": speaker_id, "content": content} for speaker_id, content in rows]


def _step_turn(db: Session, meeting: Meeting) -> None:
    a, b, _, _ = _owners(db, meeting)
    transcript = _transcript(db, meeting.id)
    turn = len(transcript)  # DB의 실제 대화 수가 기준 (turn 컬럼과 어긋나도 복구된다)
    if turn >= meeting.max_turns:
        meeting.turn = turn
        meeting.status = "judging"
        return
    speaker, listener = (a, b) if turn % 2 == 0 else (b, a)

    # RAG: 상대 비서의 직전 발언으로 '말하는 쪽 주인'의 기억만 검색한다.
    query = transcript[-1]["content"] if transcript else OPENING_QUERY
    chunks = memory.retrieve(db, speaker.user_id, query, k=4)
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않는다

    line, engine = agent.speak(speaker, listener, transcript, turn, meeting.max_turns, chunks)
    db.add(
        MeetingMessage(
            meeting_id=meeting.id,
            seq=turn,
            speaker_id=speaker.user_id,
            content=line,
            sources=memory.to_sources(chunks),
            engine=engine,
        )
    )
    meeting.turn = turn + 1
    if engine == "mock":
        meeting.engine = "mock"
    if meeting.turn >= meeting.max_turns:
        meeting.status = "judging"


def _step_judge(db: Session, meeting: Meeting) -> None:
    a, b, _, _ = _owners(db, meeting)
    transcript = _transcript(db, meeting.id)
    similarity = float(meeting.similarity or 0)
    db.commit()

    # 두 비서가 각자 자기 주인 관점에서 독립적으로(서로의 판단을 모른 채) 평가한다.
    with ThreadPoolExecutor(max_workers=2) as pool:
        future_a = pool.submit(agent.judge, a, b, transcript, similarity)
        future_b = pool.submit(agent.judge, b, a, transcript, similarity)
        verdict_a, engine_a = future_a.result()
        verdict_b, engine_b = future_b.result()

    meeting.verdict_a = verdict_a
    meeting.verdict_b = verdict_b
    meeting.score = int(round((verdict_a["score"] + verdict_b["score"]) / 2))
    if "mock" in (engine_a, engine_b):
        meeting.engine = "mock"
    if verdict_a["verdict"] == "match" and verdict_b["verdict"] == "match":
        meeting.status = "planning"
    else:
        meeting.status = "passed"
        meeting.finished_at = utcnow()


def _send_match_mails(db: Session, meeting: Meeting, match: Match, a: Owner, b: Owner, a_user: User, b_user: User,
                      transcript: list[dict[str, str]]) -> None:
    names = {a.user_id: a.rudolph_name, b.user_id: b.rudolph_name}
    sides = [(a_user, a, b, meeting.verdict_a), (b_user, b, a, meeting.verdict_b)]
    for owner_user, mine, theirs, verdict in sides:
        # 메일에는 버튼 하나만: 웹으로 들어와 상대 사진과 대화록을 보고 그 자리에서 결재한다.
        open_url = f"{settings.app_url}/open?token={open_token(owner_user.id, match.id)}"
        subject, html, plain = mailer.match_mail(
            owner_nickname=mine.nickname,
            my_rudolph=mine.rudolph_name,
            partner_rudolph=theirs.rudolph_name,
            partner_nickname=theirs.nickname,
            partner_job=theirs.profile.get("job") or "",
            partner_region=theirs.profile.get("region") or "",
            room_no=meeting.room_no,
            score=int(meeting.score or 0),
            verdict=verdict,
            plan=meeting.plan,
            transcript=transcript,
            my_id=mine.user_id,
            names=names,
            open_url=open_url,
        )
        mailer.deliver(db, owner_user, subject, html, plain, match_id=match.id)


def _step_plan(db: Session, meeting: Meeting) -> None:
    a, b, a_user, b_user = _owners(db, meeting)
    transcript = _transcript(db, meeting.id)
    db.commit()

    plan, engine = agent.make_plan(a, b, transcript)
    meeting.plan = plan
    if engine == "mock":
        meeting.engine = "mock"

    match = db.execute(select(Match).where(Match.meeting_id == meeting.id)).scalar_one_or_none()
    if match is None:
        match = Match(meeting_id=meeting.id, a_user_id=meeting.a_user_id, b_user_id=meeting.b_user_id)
        db.add(match)
        db.flush()
        _send_match_mails(db, meeting, match, a, b, a_user, b_user, transcript)
        notify.match_created(db, match)
    meeting.status = "matched"
    meeting.finished_at = utcnow()


def step(db: Session, meeting_id: str) -> bool:
    """미팅을 정확히 한 스텝 진행한다. 다른 요청이 진행 중이면 아무것도 하지 않고 False."""
    if not _acquire(db, meeting_id):
        return False
    try:
        meeting = db.get(Meeting, meeting_id)
        if meeting is None:
            return False
        db.refresh(meeting)
        if meeting.status == "running":
            _step_turn(db, meeting)
        elif meeting.status == "judging":
            _step_judge(db, meeting)
        elif meeting.status == "planning":
            _step_plan(db, meeting)
        db.commit()
        return True
    except Exception:
        log.exception("meeting %s step failed", meeting_id)
        db.rollback()
        db.execute(
            update(Meeting).where(Meeting.id == meeting_id).values(status="error", finished_at=utcnow())
        )
        db.commit()
        return False
    finally:
        _release(db, meeting_id)


# ── 매칭 결재 ───────────────────────────────────────────────────────────────


def _resolve(db: Session, match: Match) -> None:
    if match.status != "pending":
        return
    if "declined" in (match.a_decision, match.b_decision):
        match.status = "declined"
    elif match.a_decision == "accepted" and match.b_decision == "accepted":
        match.status = "connected"
        match.connected_at = utcnow()
    if match.status != "pending":
        db.flush()
        notify.match_resolved(db, match)


def apply_decision(db: Session, match: Match, user_id: str, decision: str) -> None:
    if match.status != "pending":
        return  # 이미 성사/종료된 건은 되돌리지 않는다
    if match.a_user_id == user_id:
        match.a_decision = decision
    elif match.b_user_id == user_id:
        match.b_decision = decision
    _resolve(db, match)
    db.flush()


def settle_demo(db: Session, match: Match, pairs: Optional[dict[str, Any]] = None) -> None:
    """데모 주민은 매칭 6초 뒤부터, 조회되는 시점에 자동으로 수락한다 (서버리스라 lazy하게 처리)."""
    if match.status != "pending":
        return
    created = match.created_at
    if created is None or utcnow() - created < DEMO_ACCEPT_DELAY:
        return
    users = {
        u.id: u for u in db.execute(select(User).where(User.id.in_([match.a_user_id, match.b_user_id]))).scalars()
    }
    changed = False
    if users[match.a_user_id].is_demo and match.a_decision == "pending":
        match.a_decision, changed = "accepted", True
    if users[match.b_user_id].is_demo and match.b_decision == "pending":
        match.b_decision, changed = "accepted", True
    if changed:
        _resolve(db, match)
        db.commit()
