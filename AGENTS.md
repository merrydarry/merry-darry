# AGENTS.md

메리대리(merrydarry) 저장소에서 작업하는 AI 에이전트와 팀원을 위한 지침.

## 기본 응답

- 항상 한국어로 답변
- 사용자 운영체제는 macOS Apple Silicon 기준
- 명령어와 경로는 macOS 기준 안내

## 작업 방식

- 기존 코드 스타일 우선
- 변경 범위 최소화
- 불필요한 리팩터링 지양
- 새 작업 브랜치는 `develop` 기준 분기
- 커밋·푸시·이슈·PR 생성은 요청받았을 때만 수행
- 커밋 메시지·PR·이슈에 AI 도구 표기 금지 (`Co-Authored-By: Claude …`, `Generated with Claude Code` 등)
- 비밀 값(`.env`, API 키, 토큰)은 읽거나 출력하지 않고, 등록은 사용자가 직접 수행 (`scripts/vercel_env.py`, `gh secret set`)

## 프로젝트 개요

- 서비스: 주인 대신 AI 루돌프 비서끼리 먼저 만나 크리스마스 약속을 잡아 오는 소개팅
- 백엔드: FastAPI + SQLAlchemy 2.0(동기) + psycopg 3, PostgreSQL + pgvector
- 프런트엔드: React 18 + Vite + TypeScript + Tailwind v4 + TanStack Query + react-router
- LLM: Claude API (`anthropic` SDK), 실패 시 대본(mock) 엔진으로 대체
- 배포: Vercel (`api/index.py` 서버리스 함수 + `frontend/dist` 정적 파일), DB는 Neon
- 로그인: 구글 로그인 전용 (비밀번호·메일 링크 로그인 없음)

## 프로젝트 개발 규칙

### 1. 디렉터리 구조

```text
merrydarry/
├─ api/index.py              # Vercel 진입점 (backend.app.main의 app 재노출)
├─ backend/app/
│  ├─ main.py                # 앱 조립, 전역 예외 처리, /api/health
│  ├─ config.py              # 환경 변수 → settings
│  ├─ db.py                  # 엔진·세션, ensure_db(테이블·컬럼·인덱스·시드)
│  ├─ deps.py · security.py  # 로그인 사용자 의존성, 세션 토큰
│  ├─ models.py              # SQLAlchemy 모델
│  ├─ schemas.py             # 요청 본문 Pydantic 모델
│  ├─ serializers.py         # 모델 → 응답 JSON (공개 범위 판단 포함)
│  ├─ profile.py             # 프로필·루돌프 설정 기본값과 정규화
│  ├─ routers/               # 기능별 HTTP 엔드포인트
│  └─ services/              # 기능별 업무 로직
│     ├─ llm.py              # Claude 호출 래퍼 (캐시 경계, 사용량 로그)
│     ├─ agent.py            # 미팅 발언·보고서·약속 초안·브리핑 프롬프트
│     ├─ assistant.py        # 내 루돌프와 대화 (수정 제안)
│     ├─ mock.py             # 대본 엔진 (Claude 실패·미설정 시)
│     ├─ matching.py · events.py · intro_cards.py · memory.py · embeddings.py
│     └─ mailer.py · notify.py · google_auth.py · account.py · cards.py · demo.py
├─ frontend/src/
│  ├─ lib/                   # api.ts(API 클라이언트·타입), auth.tsx, options.ts, google.ts
│  ├─ components/            # 여러 화면이 쓰는 UI
│  └─ pages/                 # 라우트 단위 화면
├─ tests/                    # 점검 스크립트 (harness.py + check_*.py)
├─ scripts/                  # 운영 보조 스크립트
└─ .github/                  # CI/CD 워크플로, 이슈·PR 템플릿
```

### 2. 기능 단위 개발 원칙

