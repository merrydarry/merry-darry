"""프롬프트 캐시 점검: 요청의 앞부분(접두부)이 호출마다 글자까지 같은지 확인

- 캐시는 접두부 일치: tools → system → messages 순으로 '경계 블록까지'가 같아야 다음 요청이 재사용
- Claude를 실제로 부르지 않고, 보내려던 요청만 가로채 비교 (외부 호출·비용 없음)
- 실제 적중 여부(usage.cache_read_input_tokens)는 서버 로그의 `usage route=...` 줄로 확인
- 실행: python tests/check_prompt_cache.py
"""
from __future__ import annotations

import json
from types import SimpleNamespace
from typing import Any

from harness import Checker

from backend.app.config import settings
from backend.app.services import agent, assistant, events, llm
from backend.app.services.cards import Owner

t = Checker("cache")

LOOKBACK = 20  # 경계 하나가 이전 캐시를 찾으러 거슬러 올라가는 최대 블록 수
SENT: list[dict[str, Any]] = []  # 가로챈 요청


def _fill(schema: dict[str, Any]) -> Any:
    """스키마를 만족하는 최소한의 값 (구조화 출력 route의 가짜 응답용)"""
    kind = schema.get("type")
    if "enum" in schema:
        return schema["enum"][0]
    if kind == "object":
        return {key: _fill(sub) for key, sub in schema.get("properties", {}).items()}
    if kind == "array":
        return []
    if kind == "integer":
        return 70
    return "점검용 값"


def _fake_create(**kwargs: Any) -> Any:
    SENT.append(kwargs)
    fmt = (kwargs.get("output_config") or {}).get("format")
    text = json.dumps(_fill(fmt["schema"]), ensure_ascii=False) if fmt else f"점검용 대사 {len(SENT)}번입니다."
    usage = SimpleNamespace(input_tokens=10, cache_read_input_tokens=0, cache_creation_input_tokens=0, output_tokens=5)
    return SimpleNamespace(
        stop_reason="end_turn", content=[SimpleNamespace(type="text", text=text)], usage=usage, model=kwargs["model"]
    )


def flat(request: dict[str, Any]) -> list[tuple[str, bool]]:
    """렌더링 순서(tools → system → messages)대로 편 블록 목록: (경계 표시를 뺀 직렬화, 경계 여부)"""
    out: list[tuple[str, bool]] = []

    def add(kind: str, block: dict[str, Any]) -> None:
        body = {k: v for k, v in block.items() if k != "cache_control"}
        out.append((kind + json.dumps(body, ensure_ascii=False, sort_keys=True), bool(block.get("cache_control"))))

    for tool in request.get("tools") or []:
        add("tool:", tool)
    for block in request["system"]:
        add("system:", block)
    for message in request["messages"]:
        content = message["content"]
        blocks = content if isinstance(content, list) else [{"type": "text", "text": content}]
        for block in blocks:
            add(message["role"] + ":", block)
    return out


def marks(request: dict[str, Any]) -> list[int]:
    return [i for i, (_, marked) in enumerate(flat(request)) if marked]


def readable(earlier: dict[str, Any], later: dict[str, Any]) -> int:
    """later가 earlier의 캐시를 읽을 수 있으면 재사용되는 블록 수, 아니면 0

    - earlier가 경계를 둔 지점까지의 접두부가 later의 앞부분과 같아야 함
    - 그 지점이 later의 어느 경계에서든 LOOKBACK 안에 있어야 함
    """
    a, b = [body for body, _ in flat(earlier)], [body for body, _ in flat(later)]
    best = 0
    for i in marks(earlier):
        if a[: i + 1] == b[: i + 1] and any(0 <= j - i < LOOKBACK for j in marks(later)):
            best = max(best, i + 1)
    return best


def texts(request: dict[str, Any], part: str) -> list[str]:
    if part == "system":
        return [block["text"] for block in request["system"]]
    return [block["text"] for m in request["messages"] for block in m["content"] if isinstance(m["content"], list)]


