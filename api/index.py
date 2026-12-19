"""Vercel Python 함수 진입점. `/api/*` 요청이 이 ASGI 앱으로 들어온다."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.app.main import app  # noqa: E402

__all__ = ["app"]
