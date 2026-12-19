"""Claude Messages API 래퍼.

- zero-arg `anthropic.Anthropic()` (ANTHROPIC_API_KEY · ANTHROPIC_AUTH_TOKEN · `ant auth login` 프로필 순으로 인증).
- thinking/temperature/prefill은 보내지 않는다. 깊이는 `output_config.effort`로만 조절.
- 지원 모델이면 서버 사이드 refusal fallback(`fallbacks="default"`)을 켠다.
- 실패는 전부 `LLMError`로 바꿔 올린다. 호출부(agent.py · assistant.py · events.py)가 대본(mock) 엔진으로 폴백한다.
"""
from __future__ import annotations

import json
import logging
import threading
from typing import Any, Optional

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
                # 서버리스 요청 수명 안에 끝나도록 SDK 기본(10분)보다 짧게 잡는다.
                _client = anthropic.Anthropic(timeout=90.0, max_retries=1)
    return _client


def _create(**kwargs: Any) -> Any:
    """Messages 요청 한 번. 지원 모델이면 refusal fallback을 붙인 beta 엔드포인트를 쓴다."""
    global _fallbacks_enabled
    client = _get_client()
    if _fallbacks_enabled and settings.claude_model in FALLBACK_MODELS:
        try:
            return client.beta.messages.create(betas=[FALLBACK_BETA], fallbacks="default", **kwargs)
        except anthropic.BadRequestError as exc:
            # beta 파라미터가 이 계정/플랫폼에서 거부되면 일반 엔드포인트로 한 번 재시도하고, 이후로는 끈다.
            log.warning("fallbacks beta rejected (%s); retrying without it and disabling for this process", exc)
            _fallbacks_enabled = False
    return client.messages.create(**kwargs)


def _request(**kwargs: Any) -> Any:
    try:
        return _create(**kwargs)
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
        # 자격 증명이 전혀 없으면 SDK가 요청 시점에 TypeError를 던진다.
        raise LLMError("credentials", str(exc)) from exc


def _text_blocks(response: Any) -> list[str]:
    return [block.text for block in response.content if getattr(block, "type", None) == "text" and block.text]


def complete_text(system: str, messages: list[dict[str, Any]], *, effort: str = "low", max_tokens: int = 4000) -> str:
    response = _request(
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system,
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
    system: str,
    messages: list[dict[str, Any]],
    schema: dict[str, Any],
    *,
    effort: str = "medium",
    max_tokens: int = 8000,
) -> dict[str, Any]:
    response = _request(
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system,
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
    system: str,
    messages: list[dict[str, Any]],
    tool: dict[str, Any],
    *,
    effort: str = "low",
    max_tokens: int = 4000,
) -> tuple[str, list[dict[str, Any]]]:
    """클라이언트 도구 하나를 쥐여 주고 한 번만 호출한다 → (텍스트, 도구 호출 입력 목록).

    - `tool_choice`는 auto만 쓴다 (도구를 부를지 말지는 모델이 정한다).
    - `strict: true`라 도구 입력은 input_schema를 그대로 따른다.
    - tool_result를 돌려주는 두 번째 호출은 하지 않는다. 도구 호출은 '제안'일 뿐이고 실행은 주인의 승인 뒤에 서버가 한다.
    """
    response = _request(
        model=settings.claude_model,
        max_tokens=max_tokens,
        system=system,
        messages=messages,
        tools=[{**tool, "strict": True}],
        tool_choice={"type": "auto"},
        output_config={"effort": effort},
    )
    if response.stop_reason == "refusal":
        raise LLMError("refusal", "모델이 응답을 거절했습니다")
    if response.stop_reason == "max_tokens":
        # 도구 입력(JSON)이 중간에 잘렸을 수 있어 통째로 버린다.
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
