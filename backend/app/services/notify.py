"""서비스 안 알림(종 모양) — 메일과 달리 외부로 나가지 않고 notifications 테이블에만 저장"""
from __future__ import annotations

from typing import Any, Iterable, Optional

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..models import Match, Notification, Rudolph, User, utcnow
from ..serializers import busy_user_ids, iso, load_pairs, public_rudolph
from .mock import josa

KINDS = (
    "event_suggestion", "event_joined", "event_cancelled",
    "match_created", "match_connected", "match_declined", "match_ended",
)
LIST_LIMIT = 30


def push(
    db: Session,
    user_id: str,
    kind: str,
    title: str,
    body: str = "",
    link: str = "",
    data: Optional[dict[str, Any]] = None,
    actor_id: Optional[str] = None,
) -> Notification:
    row = Notification(
        user_id=user_id, kind=kind, title=title[:200], body=body, link=link[:200], data=data or {}, actor_id=actor_id
    )
    db.add(row)
    db.flush()
    return row


def exists(db: Session, user_id: str, kind: str, data: dict[str, str]) -> bool:
    """같은 (받는 사람, 종류, data의 키·값)의 알림이 이미 있는지 여부 (중복 제안/중복 알림 방지용)"""
    stmt = select(Notification.id).where(Notification.user_id == user_id, Notification.kind == kind)
    for key, value in data.items():
        stmt = stmt.where(Notification.data[key].astext == value)
    return db.execute(stmt.limit(1)).first() is not None


# ── 직렬화 ──────────────────────────────────────────────────────────────────


def listing(db: Session, user_id: str) -> dict[str, Any]:
    rows = db.execute(
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc(), Notification.id)
        .limit(LIST_LIMIT)
    ).scalars().all()
    unread = db.execute(
        select(func.count()).select_from(Notification).where(Notification.user_id == user_id, Notification.read_at.is_(None))
    ).scalar_one()
    actor_ids = {row.actor_id for row in rows if row.actor_id}
    pairs = load_pairs(db, actor_ids)
    busy = busy_user_ids(db, actor_ids) if actor_ids else set()
    items = []
    for row in rows:
        actor = None
        if row.actor_id and row.actor_id in pairs:
            a_user, a_rudolph = pairs[row.actor_id]
            actor = public_rudolph(a_user, a_rudolph, user_id, a_user.id in busy)
        items.append(
            {
                "id": row.id,
                "kind": row.kind,
                "title": row.title,
                "body": row.body,
                "link": row.link,
                "read": row.read_at is not None,
                "created_at": iso(row.created_at),
                "actor": actor,
            }
        )
    return {"items": items, "unread": int(unread)}


def mark_read(db: Session, user_id: str, ids: Optional[Iterable[str]] = None) -> None:
    stmt = update(Notification).where(Notification.user_id == user_id, Notification.read_at.is_(None))
    if ids is not None:
        id_list = [str(i) for i in ids][:200]
        if not id_list:
            return
        stmt = stmt.where(Notification.id.in_(id_list))
    db.execute(stmt.values(read_at=utcnow()))


# ── 매칭 알림 ───────────────────────────────────────────────────────────────


def _sides(db: Session, match: Match) -> list[tuple[User, Rudolph, User, Rudolph]]:
    """(받는 사람, 그 사람의 루돌프, 상대, 상대의 루돌프) — 데모 주민은 알림 대상에서 제외"""
    pairs = load_pairs(db, [match.a_user_id, match.b_user_id])
    if len(pairs) < 2:
        return []
    a, b = pairs[match.a_user_id], pairs[match.b_user_id]
    return [(mine[0], mine[1], theirs[0], theirs[1]) for mine, theirs in ((a, b), (b, a)) if not mine[0].is_demo]


def match_created(db: Session, match: Match) -> None:
    for owner, rudolph, partner, _ in _sides(db, match):
        if exists(db, owner.id, "match_created", {"match_id": match.id}):
            continue
        push(
            db,
            owner.id,
            "match_created",
            "소개팅 결과 보고서가 도착했습니다",
            f"{josa(rudolph.name, '이/가')} {partner.nickname}님 측 비서와 합의를 마쳤습니다. "
            "대화록을 확인하시고 결재해 주십시오. 사진과 연락처는 두 분이 모두 수락하신 뒤에 공개됩니다."
            + ("" if (owner.contact or "").strip() else " 수락하실 때 상대에게 공개할 연락처를 함께 적어 주시면 됩니다."),
            f"/matches/{match.id}",
            {"match_id": match.id},
            actor_id=partner.id,
        )


def match_resolved(db: Session, match: Match) -> None:
    """pending → connected/declined로 넘어간 직후에 한 번 호출"""
    if match.status == "connected":
        for owner, _, partner, _ in _sides(db, match):
            if exists(db, owner.id, "match_connected", {"match_id": match.id}):
                continue
            push(
                db,
                owner.id,
                "match_connected",
                "사진과 연락처가 공개되었습니다",
                f"{partner.nickname}님과 서로 수락하셨습니다. 이제부터는 주인님들께서 직접 연락을 이어 가시면 됩니다.",
                f"/matches/{match.id}",
                {"match_id": match.id},
                actor_id=partner.id,
            )
    elif match.status == "declined":
        decisions = {match.a_user_id: match.a_decision, match.b_user_id: match.b_decision}
        for owner, rudolph, partner, _ in _sides(db, match):
            if decisions.get(owner.id) == "declined":  # 거절한 본인에게는 알리지 않음
                continue
            if exists(db, owner.id, "match_declined", {"match_id": match.id}):
                continue
            push(
                db,
                owner.id,
                "match_declined",
                "이번 만남은 성사되지 않았습니다",
                f"{partner.nickname}님 측에서 정중히 사양하셨습니다. {josa(rudolph.name, '은/는')} 내색 없이 다음 출근을 준비하겠습니다.",
                f"/matches/{match.id}",
                {"match_id": match.id},
                actor_id=partner.id,
            )


def match_ended(db: Session, match: Match) -> None:
    """connected → ended로 넘어간 직후에 한 번 호출 (대화방을 나간 본인에게는 알리지 않음)"""
    for owner, rudolph, partner, _ in _sides(db, match):
        if owner.id == match.ended_by:
            continue
        if exists(db, owner.id, "match_ended", {"match_id": match.id}):
            continue
        push(
            db,
            owner.id,
            "match_ended",
            "대화방이 닫혔습니다",
            f"{partner.nickname}님이 대화방을 나가셨습니다. 연락처와 사진은 다시 비공개로 돌아갑니다. "
            f"{josa(rudolph.name, '은/는')} 내색 없이 다음 출근을 준비하겠습니다.",
            f"/matches/{match.id}",
            {"match_id": match.id},
            actor_id=partner.id,
        )
