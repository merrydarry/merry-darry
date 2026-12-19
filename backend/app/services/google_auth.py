"""구글 로그인 — 브라우저가 받아 온 ID 토큰을 서버에서 검증

- 서명 · 대상(aud = 우리 클라이언트 ID) · 만료(exp) · 발급자(iss): google-auth가 확인
- 계정 식별: `sub`만 사용 (이메일은 구글 쪽에서 바뀔 수 있음)
- 이메일 소유 보증: gmail.com 주소이거나 Workspace 계정(hd)인 경우만 (구글 안내 기준)
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping

from google.auth import exceptions as google_exceptions
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

from ..config import settings

# 서버와 구글 사이의 시계 오차 허용 (초)
CLOCK_SKEW = 10

_request = google_requests.Request()


class GoogleAuthError(Exception):
    """화면에 그대로 보여 줄 수 있는 실패 사유"""

    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.message = message


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str
    email: str
    name: str
    # 구글이 이 주소의 현재 소유를 보증하는지 여부
    authoritative: bool


def _claims(credential: str) -> Mapping[str, Any]:
    """ID 토큰 검증 후 클레임 반환 (실패 시 ValueError · GoogleAuthError)"""
    return id_token.verify_oauth2_token(
        credential, _request, settings.google_client_id, clock_skew_in_seconds=CLOCK_SKEW
    )


def verify(credential: str) -> GoogleIdentity:
    if not settings.google_client_id:
        raise GoogleAuthError(503, "구글 로그인이 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.")
    try:
        claims = _claims(credential)
    except google_exceptions.TransportError:
        # 구글 공개 키를 받아 오지 못한 경우
        raise GoogleAuthError(502, "구글 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.")
    except (ValueError, google_exceptions.GoogleAuthError):
        raise GoogleAuthError(401, "구글 로그인 정보를 확인하지 못했습니다. 다시 시도해 주세요.")

    sub = str(claims.get("sub") or "").strip()
    email = str(claims.get("email") or "").strip().lower()
    verified = claims.get("email_verified") in (True, "true")
    if not sub:
        raise GoogleAuthError(401, "구글 로그인 정보를 확인하지 못했습니다. 다시 시도해 주세요.")
    if not email or not verified:
        raise GoogleAuthError(403, "이메일 인증을 마친 구글 계정으로 로그인해 주세요.")

    name = str(claims.get("given_name") or claims.get("name") or "").strip()
    return GoogleIdentity(
        sub=sub,
        email=email,
        name=name or email.split("@", 1)[0],
        authoritative=email.endswith("@gmail.com") or bool(claims.get("hd")),
    )
