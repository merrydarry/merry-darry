"""Claude Messages API 래퍼

- zero-arg `anthropic.Anthropic()` (ANTHROPIC_API_KEY · ANTHROPIC_AUTH_TOKEN · `ant auth login` 프로필 순으로 인증)
- thinking/temperature/prefill은 보내지 않음, 깊이는 `output_config.effort`로만 조절
- 지원 모델이면 서버 사이드 refusal fallback(`fallbacks="default"`) 사용
- 실패는 전부 `LLMError`로 변환
- 호출부(agent.py · assistant.py · events.py)가 대본(mock) 엔진으로 폴백

프롬프트 캐싱 (KV 캐시 재사용)
- 캐시는 접두부 일치: tools → system → messages 순으로 렌더링, 앞쪽 한 글자만 달라도 그 뒤는 전부 재계산
- system은 안정적인 순서의 조각 목록으로 수신: 모든 요청 공통 규칙 → 주인별 정보, 조각마다 캐시 경계 지정
- 요청마다 달라지는 값(업무 현황, 진행 메모, 검색된 기억)은 경계 뒤(`system_tail` 또는 마지막 user 블록)에 배치
- 경계는 요청당 최대 4개, 모델별 최소 길이(Opus 5.5 기준 512토큰)보다 짧은 접두부는 오류 없이 캐시 생략
- effort와 출력 형식은 route마다 고정 (요청마다 바꾸면 그 route의 캐시 무효)
- 적중 여부는 응답 usage로만 확인 가능 → 호출마다 route별 사용량 로그 기록
"""
from __future__ import annotations

import json
import logging
import threading
from typing import Any, Optional, Sequence, Union

import anthropic

from ..config import settings

log = logging.getLogger("merrydarry.llm")

FALLBACK_BETA = "server-side-fallback-2026-07-01"
FALLBACK_MODELS = {
    "claude-opus-5-5",
    "claude-opus-5",
    "claude-fable-5-2",
    "claude-fable-5-1",
    "claude-sonnet-5-5",
}


# 5분 TTL: 미팅·대화의 호출 간격이 5분보다 훨씬 짧고, 읽을 때마다 수명 연장
CACHE_CONTROL = {"type": "ephemeral"}
MAX_BREAKPOINTS = 4

System = Union[str, Sequence[str]]


def cached(text: str) -> dict[str, Any]:
    """캐시 경계를 둔 text 블록 (여기까지의 접두부를 다음 요청이 재사용)"""
    return {"type": "text", "text": text, "cache_control": dict(CACHE_CONTROL)}


def plain(text: str) -> dict[str, Any]:
    """경계 없는 text 블록"""
    return {"type": "text", "text": text}


def system_blocks(stable: System, tail: str = "") -> list[dict[str, Any]]:
    """system 조각을 받은 순서 그대로 블록으로 변환

    - stable: 공통 규칙 → 주인별 정보 순, 조각마다 캐시 경계
    - tail: 요청마다 달라질 수 있는 꼬리, 경계 없음
    """
    parts = [stable] if isinstance(stable, str) else list(stable)
    blocks = [cached(part) for part in parts if part and part.strip()]
    if tail and tail.strip():
        blocks.append(plain(tail))
    return blocks


def count_breakpoints(system: list[dict[str, Any]], messages: list[dict[str, Any]], tools: Sequence[dict[str, Any]] = ()) -> int:
    """요청 한 번에 지정된 캐시 경계 수 (4개를 넘으면 API가 400 반환)"""
    blocks: list[Any] = list(tools) + list(system)
    for message in messages:
        content = message.get("content")
        if isinstance(content, list):
            blocks += content
    return sum(1 for block in blocks if isinstance(block, dict) and block.get("cache_control"))


