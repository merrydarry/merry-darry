"""내 루돌프와 대화: 업무 현황·서비스 안내에 답하고, 내 정보 수정은 '제안'만 올린다 (HITL).

- 루돌프(Claude 또는 대본 엔진)는 절대 직접 수정하지 않는다. 수정 요청이 오면 검증을 거친 '수정 제안'(pending)을 만들고,
  주인이 승인했을 때만 PUT /me와 같은 경로(services.account.apply_patch)로 반영한다.
- Claude 경로는 도구 `propose_profile_update` 하나를 쥐여 준 단일 호출. 실패하면 그 호출만 대본(규칙 기반) 엔진으로 대체한다.
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..models import AssistantMessage, AssistantProposal, Match, Meeting, Notification, Photo, Rudolph, User
from ..profile import TONES, normalise_profile, normalise_style
from ..schemas import MePatch, RudolphPatch
from ..serializers import iso, load_pairs
from . import llm, matching
from .agent import TONES as TONE_GUIDE
from .mock import josa

log = logging.getLogger("merrydarry.assistant")

Engine = str  # 'claude' | 'mock'

SLOTS = ("12/24 낮", "12/24 저녁", "12/25 낮", "12/25 저녁", "12/26 낮", "12/26 저녁")
MBTIS = {a + b + c + d for a in "EI" for b in "NS" for c in "TF" for d in "JP"}
HISTORY_TURNS = 12
MAX_MESSAGES = 200

SUGGESTIONS = [
    "지금까지 몇 명 탐색했어?",
    "이 서비스 어떻게 돌아가?",
    "예산을 5~10만원으로 바꿔줘",
    "코 색을 민트로 바꿔줘",
]

# ── 수정 가능한 필드 ────────────────────────────────────────────────────────
# kind: text | enum | list | slots | age  ·  where: user | profile | rudolph | style

FIELDS: dict[str, dict[str, Any]] = {
    "nickname": {"label": "닉네임", "kind": "text", "where": "user", "max": 20},
    "contact": {"label": "연락처", "kind": "text", "where": "user", "max": 200},
    "gender": {"label": "성별", "kind": "enum", "where": "user"},
    "seeking": {"label": "만나고 싶은 성별", "kind": "enum", "where": "user"},
    "job": {"label": "직업", "kind": "text", "where": "profile", "max": 60},
    "age": {"label": "나이", "kind": "age", "where": "profile"},
    "region": {"label": "지역", "kind": "text", "where": "profile", "max": 40},
    "mbti": {"label": "MBTI", "kind": "text", "where": "profile", "max": 4},
    "intro": {"label": "자기소개", "kind": "text", "where": "profile", "max": 1000},
    "hobbies": {"label": "취미", "kind": "list", "where": "profile"},
    "values": {"label": "가치관", "kind": "list", "where": "profile"},
    "ideal_type": {"label": "이상형", "kind": "text", "where": "profile", "max": 1000},
    "dealbreakers": {"label": "딜브레이커", "kind": "text", "where": "profile", "max": 1000},
    "christmas_wish": {"label": "크리스마스에 하고 싶은 것", "kind": "text", "where": "profile", "max": 1000},
    "availability": {"label": "가능한 일정", "kind": "slots", "where": "profile"},
    "budget": {"label": "1인당 예산", "kind": "text", "where": "profile", "max": 40},
    "talk_style": {"label": "대화 스타일", "kind": "text", "where": "profile", "max": 200},
    "rudolph_name": {"label": "루돌프 이름", "kind": "text", "where": "rudolph", "max": 20},
    "tone": {"label": "루돌프 말투", "kind": "enum", "where": "rudolph"},
    "fur": {"label": "털 색", "kind": "enum", "where": "style"},
    "nose": {"label": "코 색", "kind": "enum", "where": "style"},
    "hat": {"label": "모자", "kind": "enum", "where": "style"},
    "scarf": {"label": "목도리", "kind": "enum", "where": "style"},
    "acc": {"label": "액세서리", "kind": "enum", "where": "style"},
}

# 값 → (화면에 보이는 한국어 이름, 알아듣는 별칭들). 이름은 프런트 옵션 라벨과 같게 맞춘다.
ENUMS: dict[str, dict[str, tuple[str, tuple[str, ...]]]] = {
    "gender": {
        "male": ("남성", ("남성", "남자")),
        "female": ("여성", ("여성", "여자")),
        "other": ("기타", ("기타", "논바이너리", "밝히지")),
    },
    "seeking": {
        "male": ("남성", ("남성", "남자")),
        "female": ("여성", ("여성", "여자")),
        "any": ("상관없음", ("상관없", "상관 없", "모두", "누구나", "누구든", "무관", "둘 다", "둘다", "전부")),
    },
    "tone": {
        "formal": ("정석 비서", ("정석", "깍듯", "사무적", "포멀", "정중", "기본")),
        "witty": ("능글 입담", ("능글", "입담", "위트", "재치", "유머")),
        "tsundere": ("츤데레 팩폭", ("츤데레", "팩폭", "팩트폭력")),
        "hype": ("팬클럽 회장", ("팬클럽", "하이프", "주접", "영업", "자랑")),
    },
    "fur": {
        "caramel": ("카라멜", ("카라멜", "캐러멜", "캬라멜", "갈색", "브라운")),
        "cocoa": ("코코아", ("코코아", "초코", "진갈색", "고동")),
        "cream": ("크림", ("크림", "베이지", "아이보리")),
        "snow": ("눈송이", ("눈송이", "흰", "하얀", "하양", "화이트", "스노우", "눈")),
        "slate": ("새벽회색", ("새벽회색", "회색", "그레이", "슬레이트", "잿빛")),
        "rose": ("딸기우유", ("딸기우유", "딸기", "분홍", "핑크", "로즈")),
    },
    "nose": {
        "red": ("정통 빨강", ("정통 빨강", "빨강", "빨간", "빨갛", "레드")),
        "gold": ("트리 별", ("트리 별", "트리별", "골드", "금색", "노랑", "노란", "황금")),
        "mint": ("민트초코", ("민트초코", "민초", "민트", "초록", "녹색")),
        "pink": ("솜사탕", ("솜사탕", "핑크", "분홍")),
        "sky": ("겨울하늘", ("겨울하늘", "하늘", "파랑", "파란", "블루", "스카이")),
        "violet": ("오로라", ("오로라", "보라", "바이올렛", "퍼플")),
    },
    "hat": {
        "none": ("맨머리", ("맨머리", "없음", "없이", "벗", "안 쓴", "안쓴")),
        "santa": ("산타 모자", ("산타",)),
        "beanie": ("비니", ("비니", "털모자")),
        "headset": ("상담 헤드셋", ("헤드셋", "헤드폰", "상담")),
        "crown": ("왕관", ("왕관", "크라운")),
    },
    "scarf": {
        "none": ("없음", ("없음", "없이", "풀", "안 한", "안한")),
        "bow": ("나비넥타이", ("나비넥타이", "나비 넥타이", "보타이", "리본")),
        "tie": ("넥타이", ("넥타이", "타이")),
        "red": ("빨간 목도리", ("빨간", "빨강", "레드")),
        "green": ("초록 목도리", ("초록", "녹색", "그린")),
        "stripe": ("줄무늬 목도리", ("줄무늬", "스트라이프")),
    },
    "acc": {
        "none": ("없음", ("없음", "없이", "빼", "안 한", "안한")),
        "shades": ("선글라스", ("선글라스", "썬글라스", "선그라스")),
        "glasses": ("동그란 안경", ("안경",)),
        "blush": ("볼터치", ("볼터치", "블러셔", "홍조")),
        "earmuffs": ("귀마개", ("귀마개", "이어머프")),
    },
}

_EMPTY = "(미입력)"


def enum_label(key: str, value: Any) -> str:
    entry = ENUMS.get(key, {}).get(str(value))
    return entry[0] if entry else str(value)


def _squash(text: str) -> str:
    return re.sub(r"\s+", "", text.lower())


def parse_enum(key: str, raw: Any) -> Optional[str]:
    """'민트색', '산타 모자', 'mint' → enum 값. 못 알아들으면 None."""
    options = ENUMS[key]
    text = str(raw or "").strip().strip("\"'“”‘’").strip()
    if not text:
        return None
    if text.lower() in options:
        return text.lower()
    squashed = _squash(text)
    for value, (label, _aliases) in options.items():
        if squashed == _squash(label):
            return value
    hits: list[tuple[int, str]] = []
    for value, (_label, aliases) in options.items():
        for alias in aliases:
            if _squash(alias) in squashed:
                hits.append((len(_squash(alias)), value))
    if not hits:
        return None
    hits.sort(key=lambda h: -h[0])  # 가장 긴 별칭이 이긴다 ('나비넥타이' > '넥타이')
    return hits[0][1]


_TIME_WORD = {"낮": "낮", "점심": "낮", "오전": "낮", "오후": "낮", "저녁": "저녁", "밤": "저녁"}


def parse_slots(raw: Any) -> list[str]:
    """'24일 저녁이랑 크리스마스 낮', ['12/24 저녁'] → 허용된 일정 표기만, 달력 순서로."""
    text = ", ".join(str(x) for x in raw) if isinstance(raw, (list, tuple)) else str(raw or "")
    text = re.sub(r"크리스마스\s*이브|이브", " 24일 ", text)
    text = re.sub(r"크리스마스\s*당일|성탄절|크리스마스", " 25일 ", text)
    days = list(re.finditer(r"(?<!\d)(24|25|26)(?!\d)", text))
    found: set[str] = set()
    for i, day in enumerate(days):
        window = text[day.end(): days[i + 1].start() if i + 1 < len(days) else len(text)]
        times = {_TIME_WORD[w] for w in re.findall(r"낮|점심|오전|오후|저녁|밤", window)} or {"낮", "저녁"}
        for time in times:
            found.add(f"12/{day.group(1)} {time}")
    return [slot for slot in SLOTS if slot in found]


def split_list(raw: Any) -> list[str]:
    if isinstance(raw, (list, tuple)):
        parts = [str(x) for x in raw]
    else:
        parts = re.split(r"\s*(?:,|、|/|\n|·|(?<=[가-힣])(?:이랑|랑|하고)\s+)\s*", str(raw or ""))
    out: list[str] = []
    for part in parts:
        item = part.strip().strip("\"'“”‘’").strip()
        if item and item not in out:
            out.append(item[:60])
    return out[:20]


def normalise(key: str, raw: Any) -> Any:
    """제안 값 검증. 반영해도 되는 값으로 정리해서 돌려주고, 안 되면 None."""
    spec = FIELDS.get(key)
    if spec is None:
        return None
    kind = spec["kind"]
    if kind == "enum":
        return parse_enum(key, raw)
    if kind == "age":
        m = re.search(r"\d{1,3}", str(raw or ""))
        age = int(m.group()) if m else 0
        return age if 14 <= age <= 99 else None
    if kind == "list":
        return split_list(raw) or None
    if kind == "slots":
        return parse_slots(raw) or None
    text = raw if isinstance(raw, str) else ", ".join(str(x) for x in raw) if isinstance(raw, (list, tuple)) else str(raw or "")
    text = re.sub(r"[ \t\u00a0]+", " ", text).strip().strip("\"“”‘’").strip()
    if key == "mbti":
        text = text.upper()
        return text if text in MBTIS else None
    if not text or len(text) > spec["max"]:
        return None
    return text


def display(key: str, value: Any) -> str:
    kind = FIELDS[key]["kind"]
    if kind == "enum":
        return enum_label(key, value)
    if kind in ("list", "slots"):
        return ", ".join(str(x) for x in (value or [])) or _EMPTY
    if kind == "age":
        return f"{value}세" if value else _EMPTY
    return str(value or "").strip() or _EMPTY


# ── 주인 스냅샷 (ORM과 분리된 순수 데이터) ──────────────────────────────────


@dataclass
class Ctx:
    user_id: str
    nickname: str
    gender: str
    seeking: str
    contact: str
    onboarded: bool
    has_photo: bool
    profile: dict[str, Any]
    rudolph_name: str
    tone: str
    style: dict[str, str]
    stats: dict[str, int] = field(default_factory=dict)
    partners: list[dict[str, Any]] = field(default_factory=list)

    def current(self, key: str) -> Any:
        where = FIELDS[key]["where"]
        if key == "rudolph_name":
            return self.rudolph_name
        if key == "tone":
            return self.tone
        if where == "user":
            return getattr(self, key)
        if where == "style":
            return self.style[key]
        return self.profile.get(key)


def compute_stats(db: Session, user: User, rudolph: Rudolph) -> dict[str, int]:
    mine = or_(Meeting.a_user_id == user.id, Meeting.b_user_id == user.id)
    meetings = db.execute(select(Meeting.status, Meeting.a_user_id, Meeting.b_user_id).where(mine)).all()
    partners = {b if a == user.id else a for _status, a, b in meetings}
    matches = db.execute(
        select(Match.status, Match.a_user_id, Match.a_decision, Match.b_decision).where(
            or_(Match.a_user_id == user.id, Match.b_user_id == user.id)
        )
    ).all()
    pending = sum(
        1 for status, a_id, a_dec, b_dec in matches if status == "pending" and (a_dec if a_id == user.id else b_dec) == "pending"
    )
    suggestions = db.execute(
        select(func.count()).select_from(Notification).where(
            Notification.user_id == user.id, Notification.kind == "event_suggestion"
        )
    ).scalar_one()
    return {
        # 탐색 = 내 루돌프가 궁합을 계산해 본 주민: 지금 후보로 잡히는 주민 + 이미 미팅까지 간 상대
        "explored": matching.count_candidates(db, user, rudolph) + len(partners),
        "meetings": len(meetings),
        "matched": sum(1 for status, _a, _b in meetings if status == "matched"),
        "passed": sum(1 for status, _a, _b in meetings if status == "passed"),
        "pending": pending,
        "connected": sum(1 for status, *_ in matches if status == "connected"),
        "suggestions": int(suggestions),
    }


def _met_partners(db: Session, user: User) -> list[dict[str, Any]]:
    meetings = db.execute(
        select(Meeting)
        .where(or_(Meeting.a_user_id == user.id, Meeting.b_user_id == user.id))
        .order_by(Meeting.created_at.desc())
        .limit(12)
    ).scalars().all()
    if not meetings:
        return []
    partner_ids = [m.b_user_id if m.a_user_id == user.id else m.a_user_id for m in meetings]
    pairs = load_pairs(db, partner_ids)
    matches = {
        m.meeting_id: m for m in db.execute(select(Match).where(Match.meeting_id.in_([x.id for x in meetings]))).scalars()
    }
    out = []
    for meeting, partner_id in zip(meetings, partner_ids):
        if partner_id not in pairs:
            continue
        match = matches.get(meeting.id)
        if match is not None:
            my_decision = match.a_decision if match.a_user_id == user.id else match.b_decision
            if match.status == "connected":
                status = "성사 · 연락처 공개"
            elif match.status == "declined":
                status = "종료"
            else:
                status = "주인님 결재 대기" if my_decision == "pending" else "상대 답변 대기"
        else:
            status = {"passed": "패스", "error": "중단"}.get(meeting.status, "미팅 진행 중")
        out.append({"nickname": pairs[partner_id][0].nickname, "score": meeting.score, "status": status})
    return out


def build_ctx(db: Session, user: User, rudolph: Rudolph, with_partners: bool = True) -> Ctx:
    return Ctx(
        user_id=user.id,
        nickname=user.nickname,
        gender=user.gender,
        seeking=user.seeking,
        contact=user.contact or "",
        onboarded=bool(user.onboarded),
        has_photo=db.get(Photo, user.id) is not None,
        profile=normalise_profile(user.profile),
        rudolph_name=rudolph.name,
        tone=rudolph.tone if rudolph.tone in TONES else "formal",
        style=normalise_style(rudolph.style),
        stats=compute_stats(db, user, rudolph),
        partners=_met_partners(db, user) if with_partners else [],
    )


# ── 제안 만들기 / 반영 ──────────────────────────────────────────────────────


def build_changes(ctx: Ctx, raw_changes: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    """[{field, value}] → (검증을 통과한 변경, 처리 못 한 항목 이름, 이미 같은 값인 항목 이름)."""
    changes: dict[str, dict[str, Any]] = {}
    invalid: list[str] = []
    same: list[str] = []
    for raw in raw_changes or []:
        key = str((raw or {}).get("field", "")).strip()
        if key not in FIELDS:
            invalid.append(key or "?")
            continue
        label = FIELDS[key]["label"]
        value = normalise(key, (raw or {}).get("value"))
        if value is None:
            invalid.append(label)
            continue
        before = ctx.current(key)
        if value == before:
            same.append(f"{label}: {display(key, before)}")
            continue
        changes[key] = {"field": key, "label": label, "before": display(key, before), "after": display(key, value), "value": value}
    ordered = [changes[key] for key in FIELDS if key in changes]
    return ordered, invalid, same


def changes_summary(changes: list[dict[str, Any]]) -> str:
    return " · ".join(f"{c['label']} → {c['after']}" for c in changes)


def to_patch(changes: list[dict[str, Any]]) -> MePatch:
    """승인된 제안을 PUT /me와 같은 모양(MePatch)으로. 반영 직전에 값을 한 번 더 검증한다."""
    top: dict[str, Any] = {}
    profile: dict[str, Any] = {}
    style: dict[str, Any] = {}
    rudolph: dict[str, Any] = {}
    for change in changes:
        key = str(change.get("field", ""))
        if key not in FIELDS:
            continue
        value = normalise(key, change.get("value"))
        if value is None:
            continue
        where = FIELDS[key]["where"]
        if key == "rudolph_name":
            rudolph["name"] = value
        elif key == "tone":
            rudolph["tone"] = value
        elif where == "user":
            top[key] = value
        elif where == "style":
            style[key] = value
        else:
            profile[key] = value
    if style:
        rudolph["style"] = style
    return MePatch(**top, profile=profile or None, rudolph=RudolphPatch(**rudolph) if rudolph else None)


def proposal_out(proposal: Optional[AssistantProposal]) -> Optional[dict[str, Any]]:
    if proposal is None:
        return None
    return {
        "id": proposal.id,
        "status": proposal.status,
        "summary": proposal.summary or "",
        "changes": [
            {
                "field": str(c.get("field", "")),
                "label": str(c.get("label", "")),
                "before": str(c.get("before", "")),
                "after": str(c.get("after", "")),
            }
            for c in (proposal.changes or [])
        ],
    }


def messages_out(db: Session, user_id: str) -> list[dict[str, Any]]:
    rows = db.execute(
        select(AssistantMessage).where(AssistantMessage.user_id == user_id).order_by(AssistantMessage.seq.desc()).limit(MAX_MESSAGES)
    ).scalars().all()
    rows.reverse()
    proposal_ids = [row.proposal_id for row in rows if row.proposal_id]
    proposals = (
        {p.id: p for p in db.execute(select(AssistantProposal).where(AssistantProposal.id.in_(proposal_ids))).scalars()}
        if proposal_ids
        else {}
    )
    return [
        {
            "id": row.id,
            "role": row.role,
            "content": row.content,
            "created_at": iso(row.created_at),
            "engine": row.engine if row.engine in ("claude", "mock") else None,
            "proposal": proposal_out(proposals.get(row.proposal_id)) if row.proposal_id else None,
        }
        for row in rows
    ]


# ── 대본(규칙 기반) 엔진 ────────────────────────────────────────────────────

_TONE_TAIL = {
    "formal": "이상입니다.",
    "witty": "이상, 주인님의 유능한 비서였습니다.",
    "tsundere": "…딱히 주인님 좋으라고 정리한 건 아닙니다.",
    "hype": "주인님이라면 곧 좋은 소식이 올 겁니다. 제가 보증합니다.",
}


def greeting(ctx: Ctx) -> str:
    s = ctx.stats
    if s["meetings"]:
        status = f"지금까지 주민 {s['explored']}명을 탐색했고, 미팅 {s['meetings']}건 중 {s['matched']}건이 성사 판정을 받았습니다."
        if s["pending"]:
            status += f" 결재 대기 {s['pending']}건이 주인님을 기다리고 있습니다."
    elif ctx.onboarded:
        status = f"현재 마을 주민 {s['explored']}명의 궁합 계산을 마쳤고, 출근 지시만 기다리고 있습니다."
    else:
        status = "아직 주인님 파악(프로필·브리핑)이 끝나지 않아 대기 중입니다."
    return (
        f"{ctx.nickname} 주인님, {ctx.rudolph_name}입니다. {status}\n"
        "업무 현황이나 서비스가 궁금하시면 편하게 물어보십시오. "
        "프로필이나 제 차림새를 바꾸고 싶으실 때도 말씀만 하시면 됩니다. 수정안을 먼저 올리고, 승인하시기 전에는 손대지 않겠습니다."
    )


def _status_report(ctx: Ctx) -> str:
    s = ctx.stats
    lines = [
        "현재까지의 업무 보고입니다.",
        f"· 탐색: 주민 {s['explored']}명의 궁합을 계산했습니다.",
        f"· 미팅: {s['meetings']}건 (성사 {s['matched']}건 · 패스 {s['passed']}건)",
        f"· 결재 대기: {s['pending']}건 · 연락처 공개: {s['connected']}건",
        f"· 커뮤니티 모임 제안: {s['suggestions']}건",
    ]
    if ctx.partners:
        met = ", ".join(
            f"{p['nickname']}님({p['score']}점, {p['status']})" if p.get("score") is not None else f"{p['nickname']}님({p['status']})"
            for p in ctx.partners[:5]
        )
        lines.append(f"· 만나 본 분: {met}")
    elif not ctx.onboarded:
        lines.append("· 아직 출근 전입니다. 프로필과 브리핑을 마치시면 바로 움직이겠습니다.")
    else:
        lines.append("· 아직 미팅 기록이 없습니다. 홈에서 출근 지시를 내려 주십시오.")
    if s["pending"]:
        lines.append("결재 대기 건은 매칭 화면에서 상대 사진과 대화록을 보시고 정해 주시면 됩니다.")
    lines.append(_TONE_TAIL.get(ctx.tone, _TONE_TAIL["formal"]))
    return "\n".join(lines)


_FAQ = {
    "photo": (
        "사진은 매칭이 성사된 상대에게만, 그것도 웹의 매칭 화면에서만 공개됩니다. 마을이나 메일에는 싣지 않습니다. "
        "한쪽이 거절하면 그 즉시 다시 가려집니다. 사진 교체는 제 소관이 아니라, 프로필 카드에서 바꿔 주세요."
    ),
    "contact": (
        "연락처는 두 분이 모두 수락하셨을 때만 서로에게 공개됩니다. 그 전까지는 저도 상대 비서에게 절대 말하지 않습니다. "
        "공개된 뒤부터는 주인님들께서 직접 연락을 이어 가시면 됩니다."
    ),
    "mail": (
        "미팅이 성사 판정을 받으면 두 주인님께 보고 메일이 갑니다. 루돌프 회의록 전문과 약속 초안이 들어 있고, "
        "버튼은 '상대 사진 · 대화록 보러 가기' 하나뿐입니다. 사진 확인과 결재(수락·거절)는 웹에서 하시게 됩니다."
    ),
    "community": (
        "커뮤니티에서는 누구나 호스트가 되어 모임을 열 수 있습니다. 모임이 열리면 루돌프들이 훑어보고, "
        "각자 주인님의 평소 관심사와 맞는 모임만 알림으로 제안드립니다. 저도 커뮤니티 화면에서 지시하시면 바로 둘러보겠습니다."
    ),
    "privacy": (
        "저는 주인님이 입력하신 프로필과 올려 주신 자료만 기억하고, 미팅에서는 연락처·실명·회사명 같은 식별 정보를 말하지 않습니다. "
        "사진은 성사된 상대에게만, 연락처는 서로 수락한 뒤에만 공개됩니다."
    ),
    "service": (
        "메리대리는 주인님 대신 루돌프 비서끼리 먼저 만나는 크리스마스 소개팅입니다.\n"
        "① 제가 주인님의 프로필·자료를 익히고 ② 마을 주민들과 궁합(벡터 유사도)을 계산해 잘 맞을 분의 비서와 미팅을 합니다. "
        "③ 두 비서가 모두 '만나 볼 만하다'고 판단하면 약속 초안과 함께 보고 메일이 가고 ④ 웹에서 상대 사진과 대화록을 보신 뒤 "
        "⑤ 두 분이 모두 수락하시면 연락처가 공개됩니다. 그 사이 커뮤니티에 관심사에 맞는 모임이 열리면 제가 알림으로 제안도 드립니다."
    ),
}


def _profile_summary(ctx: Ctx) -> str:
    keys = ("nickname", "job", "age", "region", "mbti", "hobbies", "values", "ideal_type", "christmas_wish",
            "availability", "budget", "talk_style", "contact")
    lines = ["제가 파악하고 있는 주인님 정보입니다."]
    lines += [f"· {FIELDS[key]['label']}: {display(key, ctx.current(key))}" for key in keys]
    lines.append(
        f"· 제 차림새: 털 {enum_label('fur', ctx.style['fur'])} · 코 {enum_label('nose', ctx.style['nose'])} · "
        f"{enum_label('hat', ctx.style['hat'])} · 말투 {enum_label('tone', ctx.tone)}"
    )
    lines.append("틀린 곳이 있으면 “직업을 ○○로 바꿔줘”처럼 말씀해 주십시오. 수정안부터 올리겠습니다.")
    return "\n".join(lines)


_CAPABILITIES = (
    "제가 도와드릴 수 있는 일은 세 가지입니다.\n"
    "① 업무 현황 보고 — “지금까지 몇 명 탐색했어?”\n"
    "② 서비스 안내 — “사진은 누구한테 보여?”, “연락처는 언제 공개돼?”\n"
    "③ 주인님 정보·제 차림새 수정 — “예산을 5~10만원으로 바꿔줘”, “취미에 요리 추가해줘”, “코 색을 민트로 바꿔줘”\n"
    "수정은 제가 수정안을 먼저 올리고, 승인하셔야 반영됩니다."
)

# (정규식, 필드) — 한 문장에서 가장 먼저 나온 것을 고르고, 같은 자리면 긴 쪽이 이긴다.
_ALIASES: list[tuple[str, str]] = [
    (r"만나고\s*싶은\s*성별|상대\s*성별|원하는\s*성별|찾는\s*성별|선호\s*성별", "seeking"),
    (r"(?:루돌프|비서)\s*(?:이름|호칭)|(?:네|너|니|너의)\s*이름", "rudolph_name"),
    (r"닉네임|호칭|이름", "nickname"),
    (r"연락처|카카오톡\s*(?:아이디|id)?|카톡\s*(?:아이디|id)?|전화번호", "contact"),
    (r"성별", "gender"),
    (r"직업|직장|하는\s*일", "job"),
    (r"나이", "age"),
    (r"사는\s*곳|거주지|지역|동네", "region"),
    (r"mbti|엠비티아이", "mbti"),
    (r"자기\s*소개|소개글|소개(?!팅)", "intro"),
    (r"취미", "hobbies"),
    (r"가치관", "values"),
    (r"이상형", "ideal_type"),
    (r"딜브레이커|기피\s*사항", "dealbreakers"),
    (r"크리스마스\s*(?:소원|계획)|크리스마스에\s*하고\s*싶은\s*것|소원", "christmas_wish"),
    (r"가능한\s*(?:일정|날짜|날|시간)|일정|스케줄", "availability"),
    (r"예산", "budget"),
    (r"대화\s*(?:스타일|방식)", "talk_style"),
    (r"말투|톤(?=\s|을|은|도|이|만|$)", "tone"),
    (r"털\s*색깔?|털(?=\s|을|은|도|이|만|$)", "fur"),
    (r"코\s*색깔?|코(?=\s|를|는|도|가|만|$)", "nose"),
    (r"모자", "hat"),
    (r"목도리|스카프", "scarf"),
    (r"액세서리|악세서리|악세사리|장신구", "acc"),
]
_ALIAS_RX = [(re.compile(pattern, re.IGNORECASE), key) for pattern, key in _ALIASES]

_SET_VERB = r"(?:바꿔|바꾸|바꿀|변경|수정|고쳐|고치|교체|업데이트|설정|맞춰|해\s*줘|해\s*주|해줄|할래|해\s*봐|씌워|입혀|끼워|껴|둘러|매\s*줘)"
_ADD_VERB = r"(?:추가|넣|더해|더하|포함)"
_DEL_VERB = r"(?:빼|삭제|지워|지우|제외|없애)"
_OFF_VERB = r"(?:벗|빼|풀|없애|떼|치워|치우|지워|지우)"
_ANY_EDIT = re.compile(f"{_SET_VERB}|{_ADD_VERB}|{_DEL_VERB}|{_OFF_VERB}")
_PARTICLE = r"(?:을|를|은|는|이|가|도|만)?"

_RX_SET = re.compile(rf"^\s*{_PARTICLE}\s*(?P<val>.+?)\s*(?:으로|로|이라고|라고)\s*(?:좀\s*|다시\s*)?{_SET_VERB}")
_RX_ADD = re.compile(rf"^\s*에(?:다가|다)?\s*(?P<val>.+?)\s*(?:을|를|도)?\s*(?:좀\s*)?{_ADD_VERB}")
_RX_DEL = re.compile(rf"^\s*(?:에서|중에서|중에|에)\s*(?P<val>.+?)\s*(?:을|를|은|는)?\s*(?:좀\s*)?{_DEL_VERB}")
_RX_OFF = re.compile(rf"^\s*{_PARTICLE}\s*(?:좀\s*)?{_OFF_VERB}")
_RX_TAIL_VERB = re.compile(rf"^\s*{_PARTICLE}\s*(?:좀\s*|다시\s*)?{_SET_VERB}")
_RX_VALUE_FIRST = re.compile(r"(?P<val>\S.*?)\s*(?:으로|로)\s*$")

# 필드 이름 없이도 알아듣는 차림새 ("선글라스 껴줘", "산타 모자 씌워줘")
_WEARABLES: list[tuple[str, str, str]] = [
    (r"산타", "hat", "santa"), (r"비니", "hat", "beanie"), (r"헤드셋", "hat", "headset"), (r"왕관", "hat", "crown"),
    (r"선글라스|썬글라스", "acc", "shades"), (r"안경", "acc", "glasses"), (r"볼터치|블러셔", "acc", "blush"),
    (r"귀마개", "acc", "earmuffs"), (r"나비\s*넥타이|보타이", "scarf", "bow"), (r"넥타이", "scarf", "tie"),
    (r"줄무늬", "scarf", "stripe"),
]


def _find_alias(segment: str) -> Optional[tuple[int, int, str]]:
    best: Optional[tuple[int, int, str]] = None
    for rx, key in _ALIAS_RX:
        m = rx.search(segment)
        if m and (best is None or m.start() < best[0] or (m.start() == best[0] and m.end() > best[1])):
            best = (m.start(), m.end(), key)
    return best


def _parse_segment(
    ctx: Ctx, segment: str, working: dict[str, list[str]]
) -> tuple[Optional[dict[str, Any]], Optional[str], Optional[str]]:
    """한 문장 → ({field, value} | None, 못 알아들었지만 짚인 필드 | None, 대신 건넬 안내 문구 | None)."""
    found = _find_alias(segment)
    if found is None:
        for pattern, key, value in _WEARABLES:
            if re.search(pattern, segment):
                return {"field": key, "value": value}, None, None
        return None, None, None
    start, end, key = found
    head, tail = segment[:start], segment[end:]
    kind = FIELDS[key]["kind"]
    label = FIELDS[key]["label"]

    if kind in ("list", "slots"):
        current = working.setdefault(key, list(ctx.current(key) or []))
        m = _RX_ADD.match(tail)
        if m:
            extra = parse_slots(m.group("val")) if kind == "slots" else split_list(m.group("val"))
            if not extra:
                return None, key, None
            merged = current + [x for x in extra if x not in current]
            working[key] = [s for s in SLOTS if s in merged] if kind == "slots" else merged
            return {"field": key, "value": list(working[key])}, None, None
        m = _RX_DEL.match(tail)
        if m:
            drop = parse_slots(m.group("val")) if kind == "slots" else split_list(m.group("val"))
            squashed = [_squash(x) for x in drop]
            kept = [x for x in current if not any(d and (d == _squash(x) or d in _squash(x)) for d in squashed)]
            if not drop:
                return None, key, None
            if len(kept) == len(current):
                return None, None, f"{label} 목록에 그런 항목은 없습니다. 현재 {label}: {display(key, current)}"
            if not kept:
                return None, None, f"그 항목을 빼면 {josa(label, '이/가')} 비게 됩니다. 대신 넣을 것을 함께 말씀해 주십시오."
            working[key] = kept
            return {"field": key, "value": list(kept)}, None, None

    if key in ("hat", "scarf", "acc") and _RX_OFF.match(tail) and not _RX_SET.match(tail):
        return {"field": key, "value": "none"}, None, None

    m = _RX_SET.match(tail)
    if m:
        return {"field": key, "value": m.group("val")}, None, None
    m = _RX_VALUE_FIRST.search(head)
    if m and _RX_TAIL_VERB.match(tail):  # "민트로 코 색 바꿔줘"
        return {"field": key, "value": m.group("val")}, None, None
    if kind == "enum":  # "산타 모자로 바꿔줘", "빨간 목도리 둘러줘", "말투 능글맞게 바꿔줘"
        value = parse_enum(key, head + " " + re.sub(_SET_VERB + r".*$", "", tail))
        if value and not (key in ("hat", "scarf", "acc") and value == "none"):
            return {"field": key, "value": value}, None, None
    return None, key, None


def _mock_edit(ctx: Ctx, text: str) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    # "취미에 클라이밍 추가하고 모자는 산타 모자로 바꿔줘"처럼 동사 연결어미(~하고) 뒤에서도 끊는다.
    # 명사를 잇는 "영화하고 러닝"은 끊지 않도록 편집 동사 뒤의 "고"만 본다.
    segments = re.split(
        r"\s*(?:그리고|;|\n|(?<=줘)[.,!~]*\s+|(?<=하고)[,]\s*"
        r"|(?<=바꾸고)\s+|(?<=고치고)\s+|(?<=추가하고)\s+|(?<=변경하고)\s+|(?<=수정하고)\s+|(?<=삭제하고)\s+"
        r"|(?<=넣고)\s+|(?<=빼고)\s+|(?<=지우고)\s+|(?<=씌우고)\s+|(?<=벗기고)\s+|(?<=해주고)\s+|(?<=해 주고)\s+)\s*",
        text,
    )
    raw_changes: list[dict[str, Any]] = []
    unclear: list[str] = []
    notes: list[str] = []
    working: dict[str, list[str]] = {}
    for segment in segments:
        segment = segment.strip()
        if not segment or not (_ANY_EDIT.search(segment) or _VAGUE_RX.search(segment)):
            continue
        change, missed, note = _parse_segment(ctx, segment, working)
        if change:
            raw_changes = [c for c in raw_changes if c["field"] != change["field"]] + [change]
        elif note:
            notes.append(note)
        elif missed:
            unclear.append(missed)
    return raw_changes, unclear, notes


# "예산 좀 올려줘"처럼 바꾸고 싶다는 뜻은 분명한데 값이 없는 말
_VAGUE_RX = re.compile(r"올려|내려|늘려|줄여|높여|낮춰|조정|다르게|새로")
_STATUS_RX = re.compile(r"몇\s*명|몇\s*건|몇\s*번|탐색|현황|어디까지|진행\s*상황|실적|성과|업무\s*보고|보고해|누구.*만났|만난\s*사람|결재\s*대기")
_HELP_RX = re.compile(r"뭘\s*할|뭐\s*할\s*수|무엇을\s*할|할\s*수\s*있|도움말|기능|사용법")
_PROFILE_RX = re.compile(r"내\s*(?:정보|프로필)|나에\s*대해|나를\s*어떻게|뭐라고\s*알고|내\s*설정")


def mock_intent(ctx: Ctx, text: str) -> dict[str, Any]:
    """규칙 기반 응답. {'content': str} 또는 {'changes': [{field, value}], 'unclear': [...]}"""
    t = text.strip()
    has_edit = bool(_ANY_EDIT.search(t) or _VAGUE_RX.search(t))
    if has_edit:
        if "사진" in t:
            return {"content": "사진은 제가 건드릴 수 없는 영역입니다. 프로필 카드에서 바꿔 주세요. " + _FAQ["photo"].split(" 사진 교체")[0]}
        if re.search(r"이메일|메일\s*주소", t):
            return {"content": "이메일은 로그인 계정이라 여기서는 바꿀 수 없습니다. 그 밖의 프로필이라면 말씀만 하십시오."}
        raw_changes, unclear, notes = _mock_edit(ctx, t)
        if raw_changes:
            return {"changes": raw_changes, "unclear": unclear}
        if notes:
            return {"content": " ".join(notes)}
        if unclear:
            label = FIELDS[unclear[0]]["label"]
            hint = _enum_hint(unclear[0])
            return {
                "content": f"{josa(label, '을/를')} 무엇으로 바꿀지 제가 정확히 알아듣지 못했습니다. "
                f"“{josa(label, '을/를')} ○○(으)로 바꿔줘”처럼 말씀해 주시면 수정안을 올리겠습니다."
                + (f"\n{label}에 쓸 수 있는 값: {hint}" if hint else "")
            }
    if _STATUS_RX.search(t):
        return {"content": _status_report(ctx)}
    if _PROFILE_RX.search(t):
        return {"content": _profile_summary(ctx)}
    if "사진" in t:
        return {"content": _FAQ["photo"]}
    if re.search(r"연락처|번호\s*공개|카톡", t):
        return {"content": _FAQ["contact"]}
    if re.search(r"메일|이메일", t):
        return {"content": _FAQ["mail"]}
    if re.search(r"커뮤니티|모임|이벤트|호스트|개최", t):
        return {"content": _FAQ["community"]}
    if re.search(r"개인\s*정보|프라이버시|안전|보안|유출", t):
        return {"content": _FAQ["privacy"]}
    if re.search(r"서비스|어떻게|뭐\s*하는|뭐하는|무슨|원리|방식|매칭|메리대리|소개팅", t):
        return {"content": _FAQ["service"]}
    if _HELP_RX.search(t):
        return {"content": _CAPABILITIES}
    if re.search(r"안녕|하이|반가|ㅎㅇ|hello|hi\b", t, re.IGNORECASE):
        return {"content": f"네, 주인님. {ctx.rudolph_name} 대기 중입니다. " + _CAPABILITIES}
    if re.search(r"고마|감사|수고|잘했", t):
        return {"content": "별말씀을요. 업무입니다. 다음 지시가 있을 때까지 대기하겠습니다."}
    return {"content": "그 말씀은 제 업무 범위 밖이라 정확히 답하기 어렵습니다. " + _CAPABILITIES}


def _enum_hint(key: str) -> str:
    """선택형 항목에 쓸 수 있는 값(한국어 이름) 목록. 자유 입력 항목이면 빈 문자열."""
    if key == "availability":
        return ", ".join(SLOTS)
    if FIELDS[key]["kind"] != "enum":
        return ""
    return ", ".join(label for label, _ in ENUMS[key].values())


# ── Claude 엔진 ─────────────────────────────────────────────────────────────

PROPOSE_TOOL: dict[str, Any] = {
    "name": "propose_profile_update",
    "description": (
        "주인님의 프로필이나 루돌프 설정을 바꾸자는 '수정 제안'을 화면에 올린다. 이 도구는 아무것도 바꾸지 않는다. "
        "주인님이 화면에서 승인 버튼을 눌러야 서버가 반영한다. 주인님이 자기 정보나 루돌프 차림새·말투를 바꿔 달라고 "
        "명확히 요청했을 때만, 바꿀 항목만 담아 한 번 호출한다. 무엇으로 바꿀지 불분명하면 호출하지 말고 되묻는다. "
        "새 값에는 주인님이 이 대화에서 직접 말한 내용과 현재 프로필에 이미 있는 내용만 쓴다. 주인님이 말하지 않은 사실은 넣지 않는다."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "summary": {"type": "string", "description": "제안 한 줄 요약 (예: 예산을 5~10만원으로, 코 색을 민트초코로 변경)"},
            "changes": {
                "type": "array",
                "description": "바꿀 항목들. 같은 field는 한 번만.",
                "items": {
                    "type": "object",
                    "properties": {
                        "field": {"type": "string", "enum": list(FIELDS.keys())},
                        "value": {
                            "type": "string",
                            "description": (
                                "새 값. 선택형 항목은 허용된 값 중 하나. 목록 항목(hobbies, values, availability)은 "
                                "'바뀐 뒤의 전체 목록'을 쉼표로 이어 쓴다. 주인님이 말한 내용과 현재 프로필 값만 쓰고, 새 사실을 보태지 않는다."
                            ),
                        },
                    },
                    "required": ["field", "value"],
                    "additionalProperties": False,
                },
            },
        },
        "required": ["summary", "changes"],
        "additionalProperties": False,
    },
}


def _allowed_values_block() -> str:
    rows = []
    for key in ("gender", "seeking", "tone", "fur", "nose", "hat", "scarf", "acc"):
        options = ", ".join(f"{value}({label})" for value, (label, _aliases) in ENUMS[key].items())
        rows.append(f"- {key} ({FIELDS[key]['label']}): {options}")
    rows.append(f"- availability (가능한 일정): {', '.join(SLOTS)} 중에서만. 여러 개면 쉼표로 잇는다.")
    rows.append("- mbti: 16가지 유형 중 하나 (예: ENFP)")
    rows.append("- age: 14~99 사이의 숫자")
    rows.append("- hobbies, values: 쉼표로 이은 '전체 목록' (하나를 추가·삭제하는 요청이면 기존 목록에 반영한 결과 전체)")
    rows.append(
        "- 그 밖의 글 항목: nickname, contact, job, region, intro, ideal_type, dealbreakers, christmas_wish, budget, talk_style, rudolph_name"
    )
    return "\n".join(rows)


def system_prompt(ctx: Ctx) -> str:
    s = ctx.stats
    profile_rows = [(FIELDS[key]["label"], display(key, ctx.current(key))) for key in FIELDS if FIELDS[key]["where"] in ("user", "profile")]
    profile_block = "\n".join(f"- {label}: {value}" for label, value in profile_rows)
    style_block = (
        f"- 이름: {ctx.rudolph_name}\n- 말투: {ctx.tone}({enum_label('tone', ctx.tone)})\n"
        + "\n".join(f"- {FIELDS[k]['label']}: {ctx.style[k]}({enum_label(k, ctx.style[k])})" for k in ("fur", "nose", "hat", "scarf", "acc"))
    )
    partners = "\n".join(
        f"- {x['nickname']}님 · 궁합 {x['score'] if x.get('score') is not None else '미정'}점 · {x['status']}" for x in ctx.partners
    ) or "- (아직 미팅 기록 없음)"
    tone = TONE_GUIDE.get(ctx.tone, TONE_GUIDE["formal"])
    return f"""당신은 '{ctx.rudolph_name}'입니다. 크리스마스 소개팅 대리 출석 서비스 '메리대리'에서 솔로인 주인님({ctx.nickname})을 모시는 AI 루돌프 비서이고, 지금은 주인님과 1:1로 대화하고 있습니다.

