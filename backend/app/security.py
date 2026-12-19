"""무상태 HMAC 서명 토큰 (세션 · 매직 링크 · 메일의 보고서 열람/결재 링크)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any, Optional

from .config import settings

SESSION_TTL = 60 * 60 * 24 * 30  # 30일
LINK_TTL = 60 * 60 * 24 * 14  # 14일
MAGIC_TTL = 60 * 30  # 30분


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def _sign(body: str) -> str:
    mac = hmac.new(settings.secret_key.encode(), body.encode(), hashlib.sha256).digest()
    return _b64(mac)


def make_token(purpose: str, user_id: str, ttl: int, **extra: Any) -> str:
    payload = {"p": purpose, "u": user_id, "e": int(time.time()) + ttl, **extra}
    body = _b64(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode())
    return f"{body}.{_sign(body)}"


def read_token(token: str, purpose: str) -> Optional[dict[str, Any]]:
    """서명·만료·용도를 확인하고 payload를 돌려준다. 실패하면 None."""
    try:
        body, sig = token.split(".", 1)
        if not hmac.compare_digest(sig, _sign(body)):
            return None
        payload = json.loads(_unb64(body))
    except Exception:
        return None
    if not isinstance(payload, dict) or payload.get("p") != purpose:
        return None
    if int(payload.get("e", 0)) < time.time():
        return None
    return payload


def session_token(user_id: str) -> str:
    return make_token("session", user_id, SESSION_TTL)


def magic_token(user_id: str) -> str:
    return make_token("magic", user_id, MAGIC_TTL)


def decision_token(user_id: str, match_id: str, decision: str) -> str:
    return make_token("decide", user_id, LINK_TTL, m=match_id, d=decision)


def open_token(user_id: str, match_id: str) -> str:
    """매칭 보고 메일의 '상대 사진 · 대화록 보러 가기' 링크. 열람(로그인)만 하고 결재는 하지 않는다."""
    return make_token("open", user_id, LINK_TTL, m=match_id)