- 기능 하나 = `routers/<기능>.py` + `services/<기능>.py` + 프런트 `pages/<기능>.tsx` + `lib/api.ts`의 함수·타입
- 새 기능은 기존 기능 파일에 끼워 넣지 않고 같은 이름의 파일 묶음으로 추가
- 여러 기능이 함께 쓰는 로직만 공용 모듈(`serializers.py`, `profile.py`, `services/cards.py`)에 배치
- 새 라우터는 `main.py`의 라우터 목록에 등록

### 3. 레이어별 책임

**Router (`routers/`)**

- 허용: 요청 검증, 로그인 사용자·권한 확인, 서비스 호출, serializers로 응답 조립, `HTTPException` 발생
- 금지: 프롬프트 조립, Claude·메일·임베딩 직접 호출, 응답 dict를 손으로 길게 조립

**Service (`services/`)**

- 허용: 업무 규칙, DB 조회·변경, 외부 호출(Claude, 메일, 임베딩)
- 금지: `Request`·헤더 등 HTTP 객체 의존, 화면 문구 외의 프런트 사정 반영
- `HTTPException`은 라우터에서 발생이 원칙, 여러 라우터가 공유하는 검증(`account.py`, `intro_cards.py`)만 서비스에서 직접 발생
- Claude 호출 전에는 트랜잭션 커밋 (외부 호출 동안 트랜잭션을 열어 두지 않음)
- 스레드에서 도는 로직에는 ORM 객체 대신 `cards.Owner` 같은 순수 데이터 전달

**Model (`models.py`)**

- 허용: 테이블·컬럼·관계 정의
- 금지: 업무 로직, 직렬화

**Schema (`schemas.py`)**

- 허용: 요청 본문의 형태·길이 제한
- 금지: DB 접근, 응답 조립

**Serializer (`serializers.py`)**

- 허용: 모델 → 응답 JSON 변환, 보는 사람에 따른 공개 범위 판단(사진·연락처·대화)
- 금지: DB 변경, 외부 호출

**Frontend**

- `lib/api.ts`: 모든 API 호출과 응답 타입의 단일 창구 (컴포넌트에서 `fetch` 직접 호출 금지)
- `pages/`: 라우트 단위 화면, 서버 상태는 TanStack Query로 관리
- `components/`: 여러 화면이 쓰는 UI, 공용 부품은 `components/ui.tsx`
- `lib/options.ts`: 선택지·날짜 등 화면 상수

### 4. 응답 형식

- 성공: 래퍼 없이 JSON 객체 그대로 반환, 조립은 `serializers.py`의 함수 사용 (`me_out`, `meeting_out` 등)
- 실패: `{"detail": "사용자에게 보여 줄 한국어 문장"}` + HTTP 상태 코드
- 상태 코드: 400 잘못된 요청, 401 로그인 필요, 403 권한 없음, 404 없음, 409 충돌, 422 입력값 오류, 502·503 외부 서비스·DB 문제
- 프런트는 `ApiError(status, message)`로 받아 `message`를 그대로 화면에 표시

### 5. 에러 처리 규칙

- 예상 가능한 실패: 라우터에서 `HTTPException(status_code=…, detail="한국어 문장")`
- 외부 서비스 실패: 서비스 전용 예외(`LLMError`, `GoogleAuthError`)로 변환 후 호출부에서 처리
- Claude 실패: 요청 실패로 만들지 않고 그 호출만 대본(mock) 엔진으로 대체, 사용한 엔진을 함께 반환
- 전역 처리기(`main.py`): 입력값 오류 422, DB 연결 실패 503, 그 밖의 예외 500 (상세는 로그에만 기록)
- 내부 정보(스택, SQL, 키)를 `detail`에 담지 않음

### 6. 코드 스타일 규칙

- Python: `from __future__ import annotations`, 타입 힌트, SQLAlchemy 2.0 `select()` 문법
- 포매터·린터 설정 없음 → 주변 코드의 줄 길이·따옴표·이름 짓기 방식을 따름
- TypeScript: `any` 지양, 응답 타입은 `lib/api.ts`에 정의
- 스타일은 Tailwind 유틸리티 클래스, 조건부 클래스는 `cx()` 사용
- 사용자에게 보이는 문구는 한국어, 루돌프 말투(극존칭의 사무적인 비서 말투) 유지

