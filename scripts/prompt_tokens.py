"""프롬프트 조각의 토큰 수 측정: 캐시 경계까지의 접두부가 모델의 최소 캐시 길이를 넘는지 확인

- 토큰 계산 API(count_tokens)만 호출 (무료, 응답 생성 없음)
- 인증: `ant auth login` 또는 ANTHROPIC_API_KEY (서버와 같은 방식)
- 최소 길이보다 짧은 접두부는 오류 없이 캐시가 생략되므로, 프롬프트를 고친 뒤 한 번씩 실행
- 실행: python scripts/prompt_tokens.py
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import anthropic  # noqa: E402

from backend.app.config import settings  # noqa: E402
from backend.app.services import agent, assistant, events, llm  # noqa: E402
from backend.app.services.cards import Owner  # noqa: E402

# 모델별 최소 캐시 길이 (공식 문서의 Cache limitations 표, 목록에 없는 모델은 가장 큰 값으로 가정)
MINIMUM = {
    "claude-opus-5-5": 512, "claude-opus-5": 512, "claude-sonnet-5-5": 512, "claude-haiku-5-5": 512,
    "claude-fable-5-2": 512, "claude-fable-5-1": 512, "claude-fable-5": 512,
    "claude-opus-4-8": 1024, "claude-sonnet-5": 1024, "claude-sonnet-4-6": 1024,
}
FALLBACK_MINIMUM = 4096

# 실제 사용자 정보 대신 쓰는 견본 주인 (필드를 고르게 채운 평균적인 프로필)
SAMPLE = Owner(
    user_id="sample", nickname="견본", gender="male", rudolph_name="견본 비서", tone="formal",
    profile={
        "job": "백엔드 개발자", "age": 29, "region": "서울 성수", "mbti": "ENTP",
        "intro": "평일엔 카페에서 코딩하고 주말엔 공연을 보러 다닙니다.",
        "hobbies": ["러닝", "재즈", "영화"], "values": ["솔직함", "유머"],
        "ideal_type": "웃음 코드가 맞는 사람", "dealbreakers": "연락 없이 늦는 것",
        "christmas_wish": "조용한 재즈바에서 대화하기", "availability": ["12/24 저녁", "12/25 낮"],
        "talk_style": "주도하는 편",
    },
)
SAMPLE_CTX = assistant.Ctx(
    user_id="sample", nickname="견본", gender="male", seeking="female", contact="", onboarded=True, has_photo=True,
    profile=SAMPLE.profile, rudolph_name="견본 비서", tone="formal",
    style={"fur": "caramel", "nose": "red", "hat": "none", "scarf": "tie", "acc": "none"},
    stats={"explored": 0, "meetings": 0, "matched": 0, "passed": 0, "pending": 0, "connected": 0, "suggestions": 0},
    cards=[{"id": "c", "title": "기본 소개서", "intro": SAMPLE.profile["intro"], "hobbies": ["러닝"], "values": [], "is_default": True}],
)

TOOL = [{**assistant.PROPOSE_TOOL, "strict": True}]
assistant_stable, _ = assistant.system_prompt(SAMPLE_CTX)

# (route, 설명, system 조각 목록, tools) — 조각 목록의 끝이 캐시 경계
PREFIXES = [
    ("meeting_turn", "공통 규칙 (모든 비서 공유)", [agent.SECRETARY_RULES], None),
    ("meeting_turn", "공통 규칙 + 주인별 정보", agent.secretary_system(SAMPLE), None),
    ("assistant", "도구 + 공통 규칙 (모든 주인 공유)", [assistant.ASSISTANT_RULES], TOOL),
    ("assistant", "도구 + 공통 규칙 + 주인 설정", assistant_stable, TOOL),
    ("briefing", "공통 규칙 (모든 주인 공유)", [agent.BRIEFING_RULES], None),
    ("plan", "고정 system", [agent.PLAN_SYSTEM], None),
    ("demo_chat", "공통 규칙 + 연기할 인물", [agent.DEMO_CHAT_RULES, "## 연기할 인물\n" + agent._profile_block(SAMPLE)], None),
    ("event_reason", "공통 규칙 + 주인별 정보", events._reason_system(SAMPLE), None),
]


def main() -> int:
    model = settings.claude_model
    minimum = MINIMUM.get(model, FALLBACK_MINIMUM)
    client = anthropic.Anthropic(timeout=30.0, max_retries=1)
    print(f"모델 {model} · 최소 캐시 길이 {minimum}토큰\n")
    short = 0
    for route, label, parts, tools in PREFIXES:
        kwargs = {"tools": tools} if tools else {}
        try:
            count = client.messages.count_tokens(
                model=model, system=llm.system_blocks(parts), messages=[{"role": "user", "content": "."}], **kwargs
            ).input_tokens
        except (anthropic.AnthropicError, TypeError) as exc:
            print(f"토큰 계산 실패: {exc}")
            return 1
        ok = count >= minimum
        short += not ok
        print(f"  {'✓' if ok else '–'} {route:13s} {label:28s} 약 {count:5d}토큰" + ("" if ok else "  (최소 길이 미만: 캐시 생략)"))
    print(f"\n최소 길이 미만 {short}건" + (" — 해당 route는 캐시 없이 동작 (조각이 길어지면 자동으로 캐시 대상)" if short else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
