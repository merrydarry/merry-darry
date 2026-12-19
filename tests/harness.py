"""점검 스크립트 공통 준비

- 메일 발송 끔, LLM은 대본(mock) 엔진으로 고정 → 외부 호출·비용 없음
- 로컬·CI의 DB에서만 실행 (원격 DB 주소면 중단)
- 점검용 계정은 `rudolph.<이름>.*@example.com`으로 만들고 끝나면 삭제
"""
from __future__ import annotations

import logging
import sys
import warnings
from pathlib import Path
from urllib.parse import urlsplit

# `python tests/check_*.py`로 실행해도 backend 패키지를 찾도록 저장소 루트 추가
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

warnings.filterwarnings("ignore")
logging.basicConfig(level=logging.ERROR)

from backend.app.config import settings  # noqa: E402

# 앱을 불러오기 전에 설정 고정
settings.gmail_app_password = ""
settings.llm_mode_raw = "mock"
assert not settings.smtp_configured and settings.llm_mode == "mock"

DB_HOST = urlsplit(settings.database_url).hostname or ""
if DB_HOST not in ("localhost", "127.0.0.1", "::1"):
    sys.exit(f"점검 스크립트는 로컬·CI DB에서만 실행 가능 (현재 DB 호스트: {DB_HOST or '알 수 없음'})")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from backend.app.db import SessionLocal  # noqa: E402
from backend.app.main import app  # noqa: E402

__all__ = ["Checker", "SessionLocal", "TestClient", "app"]


class Checker:
    """점검 항목 기록 (하나라도 실패하면 종료 코드 1)"""

    def __init__(self, name: str) -> None:
        self.name = name
        self.count = 0
        self.fails: list[str] = []

    def email(self, key: str) -> str:
        return f"rudolph.{self.name}.{key}@example.com"

    def section(self, title: str) -> None:
        print(f"── {title} ──")

    def check(self, label: str, ok: bool, detail: object = "") -> None:
        self.count += 1
        print(("  ✓ " if ok else "  ✗ ") + label + (f"  → {detail}" if detail and not ok else ""))
        if not ok:
            self.fails.append(label)

    def signup(self, client: TestClient, key: str, nickname: str) -> dict[str, str]:
        """점검용 계정 가입 → 인증 헤더"""
        r = client.post("/api/auth/signup", json={"email": self.email(key), "nickname": nickname})
        assert r.status_code == 200, r.text
        return {"Authorization": f"Bearer {r.json()['token']}"}

    def cleanup(self) -> None:
        """점검용 계정 삭제 (매칭·미팅·알림은 FK로 함께 삭제)"""
        with SessionLocal() as db:
            db.execute(text("DELETE FROM users WHERE email LIKE :p"), {"p": self.email("%")})
            db.commit()

    def finish(self) -> None:
        self.cleanup()
        passed = self.count - len(self.fails)
        print(f"\n결과: {passed}/{self.count} 통과" + (f" · 실패: {self.fails}" if self.fails else ""))
        sys.exit(1 if self.fails else 0)