def stable_window(items: list[Any], keep: int, step: int) -> list[Any]:
    """최근 keep개 이상을 남기되, 잘라 내는 시작점은 step개 단위로만 이동

    - 요청마다 한 칸씩 밀면 대화의 맨 앞이 매번 바뀌어 그 뒤 캐시가 전부 무효
    - step개가 쌓일 때만 앞을 잘라, 그 사이 요청들은 같은 접두부 유지
    """
    start = max(0, (len(items) - keep) // max(step, 1) * max(step, 1))
    return items[start:]


class LLMError(Exception):
    def __init__(self, kind: str, message: str):
        super().__init__(f"{kind}: {message}")
        self.kind = kind


_client: Optional[anthropic.Anthropic] = None
_client_lock = threading.Lock()
_fallbacks_enabled = settings.claude_fallbacks


def enabled() -> bool:
    return settings.llm_mode == "claude"


def _get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                # 서버리스 요청 수명 안에 끝나도록 SDK 기본(10분)보다 짧게 설정
                _client = anthropic.Anthropic(timeout=90.0, max_retries=1)
    return _client


def _create(**kwargs: Any) -> Any:
    """Messages 요청 한 번 (지원 모델이면 refusal fallback을 붙인 beta 엔드포인트 사용)"""
    global _fallbacks_enabled
    client = _get_client()
    if _fallbacks_enabled and settings.claude_model in FALLBACK_MODELS:
        try:
            return client.beta.messages.create(betas=[FALLBACK_BETA], fallbacks="default", **kwargs)
        except anthropic.BadRequestError as exc:
            # beta 파라미터가 이 계정/플랫폼에서 거부되면 일반 엔드포인트로 한 번 재시도, 이후로는 비활성화
            log.warning("fallbacks beta rejected (%s); retrying without it and disabling for this process", exc)
            _fallbacks_enabled = False
    return client.messages.create(**kwargs)


def _log_usage(route: str, response: Any) -> None:
    """route별 입력 토큰 내역 (cache_read가 0으로 이어지면 접두부가 어디선가 바뀌고 있다는 신호)"""
    usage = getattr(response, "usage", None)
    if usage is None:
        return

    def n(name: str) -> int:
        value = getattr(usage, name, 0)
        return value if isinstance(value, int) else 0

    log.info(
        "usage route=%s model=%s input=%d cache_read=%d cache_write=%d output=%d",
        route,
        getattr(response, "model", settings.claude_model),
        n("input_tokens"),
        n("cache_read_input_tokens"),
        n("cache_creation_input_tokens"),
        n("output_tokens"),
    )


def _request(route: str, **kwargs: Any) -> Any:
    try:
        response = _create(**kwargs)
        _log_usage(route, response)
        return response
    except anthropic.AuthenticationError as exc:
        raise LLMError("auth", "Claude API 인증에 실패했습니다") from exc
    except anthropic.PermissionDeniedError as exc:
        raise LLMError("permission", str(exc)) from exc
    except anthropic.NotFoundError as exc:
        raise LLMError("not_found", f"모델 '{settings.claude_model}'을(를) 찾을 수 없습니다") from exc
    except anthropic.RateLimitError as exc:
        raise LLMError("rate_limit", "재시도 후에도 rate limit에 걸렸습니다") from exc
    except anthropic.BadRequestError as exc:
        raise LLMError("bad_request", str(exc)) from exc
    except anthropic.APIStatusError as exc:
        raise LLMError(f"status_{exc.status_code}", str(exc)) from exc
    except anthropic.APIConnectionError as exc:  # APITimeoutError 포함
        raise LLMError("connection", str(exc)) from exc
    except anthropic.AnthropicError as exc:
        raise LLMError("sdk", str(exc)) from exc
    except TypeError as exc:
        # 자격 증명이 전혀 없으면 SDK가 요청 시점에 TypeError 발생
        raise LLMError("credentials", str(exc)) from exc


def _text_blocks(response: Any) -> list[str]:
    return [block.text for block in response.content if getattr(block, "type", None) == "text" and block.text]


def complete_text(
    system: System,
    messages: list[dict[str, Any]],
    *,
    route: str,
    system_tail: str = "",
    effort: str = "low",
    max_tokens: int = 4000,
) -> str:
    response = _request(
        route,
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system_blocks(system, system_tail),
        messages=messages,
        output_config={"effort": effort},
    )
    if response.stop_reason == "refusal":
        raise LLMError("refusal", "모델이 응답을 거절했습니다")
    text = "".join(_text_blocks(response)).strip()
    if not text:
        raise LLMError(response.stop_reason or "empty", "텍스트 응답이 비어 있습니다")
    return text


def complete_json(
    system: System,
    messages: list[dict[str, Any]],
    schema: dict[str, Any],
    *,
    route: str,
    system_tail: str = "",
    effort: str = "medium",
    max_tokens: int = 8000,
) -> dict[str, Any]:
    response = _request(
        route,
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system_blocks(system, system_tail),
        messages=messages,
        output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    )
    if response.stop_reason == "refusal":
        raise LLMError("refusal", "모델이 응답을 거절했습니다")
    if response.stop_reason == "max_tokens":
        raise LLMError("max_tokens", "구조화 출력이 max_tokens에서 잘렸습니다")
    blocks = _text_blocks(response)
    if not blocks:
        raise LLMError("empty", "구조화 출력이 비어 있습니다")
    try:
        data = json.loads(blocks[0])
    except json.JSONDecodeError as exc:
        raise LLMError("invalid_json", str(exc)) from exc
    if not isinstance(data, dict):
        raise LLMError("invalid_json", "JSON 객체가 아닙니다")
    return data


def complete_with_tool(
    system: System,
    messages: list[dict[str, Any]],
    tool: dict[str, Any],
    *,
    route: str,
    system_tail: str = "",
    effort: str = "low",
    max_tokens: int = 4000,
) -> tuple[str, list[dict[str, Any]]]:
    """클라이언트 도구 하나를 쥐여 주고 한 번만 호출 → (텍스트, 도구 호출 입력 목록)

    - `tool_choice`는 auto만 사용 (도구를 부를지 말지는 모델이 결정)
    - `strict: true`라 도구 입력은 input_schema를 그대로 따름
    - tool_result를 돌려주는 두 번째 호출은 없음
    - 도구 호출은 '제안'일 뿐, 실행은 주인의 승인 뒤에 서버가 수행
    - 도구 정의는 system보다 앞에 렌더링되므로 요청마다 같은 내용·같은 순서 유지 (첫 system 경계가 함께 캐시)
    """
    response = _request(
        route,
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system_blocks(system, system_tail),
        messages=messages,
        tools=[{**tool, "strict": True}],
        tool_choice={"type": "auto"},
        output_config={"effort": effort},
    )
    if response.stop_reason == "refusal":
        raise LLMError("refusal", "모델이 응답을 거절했습니다")
    if response.stop_reason == "max_tokens":
        # 도구 입력(JSON)이 중간에 잘렸을 수 있어 통째로 폐기
        raise LLMError("max_tokens", "응답이 max_tokens에서 잘렸습니다")
    text = "\n".join(_text_blocks(response)).strip()
    calls = [
        dict(block.input)
        for block in response.content
        if getattr(block, "type", None) == "tool_use"
        and getattr(block, "name", None) == tool["name"]
        and isinstance(getattr(block, "input", None), dict)
    ]
    if not text and not calls:
        raise LLMError(response.stop_reason or "empty", "응답이 비어 있습니다")
    return text, calls
