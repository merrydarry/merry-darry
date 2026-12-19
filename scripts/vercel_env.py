#!/usr/bin/env python3
"""`.env`의 값을 Vercel 프로젝트 환경 변수로 등록

- 값은 화면에 출력하지 않고, 표준 입력으로만 Vercel CLI에 전달
- DATABASE_URL(로컬 주소)과 APP_URL은 올리지 않음
  - DB: Vercel의 Neon 연동이 주입
  - APP_URL: 서버가 프로덕션 도메인으로 자동 설정
- 사전 조건: `npx vercel login`으로 로그인

사용: python3 scripts/vercel_env.py
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERCEL = ["npx", "--yes", "vercel@latest"]
PROJECT = "merrydarry"
SECRET = ["ANTHROPIC_API_KEY", "SECRET_KEY", "GMAIL_APP_PASSWORD", "VOYAGE_API_KEY"]
PLAIN = ["GOOGLE_CLIENT_ID", "GMAIL_USER", "MAIL_FROM_NAME", "CLAUDE_MODEL", "LLM_MODE", "CLAUDE_FALLBACKS",
         "VOYAGE_MODEL", "VOYAGE_BASE_URL", "SEED_DEMO", "MEETING_TURNS"]


def read_env() -> dict[str, str]:
    out: dict[str, str] = {}
    for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        out[key.strip()] = value
    return out


def run(args: list[str], stdin: str | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(VERCEL + args, cwd=ROOT, input=stdin, text=True, capture_output=True)


def main() -> int:
    who = run(["whoami"])
    if who.returncode != 0:
        print("Vercel에 로그인되어 있지 않습니다. 먼저 `npx vercel login`을 실행해 주세요.")
        return 1
    if not (ROOT / ".vercel" / "project.json").exists():
        print(f"프로젝트 연결 중… ({PROJECT})")
        link = run(["link", "--yes", "--project", PROJECT])
        if link.returncode != 0:
            print("프로젝트 연결 실패:\n" + (link.stderr or link.stdout)[-600:])
            return 1

    env = read_env()
    if env.get("SECRET_KEY", "") in ("", "change-me", "dev-only-secret-change-me") or len(env.get("SECRET_KEY", "")) < 16:
        print("SECRET_KEY가 비어 있거나 너무 짧습니다. .env에 긴 랜덤 값을 넣은 뒤 다시 실행해 주세요.")
        return 1

    failed = []
    for key in SECRET + PLAIN:
        value = env.get(key, "")
        if not value:
            print(f"  건너뜀 (비어 있음)  {key}")
            continue
        kind = "--sensitive" if key in SECRET else "--no-sensitive"
        res = run(["env", "add", key, "-e", "production,preview", kind, "--force", "--yes"], stdin=value)
        if res.returncode == 0:
            print(f"  등록               {key}")
        else:
            failed.append(key)
            tail = (res.stderr or res.stdout).strip().splitlines()[-1:] or [""]
            print(f"  실패               {key}: {tail[0][:160]}")
    print("\n끝났습니다." if not failed else f"\n실패한 항목: {', '.join(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
