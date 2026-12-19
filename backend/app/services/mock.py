"""대본(mock) 엔진: Claude 자격 증명이 없거나 호출이 실패했을 때 쓰는 프로필 기반 템플릿.

두 주인의 실제 프로필 필드(취미·직업·일정·예산·크리스마스 소원)만 끼워 넣는다.
주인이 입력하지 않은 항목은 그럴듯한 말로 메우지 않고 "아직 받아 두지 못했다"고 말한다.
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
    if not ra and not rb:
        return "미정 (두 분이 정해 주세요)"
    if not ra or not rb or ra == rb:
        return f"{ra or rb} 근처"
    if ra in rb or rb in ra:  # '서울' vs '서울 성수' → 더 구체적인 쪽
        return f"{max(ra, rb, key=len)} 근처"
    ha, hb = ra.split()[0], rb.split()[0]
    if ha == hb and len(ra.split()) > 1 and len(rb.split()) > 1:  # '서울 성수' vs '서울 마포'
        return f"{ha} {ra.split(None, 1)[1]}·{rb.split(None, 1)[1]} 중간 지점"
    return f"{josa(ra, '과/와')} {rb} 중간 지점"


def _caution(owner: Owner) -> str:
    """주인이 직접 알려 준 주의사항·조건만 전한다. 없으면 없다고 말한다 (약점을 만들어 내지 않는다)."""
    if owner.cautions:
        text = owner.cautions[0].rstrip(". ")
        return text + "."
    dealbreakers = (owner.profile.get("dealbreakers") or "").strip().rstrip(". ")
    if dealbreakers:
        return f"꼭 피하고 싶은 점으로 '{dealbreakers}'{'이라고' if (_has_batchim(dealbreakers) or 0) else '라고'} 적어 주셨습니다."
    return "주인님께서 따로 일러 두신 주의사항은 없습니다. 확인되는 대로 보고드리겠습니다."


# ── 미팅 대사 ───────────────────────────────────────────────────────────────

STAGES = ["인사·주인 소개", "취향/가치관 탐색", "조건 확인·조율", "일정/예산 조율", "마무리 인사"]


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
    job = p.get("job") or ""
    wish = _wish_np(p.get("christmas_wish") or "")
    values = _and(p.get("values") or [], 2)
    avail = ", ".join((p.get("availability") or [])[:3])
    budget = p.get("budget") or ""

    if stage == 0:
        if job and me.hobbies:
            about = f"저희 주인님의 직업은 {job}이고, 평소 {josa(_and(me.hobbies), '을/를')} 즐기십니다."
        elif job:
            about = f"저희 주인님의 직업은 {job}입니다."
        elif me.hobbies:
            about = f"저희 주인님께서는 평소 {josa(_and(me.hobbies), '을/를')} 즐기십니다."
        else:
            about = "주인님께서 아직 자세한 소개를 맡기지 않으셔서, 받은 범위 안에서만 말씀드리겠습니다."
        if nth % 2 == 0:
            wish_part = (
                f"이번 크리스마스에는 '{wish}'{josa(wish, '을/를')[len(wish):]} 함께할 분을 찾고 계셔서 이렇게 찾아뵈었습니다."
                if wish
                else "이번 크리스마스를 함께 보낼 분을 찾고 계셔서 이렇게 찾아뵈었습니다."
            )
            return f"안녕하십니까, {me.rudolph_name}입니다. {about} {wish_part}"
        shared_part = (
            f" 마침 {josa(shared[0], '은/는')} 저희 주인님께서도 아끼시는 분야라 반갑습니다." if shared else ""
        )
        return (
            f"반갑습니다, {me.rudolph_name}입니다. {about}{shared_part} "
            "실례지만 그쪽 주인님께서는 첫 만남에서 대화를 주도하시는 편인지요?"
        )

    if stage == 1:
        if nth % 2 == 0:
            talk = p.get("talk_style") or ""
            talk_part = (
                f"대화 스타일은 본인께서 '{talk}'{'이라고' if (_has_batchim(talk) or 0) else '라고'} 직접 적어 주셨습니다."
                if talk
                else "대화 스타일은 아직 받아 두지 못했습니다."
            )
            values_part = (
                f" 사람을 보실 때는 {josa(values, '을/를')} 가장 중요하게 여기십니다." if values else ""
            )
            return f"{talk_part}{values_part} 그쪽 주인님께서는 어떤 점을 중요하게 보시는지요?"
        ideal = p.get("ideal_type") or ""
        values_part = (
            f"저희 주인님께서는 {josa(values, '을/를')} 중요하게 보십니다."
            if values
            else "저희 주인님께서 무엇을 중요하게 보시는지는 아직 받아 두지 못해, 확인 후 보고드리겠습니다."
        )
        ideal_part = (
            f" 이상형 란에는 '{ideal}'{'이라고' if (_has_batchim(ideal) or 0) else '라고'} 적어 주셨는데, 말씀을 들어 보니 크게 벗어나지 않는 듯합니다."
            if ideal
            else (" 말씀을 들어 보니 결이 크게 다르지 않은 듯합니다." if values else "")
        )
        return values_part + ideal_part

    if stage == 2:
        if nth % 2 == 0:
            return (
                f"공정한 미팅을 위해 미리 보고드립니다. {_caution(me)} "
                "그쪽에서도 미리 알아 둘 점이 있다면 말씀해 주십시오."
            )
        return f"말씀 감사합니다. 저희 쪽도 숨기지 않겠습니다. {_caution(me)}"

    if stage == 3:
        if nth % 2 == 0:
            lead = "잘 알겠습니다. " if stage_index(turn - 1, max_turns) == 2 else ""
            avail_part = f"저희 주인님께서는 {avail} 일정이 가능하시고" if avail else "저희 주인님의 가능한 일정은 아직 받아 두지 못했고"
            budget_part = f", 예산은 1인당 {budget} 선을 생각하고 계십니다." if budget else ", 예산도 아직 받아 두지 못했습니다."
            return f"{lead}일정을 말씀드리면 {avail_part}{budget_part} 그쪽 사정은 어떠신지요?"
        if overlap:
            sched = f"다행히 {josa(overlap[0], '이/가')} 겹칩니다."
        elif avail:
            sched = f"일정은 조율이 조금 필요하겠습니다만, 저희는 {avail} 가능합니다."
        else:
            sched = "일정은 주인님께 확인한 뒤 맞춰 보겠습니다."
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
    if len(good) < 2 and other.hobbies:
        good.append(f"{other.nickname}님은 {josa(_and(other.hobbies), '을/를')} 즐기신다고 합니다")

    concerns: list[str] = []
    if mine and theirs and not overlap:
        concerns.append("가능한 일정이 겹치지 않아 한쪽의 양보가 필요합니다")
    if not _budget_close(p.get("budget") or "", q.get("budget") or ""):
        concerns.append(f"예산 눈높이가 다릅니다 ({p.get('budget') or '미입력'} vs {q.get('budget') or '미입력'})")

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
    """두 주인이 입력한 일정·예산·지역만으로 약속 초안을 잡는다. 입력이 없는 칸은 '미정'으로 두고 그 사실을 적는다."""
    pa, pb = a.profile, b.profile
    mine, theirs = pa.get("availability") or [], pb.get("availability") or []
    overlap = _slots_overlap(mine, theirs)
    slots = overlap or mine or theirs
    if slots:
        slot = slots[0]
        m = re.search(r"(\d{1,2})\s*/\s*(\d{1,2})", slot)
        if m:
            key = f"{int(m.group(1))}/{int(m.group(2))}"
            weekday = _WEEKDAYS_2026.get(key)
            date = f"{int(m.group(1))}월 {int(m.group(2))}일" + (f" ({weekday})" if weekday else "")
        else:
            date = slot
        time = next((t for word, t in _TIMES if word in slot), "")
        if overlap:
            when_note = f"두 분 일정이 겹치는 {slot} 기준으로 잡았습니다. "
        elif mine and theirs:
            when_note = f"일정이 정확히 겹치지 않아 {josa(slot, '을/를')} 우선 제안드립니다. "
        else:
            when_note = f"한 분만 일정을 적어 주셔서 {josa(slot, '을/를')} 기준으로 잡았습니다. 다른 한 분의 확인이 필요합니다. "
    else:
        date, time = "미정 (두 분이 정해 주세요)", ""
        when_note = "두 분 모두 가능한 일정을 적지 않으셔서 날짜는 비워 두었습니다. "

    place = _meeting_place(pa.get("region") or "", pb.get("region") or "")
    shared = _shared(a.hobbies, b.hobbies)
    activity = (
        _wish_np(pa.get("christmas_wish") or "")
        or _wish_np(pb.get("christmas_wish") or "")
        or (f"{shared[0]} 함께하기" if shared else "식사하며 이야기 나누기 (비서의 제안)")
    )
    ra, rb = _budget_rank(pa.get("budget") or ""), _budget_rank(pb.get("budget") or "")
    one_budget = pa.get("budget") or pb.get("budget")
    if ra is not None and rb is not None:
        budget = f"1인당 {min(ra, rb)}만원 이내"
    elif one_budget:
        budget = f"1인당 {one_budget}"
        if not (pa.get("budget") and pb.get("budget")):
            when_note += "예산은 한 분이 적어 주신 값입니다. "
    else:
        budget = "미정 (두 분이 정해 주세요)"
        when_note += "예산은 두 분 모두 적지 않으셨습니다. "
    note = when_note + "장소 예약은 주인님들께서 직접 진행해 주시기 바랍니다. 비서는 예약 전화가 서툽니다."
    return {"date": date, "time": time, "place": place, "activity": activity, "budget": budget, "note": note}


# ── 브리핑 ──────────────────────────────────────────────────────────────────


def briefing(owner: Owner) -> dict[str, Any]:
    """프로필에 입력된 값만 문장으로 옮긴 브리핑. 입력이 적으면 항목도 적다 (빈 목록일 수 있다).

    성격·습관 같은 것을 덧붙이지 않는다. Claude 브리핑에서 근거가 확인되지 않은 칸을 메우는 데도 쓰인다.
    """
    p = owner.profile
    hobbies = owner.hobbies
    bits = [b for b in (p.get("region"), p.get("job")) if b]
    lead = "의 ".join(bits) if len(bits) == 2 else (bits[0] if bits else "")
    if lead and hobbies:
        one_liner = f"{lead}, {josa(hobbies[0], '을/를')} 즐기는 분"
    elif lead:
        one_liner = lead
    elif hobbies:
        one_liner = f"{josa(_and(hobbies), '을/를')} 즐기는 분"
    else:
        one_liner = "아직 받은 정보가 적은 주인님"
    if len(one_liner) > 40:
        one_liner = one_liner[:39].rstrip() + "…"

    selling: list[str] = []
    if p.get("job"):
        selling.append(f"직업은 {p['job']}입니다")
    if hobbies:
        selling.append(f"취미는 {', '.join(hobbies[:3])}입니다")
    if p.get("values"):
        selling.append(f"{josa(_and(p['values']), '을/를')} 중요하게 여기십니다")

    cautions: list[str] = []
    dealbreakers = (p.get("dealbreakers") or "").strip().rstrip(". ")
    if dealbreakers:
        cautions.append(f"꼭 피하고 싶은 점으로 '{dealbreakers}'{'이라고' if (_has_batchim(dealbreakers) or 0) else '라고'} 적어 주셨습니다")

    wish = _wish_np(p.get("christmas_wish") or "")
    ends_open = _has_batchim(lead) == 0  # 받침 없이 끝나는가 (한글이 아니면 받침 있는 쪽으로 읽는다)
    if lead and hobbies:
        first = f"저희 주인님께서는 {lead}{'시고' if ends_open else '이시고'}, 평소 {josa(_and(hobbies), '을/를')} 즐기십니다. "
    elif lead:
        first = f"저희 주인님께서는 {lead}{'십니다' if ends_open else '이십니다'}. "
    elif hobbies:
        first = f"저희 주인님께서는 평소 {josa(_and(hobbies), '을/를')} 즐기십니다. "
    else:
        first = ""
    pitch = first + (
        f"이번 크리스마스에는 '{wish}'{josa(wish, '을/를')[len(wish):]} 함께할 분을 찾고 계십니다."
        if wish
        else "이번 크리스마스를 함께 보낼 분을 찾고 계십니다."
    )
    return {"one_liner": one_liner, "selling_points": selling[:3], "cautions": cautions[:2], "pitch": pitch}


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
