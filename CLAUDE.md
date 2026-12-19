# CLAUDE.md

공통 지침은 AGENTS.md를 그대로 따름.

@AGENTS.md

## Claude Code 전용

### 실행

- 서버는 `.claude/launch.json`의 `api`(8000) · `web`(5173) 구성으로 실행 (Bash로 서버를 직접 띄우지 않음)
- 파이썬은 저장소 루트의 `.venv` 사용 (`.venv/bin/python`)
- 로컬 DB는 `docker compose up -d`의 `merrydarry-db` 컨테이너, 다른 컨테이너는 건드리지 않음

### 확인

- 백엔드를 고치면 관련 `tests/check_*.py` 실행, 프롬프트를 고치면 `tests/check_prompt_cache.py`까지 실행
- 프런트를 고치면 `frontend`에서 `npm run build`, 화면 변경은 브라우저에서 직접 확인
- 로컬 `api` 서버는 메일 발송이 켜져 있음 → 매칭까지 가는 흐름은 점검 스크립트(메일 꺼짐)로 확인
- 구글 로그인은 실제 계정으로 자동화하지 않음 (검증 단계를 가짜로 바꾸는 방식은 `tests/harness.py` 참고)

### Git

- 커밋·푸시·이슈·PR 생성은 요청받았을 때만 수행, `main` push는 프로덕션 배포로 이어짐
- 커밋 메시지와 PR 본문에 `Co-Authored-By: Claude …`, `Generated with Claude Code` 줄을 넣지 않음
- 브랜치·커밋·PR 형식은 AGENTS.md의 Git 규칙 적용

### Claude API 코드

- Claude 호출은 `backend/app/services/llm.py`의 `complete_*`만 사용 (SDK 직접 호출 금지), 호출마다 `route` 이름 지정
- 프롬프트 변경은 AGENTS.md의 "프롬프트 작성 규칙" 적용
- 모델·SDK 사용법은 기억에 의존하지 않고 공식 문서 확인
