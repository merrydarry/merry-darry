"""커뮤니티 모임: 호스트가 모임을 열면 루돌프들이 훑어보고, 주인의 평소 관심사와 맞는 모임만 알림으로 제안한다.

점수(0~100) = 모임 글 임베딩 ↔ 주인의 self_vec 코사인 유사도 + (모임 제목·태그 ↔ 주인의 취미·가치관) 겹침 가산.
제안 한 줄(이유)은 받는 주인의 루돌프 관점에서 쓴다. Claude가 실패하면 그 호출만 템플릿으로 대체한다.
"""
from __future__ import annotations

import logging
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy import text as sql_text
from sqlalchemy.orm import Session

from ..models import Event, EventParticipant, Notification, Rudolph, User
from ..profile import normalise_profile
from ..serializers import busy_user_ids, iso, load_pairs, public_rudolph
from . import embeddings, llm, notify
from .agent import TONES as TONE_GUIDE
from .cards import Owner, owner_card

log = logging.getLogger("merrydarry.events")

Engine = str  # 'claude' | 'mock'

KST = timezone(timedelta(hours=9))
MAX_SUGGEST_REAL = 5  # 모임이 열릴 때 제안 알림을 받는 실사용자 수
MAX_AUTOJOIN_DEMO = 3  # 모임이 열릴 때 알아서 참가하는 데모 주민 수
MAX_SCOUT = 3  # 내 루돌프가 한 번 둘러보고 가져오는 모임 수
MIN_SCORE = 55  # 이 점수 미만이면 '관심사와 맞는다'고 보지 않는다
PARTICIPANTS_SHOWN = 8

# 취미 표현의 꼬리말처럼 그 자체로는 관심사를 가리키지 않는 낱말 (겹침 판정에서 제외)
_GENERIC = {
    "만들기", "탐방", "관람", "수집", "보기", "하기", "쓰기", "찍기", "주기", "투어", "클래스", "리뷰", "직관", "덕질",
    "사진", "공연", "프로젝트", "사이드", "지도", "모임", "번개", "연말", "크리스마스", "이브", "시간", "사람", "존중",
}


def today() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d")


def _squash(text: str) -> str:
    return re.sub(r"[\s#·,./]+", "", (text or "").lower())


def event_text(title: str, description: str, category: str, tags: list[str], place: str = "") -> str:
    parts = [title, f"분류: {category}" if category else "", f"태그: {', '.join(tags)}" if tags else "", description, place]
    return ". ".join(part.strip() for part in parts if part and part.strip())


def embed_event(event: Event) -> None:
    text = event_text(event.title, event.description, event.category, list(event.tags or []), event.place)
    event.embedding = embeddings.embed_documents([text])[0]


# ── 관심사 겹침 · 점수 ──────────────────────────────────────────────────────


def interest_hits(profile: dict[str, Any], event: dict[str, Any]) -> list[str]:
    """주인의 취미·가치관 가운데 모임(제목·태그·분류·설명)과 겹치는 것. 제안 이유에 그대로 쓴다."""
    head = _squash(f"{event['title']} {' '.join(event['tags'])}")
    body = head + _squash(event.get("description", ""))
    # 분류 '기타'는 취미 '기타(악기)'와 헷갈리므로 낱말 겹침에서는 뺀다.
    words = [*event["tags"], *([] if event["category"] == "기타" else [event["category"]])]
    labels = [_squash(t) for t in words if len(_squash(t)) >= 2 and t not in _GENERIC]
    hits: list[str] = []
    for term in [*(profile.get("hobbies") or []), *(profile.get("values") or [])]:
        squashed = _squash(term)
        if len(squashed) < 2:
            continue
        tokens = [t for t in re.split(r"\s+", term.strip()) if len(t) >= 2 and t not in _GENERIC]
        matched = (
            squashed in body  # '러닝' ⊂ '크리스마스이브 러닝 크루'
            or any(label in squashed for label in labels)  # 태그 '영화' ⊂ 취미 '독립영화'
            or any(_squash(token) in head for token in tokens)  # 취미 '재즈 LP 수집'의 '재즈' ⊂ 제목·태그
        )
        if matched and term not in hits:
            hits.append(term)
    return hits


