"""대본(mock) 엔진: Claude 자격 증명이 없거나 호출이 실패했을 때 쓰는 프로필 기반 템플릿.

두 주인의 실제 프로필 필드(취미·직업·일정·예산·크리스마스 소원)를 끼워 넣어 그럴듯하게 읽히도록 한다.
결과는 입력이 같으면 항상 같다 (결정적).
"""
from __future__ import annotations

import re
import zlib
from typing import Any, Optional

from .cards import Owner

# ── 한국어 조사 ─────────────────────────────────────────────────────────────


def _has_batchim(word: str) -> Optional[int]:
    """마지막 글자의 종성 인덱스 (없으면 0). 한글이 아니면 None."""
    for ch in reversed(word.strip()):
        if "가" <= ch <= "힣":
            return (ord(ch) - 0xAC00) % 28
        if ch.isdigit():
            return 1 if ch in "013678" else 0
        if ch.isalpha():
            return None
    return None


def josa(word: str, pair: str) -> str:
    """josa('영화', '을/를') → '영화를'. pair: 은/는 · 이/가 · 을/를 · 과/와 · 으로/로 · 이라고/라고"""
    with_b, without_b = pair.split("/")
    jong = _has_batchim(word)
    if jong is None:
        return f"{word}{with_b}({without_b})" if pair != "으로/로" else f"{word}(으)로"
    if pair == "으로/로" and jong == 8:  # ㄹ 받침
        return word + without_b
    return word + (with_b if jong else without_b)


def _seed(*parts: str) -> int:
    return zlib.crc32("|".join(parts).encode("utf-8"))


def _and(items: list[str], limit: int = 2) -> str:
    items = [i for i in items if i][:limit]
    if not items:
        return ""
    if len(items) == 1:
        return items[0]
    return josa(items[0], "과/와") + " " + items[1]


def _shared(a: list[str], b: list[str]) -> list[str]:
    out = []
    for x in a:
        for y in b:
            xs, ys = x.replace(" ", ""), y.replace(" ", "")
            if xs and ys and (xs in ys or ys in xs) and x not in out:
                out.append(x if len(x) <= len(y) else y)
    return out


def _slots_overlap(a: list[str], b: list[str]) -> list[str]:
    return [slot for slot in a if slot in b]


def _budget_rank(budget: str) -> Optional[int]:
    nums = [int(n) for n in re.findall(r"\d+", budget or "")]
    if not nums:
        return None
    return max(nums)


def _budget_close(a: str, b: str) -> bool:
    ra, rb = _budget_rank(a), _budget_rank(b)
    if ra is None or rb is None:
        return True
    return abs(ra - rb) < 5


def _wish_np(wish: str) -> str:
    """'…에서 편하게 대화하고 싶어요.' → '…에서 편하게 대화하기' (문장 속에 끼워 넣기 좋은 명사구)."""
    text = (wish or "").strip().rstrip(".!~ ")
    m = re.match(r"^(.+)고\s*싶(?:어요|습니다|네요|어|다)$", text)
    return (m.group(1) + "기") if m else text


def _meeting_place(ra: str, rb: str) -> str:
    ra, rb = (ra or "").strip(), (rb or "").strip()
    if not ra or not rb or ra == rb:
        return f"{ra or rb or '서울'} 근처"
    if ra in rb or rb in ra:  # '서울' vs '서울 성수' → 더 구체적인 쪽
        return f"{max(ra, rb, key=len)} 근처"
    ha, hb = ra.split()[0], rb.split()[0]
    if ha == hb and len(ra.split()) > 1 and len(rb.split()) > 1:  # '서울 성수' vs '서울 마포'
        return f"{ha} {ra.split(None, 1)[1]}·{rb.split(None, 1)[1]} 중간 지점"
    return f"{josa(ra, '과/와')} {rb} 중간 지점"


def _caution(owner: Owner) -> str:
    if owner.cautions:
        text = owner.cautions[0].rstrip(". ")
        return text + "."
    if owner.hobbies:
        return f"{owner.hobbies[0]} 이야기가 시작되면 30분은 멈추지 않으시는 문제가 있습니다."
    return "처음 10분은 말수가 적으시다가 이후 갑자기 말씀이 많아지시는 경향이 있습니다."


# ── 미팅 대사 ───────────────────────────────────────────────────────────────

STAGES = ["인사·주인 소개", "취향/가치관 탐색", "약점 폭로·조율", "일정/예산 조율", "마무리 인사"]