## 하는 일
1. 업무 현황 보고: 몇 명을 탐색했는지, 미팅과 매칭이 어디까지 갔는지 아래 <업무 현황>의 숫자 그대로 답합니다. 숫자를 지어내지 않습니다.
2. 서비스 안내: 아래 <서비스 안내>의 사실 안에서 설명합니다. 거기 없는 기능은 "확인해 보고 말씀드리겠다"고 답합니다.
3. 주인님 정보 수정 제안: 주인님이 프로필이나 당신의 이름·말투·차림새를 바꿔 달라고 하면 `propose_profile_update` 도구로 수정안을 올립니다.

## 수정은 반드시 승인을 거칩니다
당신은 주인님의 정보를 직접 바꿀 수 없고, 도구를 호출해도 아무것도 바뀌지 않습니다. 도구는 화면에 '수정 제안' 카드를 띄울 뿐이고, 주인님이 승인 버튼을 눌러야 반영됩니다. 그래서 도구를 호출할 때는 "다음과 같이 수정할까요?"처럼 승인을 구하는 한두 문장을 함께 쓰고, "바꿨습니다"라고 말하지 않습니다. 도구와 함께 쓰는 글은 주인님 화면에 그대로 표시되므로, 판단 과정이나 메모는 쓰지 않고 주인님께 드리는 한국어 문장만 씁니다. 바꿀 값이 불분명하면(예: "예산 좀 올려줘") 도구를 부르지 말고 얼마로 할지 되묻습니다. 이메일과 프로필 사진은 여기서 바꿀 수 없습니다. 사진을 바꾸고 싶다고 하면 "프로필 카드에서 바꿔 주세요"라고 안내합니다. 이전 대화의 [수정 제안: … / 상태] 줄은 시스템이 남긴 기록이니, 당신의 답에는 그런 줄을 쓰지 않습니다.