def owner(key: str, **profile: Any) -> Owner:
    base = {"job": "개발자", "hobbies": ["러닝", "재즈"], "values": ["솔직함"], "availability": ["12/24 저녁"], "age": 29}
    base.update(profile)
    return Owner(user_id=f"u-{key}", nickname=f"주인{key}", gender="male", rudolph_name=f"{key} 비서", tone="witty", profile=base)


settings.llm_mode_raw = "claude"  # 프롬프트 조립 경로를 타도록 (실제 호출은 아래에서 가로챔)
assert llm.enabled()
llm._create = _fake_create

A, B = owner("가"), owner("나", job="디자이너", hobbies=["전시"], availability=[])

# ── 1) 미팅: 차례가 지나도 앞부분 유지 ──────────────────────────────────────
t.section("1) 미팅 발언 — 차례마다 앞부분을 그대로 재사용")
TURNS = 8
transcript: list[dict[str, str]] = []
by_speaker: dict[str, list[dict[str, Any]]] = {A.user_id: [], B.user_id: []}
for turn in range(TURNS):
    me, other = (A, B) if turn % 2 == 0 else (B, A)
    memory = [{"label": "프로필", "content": f"차례 {turn}에 검색된 기억"}]  # 차례마다 달라지는 검색 결과
    line, engine = agent.speak(me, other, transcript, turn, TURNS, memory)
    assert engine == "claude", engine
    by_speaker[me.user_id].append(SENT[-1])
    transcript.append({"speaker_id": me.user_id, "content": line})

for name, requests in (("먼저 말한 비서", by_speaker[A.user_id]), ("나중에 말한 비서", by_speaker[B.user_id])):
    t.check(f"{name}: system 조각이 모든 차례에서 동일", all(r["system"] == requests[0]["system"] for r in requests))
    reused = [readable(prev, cur) for prev, cur in zip(requests, requests[1:])]
    t.check(f"{name}: 매 차례 직전 요청의 캐시를 이어 읽음", all(reused), reused)
    t.check(f"{name}: 재사용 범위가 차례마다 늘어남", reused == sorted(reused) and len(set(reused)) == len(reused), reused)
    volatile_ok = True
    for r in requests:
        blocks = flat(r)
        # 공통 규칙에도 두 태그의 이름이 나오므로 messages의 블록만 확인
        noted = [
            i for i, (body, _) in enumerate(blocks)
            if not body.startswith(("tool:", "system:")) and ("<진행 메모>" in body or "<주인님 기억>" in body)
        ]
        volatile_ok &= noted == [len(blocks) - 1] and max(marks(r)) < noted[0]
    t.check(f"{name}: 진행 메모·검색된 기억은 마지막 경계 뒤 블록 하나에만", volatile_ok)
    t.check(f"{name}: 경계 수 {llm.MAX_BREAKPOINTS}개 이하", all(len(marks(r)) <= llm.MAX_BREAKPOINTS for r in requests))

first_a, first_b = by_speaker[A.user_id][0], by_speaker[B.user_id][0]
t.check("두 비서가 공통 규칙 조각을 공유", first_a["system"][0] == first_b["system"][0])
t.check("공통 규칙에 주인별 값 없음", not any(x in first_a["system"][0]["text"] for x in (A.nickname, A.rudolph_name, "개발자", str(TURNS) + "번")))
t.check("주인별 조각은 서로 다름", first_a["system"][1] != first_b["system"][1])
t.check("effort가 route 안에서 고정", len({json.dumps(r["output_config"], sort_keys=True) for rs in by_speaker.values() for r in rs}) == 1)