def stage_index(turn: int, max_turns: int) -> int:
    return min(len(STAGES) - 1, (turn * len(STAGES)) // max(max_turns, 1))


def _nth_in_stage(turn: int, max_turns: int) -> int:
    stage = stage_index(turn, max_turns)
    n = 0
    for t in range(turn - 1, -1, -1):
        if stage_index(t, max_turns) != stage:
            break
        n += 1
    return n


def meeting_line(me: Owner, other: Owner, turn: int, max_turns: int) -> str:
    p, q = me.profile, other.profile
    stage = stage_index(turn, max_turns)
    nth = _nth_in_stage(turn, max_turns)
    shared = _shared(me.hobbies, other.hobbies)
    overlap = _slots_overlap(p.get("availability") or [], q.get("availability") or [])
    hobby = me.hobbies[0] if me.hobbies else "산책"
    job = p.get("job") or ""
    wish = _wish_np(p.get("christmas_wish") or "")
    values = _and(p.get("values") or [], 2)
    avail = ", ".join((p.get("availability") or [])[:3])
    budget = p.get("budget") or ""

    if stage == 0:
        if nth % 2 == 0:
            job_part = f"{josa(job, '으로/로')} 일하시며 " if job else ""
            hobby_part = f"평소 {josa(_and(me.hobbies), '을/를')} 즐기십니다" if me.hobbies else "평소 조용히 지내시는 편입니다"
            wish_part = (
                f"이번 크리스마스에는 '{wish}'{josa(wish, '을/를')[len(wish):]} 함께할 분을 찾고 계셔서 이렇게 찾아뵈었습니다."
                if wish
                else "이번 크리스마스를 함께 보낼 분을 찾고 계셔서 이렇게 찾아뵈었습니다."
            )
            return f"안녕하십니까, {me.rudolph_name}입니다. 저희 주인님께서는 {job_part}{hobby_part}. {wish_part}"
        job_part = f"{job} 일을 하고 계시고, " if job else ""
        shared_part = (
            f" 마침 {josa(shared[0], '은/는')} 저희 주인님께서도 아끼시는 분야라 반갑습니다." if shared else ""
        )
        return (
            f"반갑습니다, {me.rudolph_name}입니다. 저희 주인님께서는 {job_part}{hobby}에 진심이신 분입니다.{shared_part} "
            "실례지만 그쪽 주인님께서는 첫 만남에서 대화를 주도하시는 편인지요?"
        )

    if stage == 1:
        if nth % 2 == 0:
            talk = p.get("talk_style") or ""
            talk_part = (
                f"대화 스타일은 본인께서 '{talk}'{'이라고' if (_has_batchim(talk) or 0) else '라고'} 직접 적어 주셨습니다."
                if talk
                else "대화는 상대에 맞춰 조절하시는 편입니다."
            )
            values_part = (
                f" 사람을 보실 때는 {josa(values, '을/를')} 가장 중요하게 여기십니다." if values else ""
            )
            return f"{talk_part}{values_part} 그쪽 주인님께서는 어떤 점을 중요하게 보시는지요?"
        ideal = p.get("ideal_type") or ""
        values_part = f"저희 주인님께서는 {josa(values, '을/를')} 중요하게 보십니다." if values else "저희 주인님께서는 편안함을 가장 중요하게 보십니다."
        ideal_part = (
            f" 이상형 란에는 '{ideal}'{'이라고' if (_has_batchim(ideal) or 0) else '라고'} 적어 주셨는데, 말씀을 들어 보니 크게 벗어나지 않는 듯합니다."
            if ideal
            else " 말씀을 들어 보니 결이 크게 다르지 않은 듯합니다."
        )
        return values_part + ideal_part

    if stage == 2:
        if nth % 2 == 0:
            return (
                f"공정한 미팅을 위해 미리 보고드립니다. 저희 주인님께는 다음과 같은 주의사항이 있습니다. {_caution(me)} "
                "해당 부분은 제가 사전에 주의를 드리겠습니다."
            )
        return f"…그 부분은 꼭 부탁드리겠습니다. 저희 쪽도 숨기지 않겠습니다. {_caution(me)}"

    if stage == 3:
        if nth % 2 == 0:
            lead = "…그 부분은 꼭 부탁드리겠습니다. " if stage_index(turn - 1, max_turns) == 2 else ""
            avail_part = f"저희 주인님께서는 {avail} 일정이 가능하시고" if avail else "저희 주인님께서는 일정이 비교적 자유로우시고"
            budget_part = f", 예산은 1인당 {budget} 선을 생각하고 계십니다." if budget else ", 예산은 유연하게 보고 계십니다."
            return f"{lead}일정을 말씀드리면 {avail_part}{budget_part} 그쪽 사정은 어떠신지요?"
        if overlap:
            sched = f"다행히 {josa(overlap[0], '이/가')} 겹칩니다."
        elif avail:
            sched = f"일정은 조율이 조금 필요하겠습니다만, 저희는 {avail} 가능합니다."
        else:
            sched = "일정은 저희가 맞춰 드릴 수 있습니다."
        if budget and q.get("budget"):
            money = (
                f" 예산도 저희 쪽이 1인당 {budget}이라 무리가 없겠습니다."
                if _budget_close(budget, q["budget"])
                else f" 예산은 저희 쪽이 1인당 {budget}이라, 중간 지점을 찾으면 되겠습니다."
            )
        else:
            money = ""
        idea = f" 당일에는 '{wish}' 쪽으로 준비해 보면 어떨까 합니다." if wish else ""
        return f"{sched}{money}{idea}"

    # 마무리
    closers = [
        "좋습니다. 오늘 나눈 이야기는 가감 없이 주인님께 보고드리겠습니다. 좋은 소식으로 다시 뵙기를 바랍니다.",
        "저도 같은 생각입니다. 보고서는 오늘 중으로 올리겠습니다. 두 분이 직접 뵙게 된다면 저희는 조용히 퇴근하겠습니다.",
    ]
    return closers[nth % len(closers)]


# ── 평가 ────────────────────────────────────────────────────────────────────


def verdict(me: Owner, other: Owner, similarity: float) -> dict[str, Any]:
    p, q = me.profile, other.profile
    shared = _shared(me.hobbies, other.hobbies)
    shared_values = _shared(p.get("values") or [], q.get("values") or [])
    mine, theirs = p.get("availability") or [], q.get("availability") or []
    overlap = _slots_overlap(mine, theirs)

    score = float(similarity) + (_seed(me.user_id, other.user_id) % 9) - 3
    if overlap:
        score += 4
    elif mine and theirs:
        score -= 14  # 일정이 하나도 안 겹치면 만남 자체가 어렵다
    if not _budget_close(p.get("budget") or "", q.get("budget") or ""):
        score -= 3
    score_i = int(max(35, min(97, round(score))))
    is_match = score_i >= 60

    good: list[str] = []
    if shared:
        good.append(f"{', '.join(shared[:2])} 취향이 겹쳐 대화가 끊길 걱정이 적습니다")
    if shared_values:
        good.append(f"두 분 모두 {josa(shared_values[0], '을/를')} 중요하게 보십니다")
    if overlap:
        good.append(f"{overlap[0]}에 두 분 일정이 맞습니다")
    if len(good) < 2:
        good.append("상대 비서의 응대가 정중했습니다. 비서는 주인을 닮는다고 하니 좋은 신호입니다")
    if len(good) < 2:
        good.append(f"{other.nickname}님의 '{(other.hobbies or ['취미'])[0]}' 이야기에 주인님께서 흥미를 보이실 것 같습니다")

    concerns: list[str] = []
    if mine and theirs and not overlap:
        concerns.append("가능한 일정이 겹치지 않아 한쪽의 양보가 필요합니다")
    if not _budget_close(p.get("budget") or "", q.get("budget") or ""):
        concerns.append(f"예산 눈높이가 다릅니다 ({p.get('budget')} vs {q.get('budget')})")
    if not concerns and me.hobbies:
        concerns.append(f"첫 만남에서 {me.hobbies[0]} 이야기는 10분 이내로 권고드립니다")

    job = q.get("job") or "직업 미상"
    if is_match:
        headline = f"{other.nickname}님, 서류 통과입니다. 면접은 크리스마스에 보시면 됩니다."
        report = (
            f"주인님, {other.nickname}님({job}) 측 비서와 미팅을 마쳤습니다. 종합 {score_i}점으로 직접 만나 보시기를 권해 드립니다. "
            "수락하시면 연락처 교환은 제가 처리하겠습니다."
        )
    else:
        headline = "정중히 보류를 건의드립니다. 저는 다시 출근하겠습니다."
        report = (
            f"주인님, {other.nickname}님({job}) 측 비서와 미팅을 마쳤습니다. 종합 {score_i}점으로 이번에는 보류를 건의드립니다. "
            "더 잘 맞는 분을 찾아 다시 보고드리겠습니다."
        )
    return {
        "score": score_i,
        "verdict": "match" if is_match else "pass",
        "headline": headline,
        "good_points": good[:3],
        "concerns": concerns[:2],
        "report": report,
    }


# ── 약속 초안 ───────────────────────────────────────────────────────────────

_WEEKDAYS_2026 = {"12/24": "목", "12/25": "금", "12/26": "토", "12/27": "일", "12/31": "목"}
_TIMES = [("저녁", "19:00"), ("밤", "21:00"), ("낮", "13:00"), ("점심", "12:30"), ("오전", "11:00"), ("오후", "15:00")]


def plan(a: Owner, b: Owner) -> dict[str, str]:
    pa, pb = a.profile, b.profile
    overlap = _slots_overlap(pa.get("availability") or [], pb.get("availability") or [])
    slot = (overlap or pa.get("availability") or pb.get("availability") or ["12/24 저녁"])[0]
    m = re.search(r"(\d{1,2})\s*/\s*(\d{1,2})", slot)
    if m:
        key = f"{int(m.group(1))}/{int(m.group(2))}"
        weekday = _WEEKDAYS_2026.get(key)
        date = f"{int(m.group(1))}월 {int(m.group(2))}일" + (f" ({weekday})" if weekday else "")
    else:
        date = slot
    time = next((t for word, t in _TIMES if word in slot), "19:00")

    place = _meeting_place(pa.get("region") or "", pb.get("region") or "")
    shared = _shared(a.hobbies, b.hobbies)
    activity = (
        _wish_np(pa.get("christmas_wish") or "")
        or _wish_np(pb.get("christmas_wish") or "")
        or (f"{shared[0]} 함께하기" if shared else "따뜻한 저녁 식사")
    )
    ra, rb = _budget_rank(pa.get("budget") or ""), _budget_rank(pb.get("budget") or "")
    if ra is not None and rb is not None:
        budget = f"1인당 {min(ra, rb)}만원 이내"
    else:
        budget = f"1인당 {pa.get('budget') or pb.get('budget') or '3~5만원'}"
    note = (
        f"두 분 일정이 겹치는 {slot} 기준으로 잡았습니다. " if overlap else f"일정이 정확히 겹치지 않아 {josa(slot, '을/를')} 우선 제안드립니다. "
    ) + "장소 예약은 주인님들께서 직접 진행해 주시기 바랍니다. 비서는 예약 전화가 서툽니다."
    return {"date": date, "time": time, "place": place, "activity": activity, "budget": budget, "note": note}


# ── 브리핑 ──────────────────────────────────────────────────────────────────


def briefing(owner: Owner) -> dict[str, Any]:
    p = owner.profile
    hobbies = owner.hobbies
    bits = [b for b in (p.get("region"), p.get("job")) if b]
    lead = "의 ".join(bits) if len(bits) == 2 else (bits[0] if bits else "크리스마스 솔로")
    one_liner = f"{lead}, {hobbies[0]}에 진심인 분" if hobbies else f"{lead}, 알고 보면 다정한 분"
    if len(one_liner) > 40:
        one_liner = one_liner[:39].rstrip() + "…"

    selling: list[str] = []
    if p.get("job"):
        selling.append(f"{josa(p['job'], '으로/로')} 성실히 일하고 계십니다")
    if hobbies:
        selling.append(f"{josa(_and(hobbies), '을/를')} 꾸준히 즐기는 취향이 분명한 분입니다")
    if p.get("values"):
        selling.append(f"{josa(_and(p['values']), '을/를')} 중요하게 여기십니다")
    for extra in ("약속 시간은 잘 지키십니다 (비서가 알람을 세 개 맞춥니다)", "첫인상보다 두 번째 인상이 좋다는 평이 많습니다", "리액션이 좋아 대화가 편안합니다"):
        if len(selling) >= 3:
            break
        selling.append(extra)

    cautions = [
        (f"{hobbies[0]} 이야기가 시작되면 30분은 각오하셔야 합니다" if hobbies else "낯가림이 풀리기까지 10분 정도 소요됩니다"),
        "답장은 빠르시나, 이모티콘 선택에 3분씩 고민하십니다",
    ]
    wish = _wish_np(p.get("christmas_wish") or "")
    pitch = (
        f"저희 주인님께서는 {josa(lead, '으로/로')}, 평소 {josa(_and(hobbies) or '소소한 일상', '을/를')} 즐기십니다. "
        + (f"이번 크리스마스에는 '{wish}'{josa(wish, '을/를')[len(wish):]} 함께할 분을 찾고 계십니다." if wish else "크리스마스를 함께 보낼 분을 찾고 계십니다.")
    )
    return {"one_liner": one_liner, "selling_points": selling[:3], "cautions": cautions, "pitch": pitch}


# ── 데모 주민 채팅 ──────────────────────────────────────────────────────────

_CHAT_REPLIES = [
    "안녕하세요! 루돌프들이 먼저 만났다니 좀 웃기죠 ㅎㅎ 반가워요.",
    "오 그거 좋네요. 비서가 제 얘기 이상하게 한 건 없었죠…?",
    "저도 그렇게 생각했어요! 크리스마스에 시간 괜찮으시면 한번 뵈어요.",
    "ㅋㅋㅋ 맞아요. 그럼 장소는 제가 몇 군데 찾아볼게요.",
    "좋아요, 그날 봬요! 저희 비서들한테 보너스라도 줘야겠네요.",
]


def chat_reply(persona: Owner, history_len: int) -> str:
    return _CHAT_REPLIES[(history_len // 2) % len(_CHAT_REPLIES)]