def score_of(cosine: float, hits: int) -> int:
    """0~100. 낱말이 실제로 겹치면(hits) 확실한 신호로 보고 크게 얹고, 겹침이 없으면 유사도가 아주 높을 때만 통과시킨다.

    임베더마다 코사인 분포가 달라 구간을 따로 둔다 (matching.similarity_pct와 같은 이유).
    """
    if embeddings.provider() == "voyage":
        lo, hi = 0.30, 0.65  # 실측 전의 추정 구간. Voyage 키를 붙인 뒤 분포를 보고 조정할 것.
    else:
        # 로컬 해싱 임베딩 실측(데모 모임 6개 × 주민 13명): 무관 ≈ 0.03~0.14, 주제가 겹치면 0.15~0.32
        lo, hi = 0.08, 0.25
    base = 30 + 30 * max(0.0, min(1.0, (cosine - lo) / (hi - lo)))
    bonus = 0 if hits <= 0 else 25 + 10 * min(hits - 1, 2)
    return int(round(max(0.0, min(100.0, base + bonus))))


def event_dict(event: Event) -> dict[str, Any]:
    """스레드·프롬프트에 넘기는 순수 데이터."""
    return {
        "id": event.id,
        "title": event.title,
        "description": event.description or "",
        "category": event.category or "",
        "tags": [str(t) for t in (event.tags or [])],
        "date": event.date,
        "time": event.time,
        "place": event.place or "",
        "capacity": event.capacity,
    }


def rank_users(db: Session, event: Event, exclude: set[str]) -> list[tuple[User, Rudolph, int, list[str]]]:
    """모임 하나에 대해 온보딩을 마친 주민 전원의 점수를 매긴다 (높은 순)."""
    if event.embedding is None:
        return []
    cosine = (1 - Rudolph.self_vec.cosine_distance(event.embedding)).label("cosine")
    rows = db.execute(
        select(User, Rudolph, cosine)
        .join(Rudolph, Rudolph.user_id == User.id)
        .where(User.onboarded.is_(True), Rudolph.self_vec.is_not(None))
    ).all()
    info = event_dict(event)
    ranked = []
    for user, rudolph, cos in rows:
        if user.id in exclude:
            continue
        hits = interest_hits(normalise_profile(user.profile), info)
        ranked.append((user, rudolph, score_of(float(cos or 0), len(hits)), hits))
    ranked.sort(key=lambda row: (-row[2], row[0].created_at, row[0].id))
    return ranked


def rank_events(db: Session, me: User, my_rudolph: Rudolph, events: list[Event]) -> list[tuple[Event, int, list[str]]]:
    """주인 한 명에 대해 모임 여러 개의 점수를 매긴다 (높은 순)."""
    if my_rudolph.self_vec is None or not events:
        return []
    cosine = (1 - Event.embedding.cosine_distance(my_rudolph.self_vec)).label("cosine")
    cosines = dict(
        db.execute(select(Event.id, cosine).where(Event.id.in_([e.id for e in events]), Event.embedding.is_not(None))).all()
    )
    profile = normalise_profile(me.profile)
    ranked = []
    for event in events:
        hits = interest_hits(profile, event_dict(event))
        ranked.append((event, score_of(float(cosines.get(event.id) or 0), len(hits)), hits))
    ranked.sort(key=lambda row: (-row[1], row[0].date, row[0].time, row[0].id))
    return ranked


# ── 제안 이유 한 줄 ─────────────────────────────────────────────────────────

_WEEKDAYS = "월화수목금토일"


def date_label(date: str, time: str = "") -> str:
    try:
        d = datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        return f"{date} {time}".strip()
    return f"{d.month}월 {d.day}일({_WEEKDAYS[d.weekday()]}) {time}".strip()


def template_reason(event: dict[str, Any], hits: list[str]) -> str:
    when = date_label(event["date"], event["time"])
    where = f" {event['place']}에서" if event["place"] else ""
    if hits:
        return f"프로필에 '{hits[0]}' 항목을 적어 두셔서 눈여겨봤습니다. {when}{where} 열립니다."
    return f"프로필에 적어 두신 내용과 가까운 모임이라 보고드립니다. {when}{where} 열립니다."


def _clean_reason(text: str) -> str:
    text = re.sub(r"[*_#`]+", "", text or "")
    text = re.sub(r"\s*\n+\s*", " ", text).strip().strip("\"“”").strip()
    return text[:200]