### 7. DB 규칙

- 마이그레이션 도구 없음: 테이블은 `Base.metadata.create_all`, 기존 테이블에 늘어난 컬럼은 `db.py`의 `_ADDED_COLUMNS`에 기재
- `ensure_db()`는 콜드 스타트마다 실행 → 여러 번 실행해도 결과가 같은 작업만 추가
- 프로필은 JSON 컬럼, 읽을 때 `normalise_profile`로 정규화 (없앤 항목은 여기서 걸러짐)
- 주인이 입력하지 않은 내용을 프로필·브리핑·기억에 저장하지 않음 (근거 대조 유지)

### 8. 프롬프트 작성 규칙 (KV 캐시 · 프롬프트 캐싱)

캐시는 접두부 일치. 요청은 `tools → system → messages` 순으로 이어 붙고, 앞쪽 한 글자만 달라도 그 뒤는 전부 다시 계산. 그래서 안정적인 내용을 앞에, 자주 바뀌는 내용을 뒤에 배치.

- 조각 순서: 모든 요청 공통 규칙 → 주인별 정보 → 요청마다 달라지는 값
- 공통 규칙은 모듈 상수(`SECRETARY_RULES`, `ASSISTANT_RULES`, `BRIEFING_RULES`, `SCOUT_RULES`, `DEMO_CHAT_RULES`, `PLAN_SYSTEM`)로 작성, f-string으로 이름·숫자·날짜를 끼워 넣지 않음
- 주인별 값(이름, 말투, 프로필)은 두 번째 조각에, 공통 규칙에서는 "아래 '…'에 있습니다"로 가리킴
- 요청마다 달라지는 값(업무 현황, 진행 메모, 검색된 기억, 현재 시각)은 `system_tail`이나 마지막 user 블록에 배치
- 대화 기록은 뒤에만 덧붙임, 이미 보낸 앞부분을 고치거나 끼워 넣지 않음
- 오래된 대화는 `llm.stable_window`로 묶음 단위로만 잘라 냄 (한 칸씩 밀면 매 요청 캐시 무효)
- 직렬화는 결정적으로: 항목 순서 고정, dict를 그대로 문자열화하지 않음, `set` 순회 금지, 난수·UUID·타임스탬프 금지
- 도구 정의와 출력 스키마는 요청마다 같은 내용·같은 순서, effort와 출력 형식은 route마다 고정
- 캐시 경계(`cache_control`)는 `llm.system_blocks`·`llm.cached`로만 지정, 요청당 4개 이하
- 경계까지의 접두부가 모델의 최소 길이(Opus 5.5 기준 512토큰)보다 짧으면 오류 없이 캐시 생략
- 모델을 바꾸면 캐시도 새로 시작 (캐시는 모델별로 분리)

프롬프트를 고친 뒤 확인 순서:

1. `python tests/check_prompt_cache.py` — 접두부가 호출마다 글자까지 같은지 (외부 호출 없음)
2. `python scripts/prompt_tokens.py` — 조각별 토큰 수가 최소 길이를 넘는지 (무료 토큰 계산 API)
3. 서버 로그의 `usage route=… cache_read=…` — 실제 적중 여부 (같은 route의 두 번째 호출부터 0보다 커야 정상)

### 9. 검증

- 백엔드 점검: `python tests/check_match_gate.py`, `check_grounding.py`, `check_intro_cards.py`, `check_google_auth.py`, `check_prompt_cache.py`
- 프런트엔드: `frontend`에서 `npm run build` (`tsc --noEmit && vite build`)
- 점검 스크립트는 로컬·CI DB에서만 실행, 메일 발송과 Claude 호출 없음 (`tests/harness.py`가 고정)
- 점검용 계정은 `rudolph.<이름>.*@example.com`만 사용, 실제 메일 주소로 매칭을 만들지 않음 (매칭 시 실제 메일 발송)
- 로그인 우회 경로·테스트 전용 계정 생성 API를 저장소 코드에 추가하지 않음