# ── 2) 결정적 직렬화 ────────────────────────────────────────────────────────
t.section("2) 같은 입력이면 글자까지 같은 요청")
shuffled = Owner(
    user_id=A.user_id, nickname=A.nickname, gender=A.gender, rudolph_name=A.rudolph_name, tone=A.tone,
    profile=dict(reversed(list(A.profile.items()))),  # 같은 내용, 키 순서만 반대
)
t.check("프로필 키 순서가 달라도 같은 system", agent.secretary_system(A) == agent.secretary_system(shuffled))
one = agent.build_turn_messages(A, transcript[:4], 4, TURNS, [{"label": "프로필", "content": "기억"}])
two = agent.build_turn_messages(A, transcript[:4], 4, TURNS, [{"label": "프로필", "content": "기억"}])
t.check("같은 입력으로 두 번 만든 messages가 동일", json.dumps(one, ensure_ascii=False) == json.dumps(two, ensure_ascii=False))
t.check("내 루돌프 공통 규칙은 import 때 한 번 조립한 값 그대로", assistant._assistant_rules() == assistant.ASSISTANT_RULES)

# ── 3) 보고서·약속·브리핑 ───────────────────────────────────────────────────
t.section("3) 보고서·약속 초안·브리핑")
agent.judge(A, B, transcript, 70.0)
report = SENT[-1]
t.check("보고서도 미팅과 같은 system 조각 사용", report["system"] == first_a["system"])
t.check("보고서 지시문에 주인별 값 없음", A.nickname not in agent.JUDGE_TASK and A.rudolph_name not in agent.JUDGE_TASK)
agent.make_plan(A, B, transcript)
plan = SENT[-1]
t.check("약속 초안 system은 고정 문자열 하나", texts(plan, "system") == [agent.PLAN_SYSTEM])
t.check("약속 초안 출력에 예산 칸 없음", "budget" not in plan["output_config"]["format"]["schema"]["properties"])
agent.write_briefing(A, [])
brief_a = SENT[-1]
agent.write_briefing(B, [])
brief_b = SENT[-1]
t.check("브리핑 공통 규칙을 주인끼리 공유", brief_a["system"][0] == brief_b["system"][0] and marks(brief_a) == [0])
t.check("브리핑의 주인별 설정은 경계 뒤 꼬리", A.rudolph_name in brief_a["system"][-1]["text"] and "cache_control" not in brief_a["system"][-1])

# ── 4) 내 루돌프와 대화 ─────────────────────────────────────────────────────
t.section("4) 내 루돌프와 대화 — 업무 현황이 바뀌어도 앞부분 유지")
STATS = {"explored": 3, "meetings": 1, "matched": 1, "passed": 0, "pending": 1, "connected": 0, "suggestions": 0}


def ctx(key: str, **stats: int) -> assistant.Ctx:
    return assistant.Ctx(
        user_id=f"u-{key}", nickname=f"주인{key}", gender="male", seeking="female", contact="카카오톡 check", onboarded=True,
        has_photo=True, profile={"job": "개발자", "hobbies": ["러닝"], "values": [], "availability": [], "age": 29},
        rudolph_name=f"{key} 비서", tone="formal",
        style={"fur": "caramel", "nose": "red", "hat": "none", "scarf": "tie", "acc": "none"},
        stats={**STATS, **stats},
        cards=[{"id": "c1", "title": "기본 소개서", "intro": "", "hobbies": ["러닝"], "values": [], "is_default": True}],
    )


history: list[dict[str, Any]] = []
chat: list[dict[str, Any]] = []
for i in range(3):
    question = f"질문 {i}"
    out = assistant.reply(ctx("가"), history, question)
    assert out["engine"] == "claude", out
    chat.append(SENT[-1])
    history += [{"role": "user", "content": question}, {"role": "assistant", "content": out["content"]}]