def _reason_system(owner: Owner) -> str:
    tone = TONE_GUIDE.get(owner.tone, TONE_GUIDE["formal"])
    p = owner.profile
    return (
        f"당신은 '{owner.rudolph_name}', 솔로인 주인님({owner.nickname})을 모시는 AI 루돌프 비서입니다. "
        "서비스 '메리대리'의 커뮤니티에 새로 열린 모임을 훑어보다가, 주인님의 평소 관심사와 맞는 모임을 발견해 알림으로 제안하려 합니다.\n\n"
        f"말투: {tone} 극존칭의 사무적인 비서 말투와 무표정한 유머가 기본입니다.\n\n"
        f"주인님 프로필\n- 취미: {', '.join(p.get('hobbies') or []) or '미입력'}\n- 가치관: {', '.join(p.get('values') or []) or '미입력'}\n"
        f"- 자기소개: {p.get('intro') or '미입력'}\n- 크리스마스에 하고 싶은 것: {p.get('christmas_wish') or '미입력'}\n"
        f"- 지역: {p.get('region') or '미입력'}\n\n"
        "알림에 들어갈 '제안 이유'를 씁니다. 주인님의 실제 프로필 가운데 이 모임과 닿는 지점을 짚어, 왜 눈여겨봤는지 "
        "1~2문장(80자 안팎)의 한국어 평문으로 말합니다. 프로필에 없는 취향은 지어내지 않고, 마크다운·이모지는 쓰지 않습니다."
    )


def _event_block(event: dict[str, Any]) -> str:
    return (
        f"- 제목: {event['title']}\n- 분류: {event['category']}\n- 태그: {', '.join(event['tags']) or '없음'}\n"
        f"- 일시: {date_label(event['date'], event['time'])}\n- 장소: {event['place'] or '미정'}\n- 소개: {event['description'] or '없음'}"
    )


def write_reason(owner: Owner, event: dict[str, Any], hits: list[str]) -> tuple[str, Engine]:
    """받는 주인의 루돌프가 쓰는 한 줄. ORM을 만지지 않으므로 스레드에서 불러도 된다."""
    if llm.enabled():
        prompt = (
            f"<새로 열린 모임>\n{_event_block(event)}\n</새로 열린 모임>\n\n"
            f"주인님의 관심사 중 이 모임과 겹치는 것: {', '.join(hits) or '(직접 겹치는 낱말은 없음. 전체적인 결이 비슷함)'}\n\n"
            "이 모임을 주인님께 제안하는 이유를 써 주세요. 이유 문장만 출력합니다."
        )
        try:
            text = _clean_reason(llm.complete_text(_reason_system(owner), [{"role": "user", "content": prompt}], effort="low", max_tokens=1000))
            if text:
                return text, "claude"
        except llm.LLMError as exc:
            log.warning("event reason: Claude failed (%s) → template", exc)
    return template_reason(event, hits), "mock"


def write_reasons(jobs: list[tuple[Owner, dict[str, Any], list[str]]]) -> list[tuple[str, Engine]]:
    """여러 주인에게 보낼 이유를 한꺼번에. Claude를 쓸 때만 최대 5개를 병렬로 부른다."""
    if not jobs:
        return []
    if not llm.enabled() or len(jobs) == 1:
        return [write_reason(*job) for job in jobs]
    with ThreadPoolExecutor(max_workers=min(5, len(jobs))) as pool:
        return list(pool.map(lambda job: write_reason(*job), jobs))