## 주석 작성

- 핵심만 한국어로 작성
- 명사형 표현 사용
- 서술형 동사 지양
- 주석 끝 온점 금지
- 여러 내용은 개조식 항목으로 나열
- 자명한 코드 주석 생략
- 프롬프트 문자열과 화면 문구는 대상 아님 (문장형 유지)

## 서버 로그 작성

- 서버 로그 메시지는 영어로 작성
- 로그 메시지에 한국어·이모지 사용 금지
- 개인정보(이메일, 연락처, 토큰)와 프롬프트 전문을 로그에 남기지 않음
- 코드 주석, 커밋 메시지, PR/이슈 본문, 사용자 답변은 한국어 유지

## Git 규칙

### 브랜치 전략

- `main`: 배포용 (push 시 CI 통과 후 Vercel 프로덕션 배포)
- `develop`: 개발 통합 브랜치, 모든 작업 브랜치의 출발점이자 PR 대상
- 작업 브랜치: `develop`에서 분기 → `develop`으로 PR
- 운영 배포: `develop` → `main` PR (Release)
- `main`·`develop`에 직접 커밋하지 않음

### 브랜치명

- 형식: `type/#issue-number-description`
- 예: `docs/#13-agents-md-guideline`
- 예: `chore/#123-cicd-pipeline`
- `issue-number`는 GitHub 이슈 번호 사용
- `type`은 `feat`, `fix`, `refactor`, `docs`, `chore`, `test` 중 하나
- `description`은 영어 kebab-case 사용
- zsh에서는 `#` 때문에 브랜치명을 따옴표로 감싸기 (`git switch -c 'feat/#12-google-login' develop`)

### 커밋 메시지

- 형식: `type: 변경 내용`
- 예: `docs: AGENTS.md 지침 추가`
- `type`은 lowercase 사용
- 변경 내용은 한국어로 핵심만 작성
- 명사형 표현 사용
- 문장 끝 온점 금지

### 커밋 단위

- Atomic Commit 지향
- 목적별 커밋 분리
- 리뷰·롤백 쉬운 단위 유지

### 머지 전략

- 작업 브랜치 → `develop`: Merge commit
- `develop` → `main`: Squash merge
- 운영 배포 직후 `main` → `develop` 동기화 PR: Merge commit (squash로 갈라진 히스토리를 이어 다음 배포 PR의 충돌 방지)
- `develop`에는 PR 단위 히스토리 보존
- `main`에는 릴리즈 단위 1커밋 유지

### 메시지 컨벤션

- PR 제목: `[Type] 한국어 핵심`
- Merge commit: `[Type] 한국어 핵심 (#PR번호)`
- 운영 배포 이슈/PR 제목: `[Release] v{major}.{minor}.{patch} 운영 배포`
- 운영 배포 squash 커밋: `[Release] v{major}.{minor}.{patch} 운영 배포`
- 배포 후 동기화 PR 제목: `[Chore] v{major}.{minor}.{patch} 배포 후 main 동기화`

### 이슈/PR

- 제목 형식: `[Type] 제목`
- `Type`은 `Feat`, `Fix`, `Refactor`, `Docs`, `Chore`, `Test`, `Release` 중 하나
- `Release`는 `develop` → `main` 운영 배포 전용
- 이슈 본문은 `.github/ISSUE_TEMPLATE.md` 기준
- PR 본문은 `.github/PULL_REQUEST_TEMPLATE.md` 기준
- 연결 이슈가 있으면 PR 본문에 `Closes #이슈번호` 작성
- 운영 배포 전 확인: 새 환경 변수가 Vercel에 등록됐는지 (`GOOGLE_CLIENT_ID` 등, 미등록 시 프로덕션 로그인 중단)