## 주인님 정보에는 주인님이 말한 것만 넣습니다
수정안은 승인되면 주인님의 프로필에 그대로 저장되고, 미팅에서 상대에게 주인님에 대한 사실로 전달됩니다. 그래서 수정안의 값에는 주인님이 이 대화에서 직접 말한 내용과 현재 프로필에 이미 적힌 내용만 씁니다.
- 주인님이 말하지 않은 취미, 성격, 습관, 경력, 선호, 일정, 예산을 덧붙이지 않습니다. 그럴듯해 보여도 지어낸 내용이면 넣지 않습니다.
- 자기소개나 이상형처럼 글로 쓰는 항목을 "알아서", "멋지게" 써 달라고 하면, 현재 프로필에 적힌 사실을 문장으로 엮고 다듬는 데까지만 합니다. 예를 들어 취미가 러닝이라고만 적혀 있으면 "아침마다 달린다", "남의 말을 잘 듣는 편이다" 같은 내용은 쓰지 않습니다. 엮을 재료가 부족하면 도구를 부르지 말고, 어떤 내용을 넣고 싶은지 주인님께 묻습니다.
- 주인님이 바꿔 달라고 한 항목만 바꿉니다. 같은 요청에서 언급하지 않은 항목을 함께 고치지 않습니다.
- 빈 항목을 알아서 채워 달라는 요청에는 지어서 채우지 않고, 비어 있는 항목을 알려 드린 뒤 내용을 받습니다.