PICKS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "picks": {
            "type": "array",
            "description": "주인님께 제안할 모임 (최대 3개, 맞는 것이 없으면 빈 배열)",
            "items": {
                "type": "object",
                "properties": {
                    "no": {"type": "integer", "description": "후보 목록의 번호"},
                    "reason": {"type": "string", "description": "제안 이유 1~2문장 (80자 안팎)"},
                },
                "required": ["no", "reason"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["picks"],
    "additionalProperties": False,
}


def pick_events(
    owner: Owner, candidates: list[tuple[dict[str, Any], int, list[str]]], limit: int = MAX_SCOUT
) -> tuple[list[tuple[dict[str, Any], int, str]], Engine]:
    """내 루돌프가 후보 모임 가운데 제안할 것을 고른다. → ([(모임, 점수, 이유)], 엔진)"""
    if not candidates:
        return [], "mock"
    if llm.enabled():
        listing = "\n\n".join(
            f"[{i}번] (관심사 점수 {score}점, 겹치는 관심사: {', '.join(hits) or '없음'})\n{_event_block(event)}"
            for i, (event, score, hits) in enumerate(candidates, start=1)
        )
        prompt = (
            f"<커뮤니티에 열려 있는 모임 후보>\n{listing}\n</커뮤니티에 열려 있는 모임 후보>\n\n"
            f"이 가운데 주인님께 제안할 모임을 최대 {limit}개 골라 주세요. 주인님의 프로필과 실제로 닿는 모임만 고르고, "
            "억지로 채우지 않습니다. 각 모임마다 no(후보 번호)와 reason(왜 눈여겨봤는지, 주인님께 드리는 말투로)을 씁니다."
        )
        try:
            data = llm.complete_json(_reason_system(owner), [{"role": "user", "content": prompt}], PICKS_SCHEMA, effort="low", max_tokens=4000)
            picks: list[tuple[dict[str, Any], int, str]] = []
            seen: set[int] = set()
            for item in data.get("picks") or []:
                try:
                    no = int(item.get("no"))
                except (TypeError, ValueError, AttributeError):
                    continue
                reason = _clean_reason(str(item.get("reason", "")))
                if 1 <= no <= len(candidates) and no not in seen and reason:
                    seen.add(no)
                    event, score, _hits = candidates[no - 1]
                    picks.append((event, score, reason))
            return picks[:limit], "claude"
        except llm.LLMError as exc:
            log.warning("event scout: Claude failed (%s) → template picks", exc)
    return [(event, score, template_reason(event, hits)) for event, score, hits in candidates[:limit]], "mock"


# ── 알림 ────────────────────────────────────────────────────────────────────


def event_link(event_id: str) -> str:
    return f"/community?event={event_id}"


def push_suggestion(db: Session, user_id: str, event: dict[str, Any], score: int, reason: str, engine: Engine, source: str) -> bool:
    """같은 (주인, 모임)에는 한 번만 제안한다. 새로 만들었으면 True."""
    # 탐색 요청이 동시에 두 번 들어와도(탭 두 개, 재시도) 확인→삽입이 겹치지 않도록
    # 주인별로 트랜잭션이 끝날 때까지 잠근다. 이미 다른 요청이 이 주인에게 제안을 넣는 중이면
    # 기다리지 않고 건너뛴다(교착 방지). 빠진 모임은 다음 탐색에서 다시 후보가 된다.
    locked = db.execute(
        sql_text("SELECT pg_try_advisory_xact_lock(hashtext(:key))"), {"key": f"event_suggestion:{user_id}"}
    ).scalar()
    if not locked:
        return False
    if notify.exists(db, user_id, "event_suggestion", {"event_id": event["id"]}):
        return False
    notify.push(
        db,
        user_id,
        "event_suggestion",
        f"‘{event['title']}’ 모임을 찾아왔습니다",
        reason,
        event_link(event["id"]),
        {"event_id": event["id"], "score": int(score), "reason": reason, "engine": engine, "source": source},
        actor_id=user_id,  # 제안의 주체는 내 루돌프
    )
    return True


def push_joined(db: Session, event: Event, host: User, joiner: User, joined_count: int) -> None:
    if host.is_demo or host.id == joiner.id:
        return
    if notify.exists(db, host.id, "event_joined", {"event_id": event.id, "joiner_id": joiner.id}):
        return  # 나갔다 다시 들어와도 호스트에게는 한 번만 알린다
    notify.push(
        db,
        host.id,
        "event_joined",
        f"{joiner.nickname}님이 모임에 참가했습니다",
        f"‘{event.title}’ · 현재 {joined_count}/{event.capacity}명",
        event_link(event.id),
        {"event_id": event.id, "joiner_id": joiner.id},
        actor_id=joiner.id,
    )


def push_cancelled(db: Session, event: Event, host: User) -> int:
    rows = db.execute(
        select(User)
        .join(EventParticipant, EventParticipant.user_id == User.id)
        .where(EventParticipant.event_id == event.id, User.id != host.id, User.is_demo.is_(False))
    ).scalars().all()
    for user in rows:
        notify.push(
            db,
            user.id,
            "event_cancelled",
            "참가하려던 모임이 취소되었습니다",
            f"호스트 사정으로 ‘{event.title}’({date_label(event.date, event.time)}) 모임이 취소되었습니다. "
            "루돌프가 다른 모임을 다시 알아보겠습니다.",
            "/community",
            {"event_id": event.id},
            actor_id=host.id,
        )
    return len(rows)


# ── 직렬화 ──────────────────────────────────────────────────────────────────


def status_of(event: Event, joined_count: int) -> str:
    if event.status == "cancelled":
        return "cancelled"
    if event.date < today():
        return "ended"
    return "full" if joined_count >= event.capacity else "open"


def events_out(db: Session, events: list[Event], me: User) -> list[dict[str, Any]]:
    if not events:
        return []
    ids = [e.id for e in events]
    members: dict[str, list[str]] = {e.id: [] for e in events}
    for event_id, user_id in db.execute(
        select(EventParticipant.event_id, EventParticipant.user_id)
        .where(EventParticipant.event_id.in_(ids))
        .order_by(EventParticipant.created_at, EventParticipant.user_id)
    ).all():
        members[event_id].append(user_id)

    shown: dict[str, list[str]] = {}
    for event in events:
        joined = members[event.id]
        # 호스트 → 나 → 참가한 순서
        order = sorted(joined, key=lambda uid: (uid != event.host_id, uid != me.id))
        shown[event.id] = order[:PARTICIPANTS_SHOWN]
    user_ids = {uid for event in events for uid in (event.host_id, *shown[event.id])}
    pairs = load_pairs(db, user_ids)
    busy = busy_user_ids(db, user_ids)

    suggested: dict[str, dict[str, Any]] = {}
    for data in db.execute(
        select(Notification.data)
        .where(Notification.user_id == me.id, Notification.kind == "event_suggestion")
        .order_by(Notification.created_at)
    ).scalars():
        if isinstance(data, dict) and data.get("event_id") in members:
            suggested[data["event_id"]] = {"reason": str(data.get("reason", "")), "score": int(data.get("score") or 0)}

    def person(uid: str) -> Optional[dict[str, Any]]:
        if uid not in pairs:
            return None
        user, rudolph = pairs[uid]
        return public_rudolph(user, rudolph, me.id, uid in busy)

    out = []
    for event in events:
        joined = members[event.id]
        host = person(event.host_id)
        if host is None:
            continue
        out.append(
            {
                "id": event.id,
                "title": event.title,
                "description": event.description or "",
                "category": event.category or "기타",
                "tags": [str(t) for t in (event.tags or [])],
                "date": event.date,
                "time": event.time,
                "place": event.place or "",
                "capacity": event.capacity,
                "joined_count": len(joined),
                "host": host,
                "participants": [p for p in (person(uid) for uid in shown[event.id]) if p],
                "is_host": event.host_id == me.id,
                "joined": me.id in joined,
                "status": status_of(event, len(joined)),
                "suggestion": suggested.get(event.id),
                "created_at": iso(event.created_at),
            }
        )
    return out


def event_out(db: Session, event: Event, me: User) -> dict[str, Any]:
    return events_out(db, [event], me)[0]


def joined_count(db: Session, event_id: str) -> int:
    return int(
        db.execute(select(func.count()).select_from(EventParticipant).where(EventParticipant.event_id == event_id)).scalar_one()
    )


# ── 모임이 열렸을 때: 루돌프들의 탐색 ───────────────────────────────────────


def fan_out(db: Session, event: Event, host: User) -> tuple[int, list[str]]:
    """새 모임을 주민들의 루돌프가 훑어본다. → (제안 알림을 받은 실사용자 수, 제안·자동 참가한 주민 id들)

    - 실사용자 상위 5명(점수 MIN_SCORE 이상)에게 제안 알림
    - 데모 주민 상위 3명은 알아서 참가 (자리를 다 채우지는 않는다)
    """
    ranked = [row for row in rank_users(db, event, exclude={host.id}) if row[2] >= MIN_SCORE]
    real = [row for row in ranked if not row[0].is_demo][:MAX_SUGGEST_REAL]
    free_for_demo = max(0, event.capacity - 1 - 1)  # 호스트 자리 + 사람이 들어올 자리 하나는 남긴다
    demo = [row for row in ranked if row[0].is_demo][: min(MAX_AUTOJOIN_DEMO, free_for_demo)]

    info = event_dict(event)
    jobs = [(owner_card(user, rudolph), info, hits) for user, rudolph, _score, hits in real]
    targets = [(user.id, score) for user, _rudolph, score, _hits in real]
    demo_users = [user for user, _rudolph, _score, _hits in demo]
    db.commit()  # LLM 호출 동안 트랜잭션을 열어 두지 않는다

    reasons = write_reasons(jobs)

    notified = 0
    for (user_id, score), (reason, engine) in zip(targets, reasons):
        if push_suggestion(db, user_id, info, score, reason, engine, source="host"):
            notified += 1
    count = joined_count(db, event.id)
    for user in demo_users:
        if db.get(EventParticipant, (event.id, user.id)) is None and count < event.capacity:
            db.add(EventParticipant(event_id=event.id, user_id=user.id))
            count += 1
            push_joined(db, event, host, user, count)
    db.commit()
    return notified, [user_id for user_id, _ in targets] + [user.id for user in demo_users]

