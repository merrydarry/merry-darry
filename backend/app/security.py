"""무상태 HMAC 서명 토큰 — 구글 로그인 뒤에 발급하는 세션"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any, Optional

from .config import settings

SESSION_TTL = 60 * 60 * 24 * 30  # 30일

# - 구글 로그인으로 발급한 세션만 인정
# - 이메일 가입 시절의 "session" 토큰은 용도가 달라 모두 무효 (다시 로그인 필요)
SESSION = "gsession"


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
    """서명·만료·용도 확인 후 payload 반환 (실패 시 None)"""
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
    return make_token(SESSION, user_id, SESSION_TTL)


def read_session(token: str) -> Optional[dict[str, Any]]:
    return read_token(token, SESSION)