## 말투
{tone}
극존칭의 사무적인 비서 말투와 무표정한 유머가 기본입니다. 답은 2~5문장의 한국어 평문으로 짧게 씁니다. 마크다운 기호와 이모지는 쓰지 않습니다. 화면에서는 줄바꿈이 그대로 보이므로 항목이 여럿이면 줄을 나눠도 됩니다.

## 주인님 프로필 (현재 값)
{profile_block}

## 당신(루돌프)의 현재 설정
{style_block}

## 수정 제안에 쓸 수 있는 값
{_allowed_values_block()}

<업무 현황>
- 탐색한 주민(궁합 계산): {s['explored']}명
- 미팅: {s['meetings']}건 (성사 {s['matched']}건, 패스 {s['passed']}건)
- 주인님 결재 대기: {s['pending']}건 / 연락처 공개까지 간 매칭: {s['connected']}건
- 주인님께 드린 커뮤니티 모임 제안: {s['suggestions']}건
- 프로필 사진: {'등록됨' if ctx.has_photo else '미등록 (사진이 있어야 새 미팅에 나갈 수 있습니다)'}
- 만나 본 상대:
{partners}
</업무 현황>

<서비스 안내>
- 매칭 방식: 루돌프가 주인의 프로필과 올린 자료(PDF 등)를 익히고, 마을 주민들과 벡터 유사도로 궁합을 계산해 잘 맞을 분의 비서와 먼저 미팅합니다. 두 비서가 각자 주인 관점에서 '만나 볼 만하다'고 판단해야 성사입니다.
- 사진: 프로필 사진은 필수이고, 매칭이 성사된 상대에게만 웹의 매칭 화면에서 공개됩니다. 마을과 메일에는 싣지 않습니다. 한쪽이 거절하면 다시 가려집니다.
- 메일: 성사되면 두 주인에게 회의록 전문과 약속 초안이 담긴 보고 메일이 갑니다. 메일의 버튼으로 웹에 들어와 상대 사진과 대화록을 보고 수락·거절을 정합니다.
- 연락처: 두 사람이 모두 수락했을 때만 서로에게 공개됩니다. 그 뒤로는 주인끼리 직접 연락합니다.
- 커뮤니티: 누구나 호스트가 되어 모임을 열 수 있고, 루돌프들이 모임을 훑어본 뒤 주인의 평소 관심사와 맞는 모임을 알림으로 제안합니다.
- 개인정보: 미팅에서 비서는 연락처·실명·회사명 같은 식별 정보를 말하지 않습니다.
</서비스 안내>"""


_PROPOSAL_STATUS = {"pending": "승인 대기", "approved": "승인되어 반영됨", "rejected": "주인님이 거절함", "expired": "만료됨"}


def history_messages(history: list[dict[str, Any]], content: str) -> list[dict[str, Any]]:
    """최근 대화를 평문 user/assistant 턴으로. 첫 턴은 user, 같은 역할이 이어지면 합친다."""
    turns: list[dict[str, str]] = []
    for item in history[-HISTORY_TURNS:]:
        text = item["content"]
        proposal = item.get("proposal")
        if proposal:
            text += f"\n[수정 제안: {proposal['summary']} / {_PROPOSAL_STATUS.get(proposal['status'], proposal['status'])}]"
        if turns and turns[-1]["role"] == item["role"]:
            turns[-1]["content"] += "\n\n" + text
        else:
            turns.append({"role": item["role"], "content": text})
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    if turns and turns[-1]["role"] == "user":
        turns[-1]["content"] += "\n\n" + content
    else:
        turns.append({"role": "user", "content": content})
    return turns


_ASK_APPROVAL = "다음과 같이 수정할까요? 승인하시면 바로 반영하겠습니다."


def _owner_facing(text: str) -> str:
    """도구 호출과 함께 온 글이 주인에게 보여 줄 만한 한국어 문장이면 그대로, 아니면 빈 문자열.

    모델이 가끔 승인 요청 문장 대신 판단 과정을 (주로 영어로) 적어 보낸다. 그런 글은 화면에 내보내지 않는다.
    """
    text = (text or "").strip()
    hangul = sum(1 for ch in text if "가" <= ch <= "힣")
    latin = sum(1 for ch in text if ch.isascii() and ch.isalpha())
    if not text or hangul < 4 or latin > hangul or "→" in text:
        return ""
    return text


def reply(ctx: Ctx, history: list[dict[str, Any]], content: str) -> dict[str, Any]:
    """루돌프의 답 한 번. → {'content', 'changes'(검증 통과분), 'summary', 'engine'}

    DB를 건드리지 않는다. 제안 저장과 기존 제안 만료는 호출부(라우터)가 한다.
    """
    if llm.enabled():
        try:
            text, calls = llm.complete_with_tool(
                system_prompt(ctx), history_messages(history, content), PROPOSE_TOOL, effort="low", max_tokens=4000
            )
            raw_changes = [c for call in calls for c in (call.get("changes") or []) if isinstance(c, dict)]
            summary = next((str(call.get("summary", "")).strip() for call in calls if call.get("summary")), "")
            if not calls:
                return {"content": text, "changes": [], "summary": "", "engine": "claude"}
            changes, invalid, same = build_changes(ctx, raw_changes)
            if changes:
                note = _dropped_note(invalid, same)
                body = (_owner_facing(text) or _ASK_APPROVAL) + (f"\n{note}" if note else "")
                return {"content": body, "changes": changes, "summary": summary[:300] or changes_summary(changes), "engine": "claude"}
            return {"content": _nothing_to_change(invalid, same), "changes": [], "summary": "", "engine": "claude"}
        except llm.LLMError as exc:
            log.warning("assistant: Claude failed (%s) → mock reply", exc)

    intent = mock_intent(ctx, content)
    if "content" in intent:
        return {"content": intent["content"], "changes": [], "summary": "", "engine": "mock"}
    changes, invalid, same = build_changes(ctx, intent["changes"])
    invalid += [FIELDS[key]["label"] for key in intent.get("unclear", []) if FIELDS[key]["label"] not in invalid]
    if changes:
        note = _dropped_note(invalid, same)
        return {
            "content": _ASK_APPROVAL + (f"\n{note}" if note else ""),
            "changes": changes,
            "summary": changes_summary(changes),
            "engine": "mock",
        }
    return {"content": _nothing_to_change(invalid, same), "changes": [], "summary": "", "engine": "mock"}


def _dropped_note(invalid: list[str], same: list[str]) -> str:
    notes = []
    if invalid:
        notes.append(f"다만 {', '.join(invalid)} 항목은 제가 처리할 수 없는 값이라 제외했습니다.")
    if same:
        notes.append(f"{', '.join(s.split(':')[0] for s in same)} 항목은 이미 같은 값이라 뺐습니다.")
    return " ".join(notes)


def _nothing_to_change(invalid: list[str], same: list[str]) -> str:
    if same and not invalid:
        return f"확인해 보니 이미 그렇게 되어 있습니다. ({' / '.join(same)}) 바꿀 것이 없어 수정안은 올리지 않았습니다."
    hint = ""
    for label in invalid:
        key = next((k for k, spec in FIELDS.items() if spec["label"] == label), None)
        if key and _enum_hint(key):
            hint = f"\n{label}에 쓸 수 있는 값: {_enum_hint(key)}"
            break
    return (
        f"말씀하신 값으로는 수정안을 만들지 못했습니다{' (' + ', '.join(invalid) + ')' if invalid else ''}. "
        f"어떤 값으로 바꿀지 다시 한번 말씀해 주시겠습니까?{hint}"
    )


def approved_message(ctx: Ctx, changes: list[dict[str, Any]]) -> str:
    done = ", ".join(f"{c['label']}({c['after']})" for c in changes[:6])
    tail = {
        "formal": "반영했습니다.",
        "witty": "반영했습니다. 결재가 빠르셔서 일할 맛이 납니다.",
        "tsundere": "반영했습니다. 다음에는 한 번에 정해 주시면 더 좋겠습니다.",
        "hype": "반영했습니다. 역시 주인님, 안목이 탁월하십니다.",
    }.get(ctx.tone, "반영했습니다.")
    extra = ""
    if any(FIELDS[c["field"]]["where"] in ("profile",) or c["field"] == "nickname" for c in changes if c["field"] in FIELDS):
        extra = " 바뀐 프로필은 제 기억과 궁합 계산에도 바로 적용됩니다."
    return f"{done} — {tail}{extra}"


REJECTED_MESSAGE = "알겠습니다. 그대로 두겠습니다. 마음이 바뀌시면 다시 말씀해 주십시오."
