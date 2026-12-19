"""환경 변수 기반 설정 — 프로젝트 루트의 `.env` 로드 (이미 설정된 환경 변수 우선)"""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

# 빈 문자열 자격 증명은 SDK의 다른 인증 경로(ant auth login 등)를 가리므로 제거
for _key in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"):
    if _key in os.environ and not os.environ[_key].strip():
        del os.environ[_key]


def _env(name: str, default: str = "") -> str:
    return (os.environ.get(name) or default).strip()


def _bool(name: str, default: bool) -> bool:
    raw = _env(name)
    if not raw:
        return default
    return raw.lower() in ("1", "true", "yes", "on")


def _int(name: str, default: int) -> int:
    try:
        return int(_env(name) or default)
    except ValueError:
        return default


def normalise_db_url(url: str) -> str:
    """Neon/Vercel이 주는 postgres:// · postgresql:// URL을 psycopg3 드라이버 URL로 변환"""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _app_url() -> str:
    """메일 링크에 쓰는 서비스 주소 (Vercel에서 APP_URL이 없거나 로컬 주소면 프로덕션 도메인 사용)"""
    url = _env("APP_URL").rstrip("/")
    prod = _env("VERCEL_PROJECT_PRODUCTION_URL")
    if prod and (not url or "localhost" in url or "127.0.0.1" in url):
        return f"https://{prod}"
    return url or "http://localhost:5173"


class Settings:
    database_url: str = normalise_db_url(
        _env("DATABASE_URL", "postgresql+psycopg://merrydarry:merrydarry@localhost:5432/merrydarry")
    )
    secret_key: str = _env("SECRET_KEY", "dev-only-secret-change-me")
    app_url: str = _app_url()
    on_vercel: bool = bool(_env("VERCEL"))

    # 구글 로그인 (OAuth 클라이언트 ID — 공개 값, 화면에도 그대로 전달)
    google_client_id: str = _env("GOOGLE_CLIENT_ID")

    # LLM
    claude_model: str = _env("CLAUDE_MODEL", "claude-opus-5-5")
    llm_mode_raw: str = _env("LLM_MODE", "auto").lower()
    claude_fallbacks: bool = _env("CLAUDE_FALLBACKS", "on").lower() not in ("off", "0", "false", "no")

    # Embeddings
    voyage_api_key: str = _env("VOYAGE_API_KEY")
    voyage_model: str = _env("VOYAGE_MODEL", "voyage-4")
    voyage_base_url_raw: str = _env("VOYAGE_BASE_URL")

    # Mail
    gmail_user: str = (lambda u: u if (not u or "@" in u) else f"{u}@gmail.com")(_env("GMAIL_USER"))  # 아이디만 적어도 주소로 완성
    gmail_app_password: str = _env("GMAIL_APP_PASSWORD").replace(" ", "")
    mail_from_name: str = _env("MAIL_FROM_NAME", "메리대리")

    seed_demo: bool = _bool("SEED_DEMO", True)
    meeting_turns: int = max(2, min(_int("MEETING_TURNS", 8), 20))

    @property
    def llm_mode(self) -> str:
        """'claude' | 'mock'."""
        if self.llm_mode_raw in ("claude", "mock"):
            return self.llm_mode_raw
        has_env_cred = bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))
        has_profile = (Path.home() / ".config" / "anthropic").exists()
        return "claude" if (has_env_cred or has_profile) else "mock"

    @property
    def voyage_base_url(self) -> str:
        if self.voyage_base_url_raw:
            return self.voyage_base_url_raw.rstrip("/")
        if self.voyage_api_key.startswith("pa-"):
            return "https://api.voyageai.com/v1"
        return "https://ai.mongodb.com/v1"

    @property
    def smtp_configured(self) -> bool:
        return bool(self.gmail_user and self.gmail_app_password)


settings = Settings()