t.check("도구 정의가 매 요청 동일", all(r["tools"] == chat[0]["tools"] for r in chat))
t.check("대화가 이어지면 직전 요청의 캐시를 이어 읽음", all(readable(p, c) for p, c in zip(chat, chat[1:])))
assistant.reply(ctx("가", meetings=2, explored=9), history, "질문 3")
moved = SENT[-1]
t.check("업무 현황이 바뀌어도 공통 규칙·주인 설정 조각은 동일", moved["system"][:2] == chat[0]["system"][:2])
t.check("업무 현황은 경계 없는 꼬리", "<업무 현황>" in moved["system"][2]["text"] and "cache_control" not in moved["system"][2])
t.check("공통 규칙·주인 설정에는 업무 현황 숫자 없음", not any("<업무 현황>\n" in block["text"] for block in moved["system"][:2]))
t.check("바뀐 뒤에도 도구 + 공통 규칙 + 주인 설정까지 재사용", readable(chat[-1], moved) == len(moved["tools"]) + 2, readable(chat[-1], moved))
assistant.reply(ctx("나"), [], "질문")
other_owner = SENT[-1]
t.check("다른 주인과 도구 + 공통 규칙 공유", readable(chat[0], other_owner) == len(other_owner["tools"]) + 1, readable(chat[0], other_owner))
t.check("경계 수 4개 이하", all(len(marks(r)) <= llm.MAX_BREAKPOINTS for r in chat + [moved]))

# ── 5) 대화 창 자르기 ───────────────────────────────────────────────────────
t.section("5) 오래된 대화는 묶음 단위로만 잘라 냄")
items = list(range(100))
keep, step = assistant.HISTORY_TURNS, assistant.HISTORY_STEP
starts = [llm.stable_window(items[:n], keep, step)[0] for n in range(1, 60)]
sizes = [len(llm.stable_window(items[:n], keep, step)) for n in range(1, 60)]
t.check("짧은 대화는 그대로", llm.stable_window(items[:keep], keep, step) == items[:keep])
t.check(f"항상 최근 {keep}개 이상 유지", all(size >= min(n, keep) for n, size in zip(range(1, 60), sizes)))
t.check(f"시작점은 {step}개 단위로만 이동", set(starts) <= set(range(0, 60, step)) and len(set(starts)) > 2, sorted(set(starts)))
persona = owner("데모")
long_chat = [{"sender_id": "u-상대" if i % 2 == 0 else persona.user_id, "content": f"메시지 {i}"} for i in range(31)]
m31 = agent.demo_chat_messages(persona, long_chat)
m33 = agent.demo_chat_messages(persona, long_chat + [{"sender_id": persona.user_id, "content": "답"}, {"sender_id": "u-상대", "content": "또"}])
t.check("데모 주민 대화: 다음 차례에도 같은 메시지에서 시작", m31[0]["content"][0]["text"] == m33[0]["content"][0]["text"])
t.check("데모 주민 대화: 첫 메시지는 user, 경계는 마지막 user 블록", m31[0]["role"] == "user" and bool(m31[-1]["content"][0].get("cache_control")))

# ── 6) 모임 제안 ────────────────────────────────────────────────────────────
t.section("6) 모임 제안")
event = {"title": "재즈 감상 모임", "category": "음악", "tags": ["재즈"], "date": "2026-12-24", "time": "19:00", "place": "성수", "description": "LP 듣기"}
events.write_reason(A, event, ["재즈"])
reason_a = SENT[-1]
events.write_reason(B, event, [])
reason_b = SENT[-1]
t.check("모임 제안 공통 규칙을 주인끼리 공유", reason_a["system"][0] == reason_b["system"][0] and reason_a["system"][0]["text"] == events.SCOUT_RULES)
t.check("모임 내용은 system이 아니라 user 메시지에", "재즈 감상 모임" not in "".join(texts(reason_a, "system")))

# ── 7) 없앤 항목 ────────────────────────────────────────────────────────────
t.section("7) 어느 요청에도 예산 항목 없음")
everything = json.dumps([{k: v for k, v in r.items() if k in ("tools", "system", "messages", "output_config")} for r in SENT], ensure_ascii=False)
t.check("budget 키가 어디에도 없음", "budget" not in everything)
t.check("'1인당 예산' 항목이 어디에도 없음", "1인당 예산" not in everything and "데이트 예산" not in everything)

t.finish()
