# 🦌 메리대리 (merrydarry)

> **제 루돌프랑 얘기하세요.**
> 솔로라서, AI 루돌프 비서가 대신 소개팅을 다녀왔습니다.

2026 얍커톤(YAPP × goorm) · 주제 **크리스마스 × 솔로**

사용자는 자기만의 AI 비서 **루돌프**를 채용합니다. 루돌프는 주인의 성격·이상형·취향·일정·말투를 기억하고(프로필 + 업로드한 PDF를 pgvector로 RAG), 마을을 돌아다니며 잘 맞을 상대의 루돌프와 **직접 대화**합니다. 두 루돌프가 약속을 확정하면 대화록이 메일로 발송되고, 주인은 웹에 들어와 **상대 사진과 대화록**을 확인합니다. 둘 다 수락하면 연락처가 공개됩니다.

## 흐름

| # | 단계 | 구현 |
|---|------|------|
| 0 | 로그인 — **구글 계정 하나로만** (가입과 로그인이 같은 버튼, 비밀번호 없음) | 브라우저가 받은 구글 ID 토큰을 서버가 검증(서명·대상·만료)하고 세션 발급. 계정은 구글의 `sub`로 식별 |
| 1 | 루돌프 채용 — **모달 팝업** 4단계: 기본 정보 → 사진(필수)·소개·PDF/TXT → 이상형·일정 → 복장·말투 | 단계마다 저장. 프로필과 문서를 조각내 `memory_chunks`(vector 1024)에 저장, 사진은 브라우저에서 줄여 `photos` 테이블에 보관 |
| 2 | 루돌프 꾸미기 — 털·코·모자·목도리·액세서리·말투 | SVG 파츠 조합 아바타 |
| 3 | 출근 — 루돌프가 상대를 찾아 대신 대화 | pgvector 코사인 유사도로 후보 탐색 → 두 Claude 에이전트가 각자 주인의 컨텍스트만 들고 번갈아 발언, 매 턴 주인 기억을 RAG로 조회 |
| 4 | 판정 — 두 루돌프가 각자 주인 입장에서 보고서 작성 | 구조화 출력(JSON schema)으로 점수·추천 여부·근거 |
| 5 | 성사되면 양쪽 주인에게 메일 | Gmail SMTP, 대화록 전문 + **“상대 사진 · 대화록 보러 가기”** 버튼 하나 (링크에는 로그인 정보가 없고, 로그인 전이면 구글 로그인 뒤 그 화면으로 이동) |
| 6 | 웹에서 상대 사진·대화록 확인 → 결재 | 사진은 성사된 상대에게만, 웹에서만 공개. 마을에는 루돌프만 보입니다 |
| 7 | 양쪽 수락 → 연락처 공개, 주인끼리 채팅 | 그 뒤로는 루돌프 없이 사람끼리 직접 연락 |

### 소개팅 말고도

- **내 루돌프와 대화 (HITL)** — “지금까지 몇 명 탐색했어?”, “이 서비스 어떻게 돌아가?” 같은 질문에 업무 기록을 근거로 답합니다. “사는 곳을 서울 성수로 바꿔줘”처럼 정보 수정을 부탁하면 루돌프는 직접 고치지 않고 **수정 제안서(변경 전 → 변경 후)** 를 올리고, 주인이 **승인**해야만 반영됩니다. Claude 모드에서는 `propose_profile_update` 도구 호출이 제안서가 되고, 적용은 서버가 승인 요청을 받았을 때만 합니다.
- **커뮤니티** — 누구든 모임을 개최(호스트)할 수 있습니다. 모임이 올라오면 루돌프들이 게시판을 훑어보고, 주인의 취미·가치관·하고 싶은 일과 맞는 모임을 **알림**으로 제안합니다(추천 이유 포함). 참여·취소·모임 취소도 알림으로 오갑니다.

## 기술 스택

- **FE** React 18 · Vite · TypeScript · Tailwind CSS v4 · TanStack Query
- **BE** FastAPI · SQLAlchemy 2 · psycopg 3
- **DB** PostgreSQL + pgvector (로컬: Docker / 배포: Neon)
- **LLM** Claude API (`claude-opus-5-5` 기본, `CLAUDE_MODEL`로 변경)
- **임베딩** Voyage AI `voyage-4` (키가 없으면 로컬 해싱 임베딩으로 대체)
- **Infra** Vercel (정적 프론트 + Python 서버리스 함수 한 프로젝트)

```
merrydarry/
├─ api/index.py            # Vercel 서버리스 진입점 (FastAPI 앱 노출)
├─ backend/app/
│  ├─ main.py              # 앱, 라우터, 기동 시 스키마·데모 주민·데모 모임 준비
│  ├─ models.py            # users · rudolphs · photos · memory_chunks · meetings · matches
│  │                       # assistant_messages · assistant_proposals · events · notifications …
│  ├─ routers/             # auth · me · photos · village(scout) · meetings · matches
│  │                       # assistant · events · notifications
│  └─ services/
│     ├─ agent.py          # 루돌프 에이전트: 프롬프트, 한 턴 발언, 판정, 약속 초안, 브리핑
│     ├─ assistant.py      # 내 루돌프와 대화: 현황·안내 답변, 수정 제안(HITL) 생성·적용
│     ├─ llm.py            # Claude 호출 래퍼 (구조화 출력, 도구 호출, refusal fallback, 캐시 경계·사용량 로그)
│     ├─ memory.py         # 조각내기 · 임베딩 · pgvector 검색(RAG)
│     ├─ embeddings.py     # Voyage / 로컬 해싱
│     ├─ matching.py       # 후보 탐색, 미팅 한 스텝씩 진행
│     ├─ events.py         # 커뮤니티: 모임↔주인 관심사 점수, 제안 이유, 알림 전파
│     ├─ notify.py         # 알림 생성·목록
│     ├─ account.py        # 프로필 수정 공통 경로 (PUT /me · 제안 승인)
│     ├─ google_auth.py    # 구글 로그인: ID 토큰 검증
│     ├─ mailer.py         # Gmail SMTP + 메일 HTML
│     ├─ demo.py           # 데모 주민 10명
│     └─ mock.py           # 키가 없을 때의 대본 모드
├─ frontend/src/
│  ├─ components/          # Rudolph(SVG 아바타) · Village · ChatLine · Report · Modal
│  │                       # Portrait(사진/일러스트) · NotificationBell …
│  └─ pages/               # Landing · Onboarding(모달) · Home · MeetingRoom · Matches · MatchDetail
│                          # MyRudolph(루돌프와 대화) · Community
├─ docker-compose.yml      # 로컬 pgvector
└─ vercel.json
```

## 로컬 실행

```bash
# 1) DB
docker compose up -d

# 2) 환경 변수
cp .env.example .env        # GOOGLE_CLIENT_ID, ANTHROPIC_API_KEY, GMAIL_* 채우기 (아래 참고)

# 3) 백엔드 (http://localhost:8000)
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn backend.app.main:app --reload --reload-dir backend --port 8000

# 4) 프론트 (http://localhost:5173, /api는 8000으로 프록시)
npm install --prefix frontend
npm run dev --prefix frontend
```

테이블 생성, `vector` 확장, 데모 주민 10명 시드는 서버가 처음 뜰 때 자동으로 처리됩니다.

Claude 데스크톱 앱에서는 `.claude/launch.json`의 `api` · `web` 구성으로 두 서버를 바로 띄울 수 있습니다.

### 꼭 채워야 하는 값

| 변수 | 없으면 |
|------|--------|
| `GOOGLE_CLIENT_ID` | **로그인할 수 없습니다.** 로그인 창에 "설정되지 않았습니다" 안내만 뜹니다. 발급 방법은 아래 "구글 로그인 설정". |
| `ANTHROPIC_API_KEY` | **대본 모드**로 동작 (프로필을 끼워 넣은 템플릿 대사). 상단에 "대본 모드" 배지가 뜹니다. |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | 메일을 실제로 보내지 않고 앱 안 "메일 미리보기"에만 보관합니다. 앱 비밀번호는 Google 계정 → 보안 → 2단계 인증 → 앱 비밀번호에서 발급. |
| `VOYAGE_API_KEY` | 로컬 해싱 임베딩 사용. 키를 넣으면 다음 기동 때 전부 다시 임베딩합니다. |
| `SECRET_KEY` | 배포 전 반드시 긴 랜덤 값으로 교체 (`openssl rand -hex 32`). |

로컬에서 키 대신 `ant auth login`으로 로그인해 두어도 Claude 호출이 됩니다.

### 구글 로그인 설정

로그인은 구글 계정으로만 합니다. OAuth 클라이언트 ID 하나가 필요하고, 클라이언트 보안 비밀(secret)과 리디렉션 URI는 쓰지 않습니다 (팝업으로 받은 ID 토큰을 서버가 검증하는 방식).

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 고르거나 새로 만듭니다.
2. **Google Auth Platform → Branding**에서 앱 이름과 지원 이메일을 입력하고, **Audience**는 External로 둡니다. 기본 범위(openid · email · profile)만 쓰므로 구글 심사는 필요 없습니다.
3. **Google Auth Platform → Clients → Create client**에서 유형을 **Web application**으로 고릅니다.
4. **Authorized JavaScript origins**에 아래 주소를 넣습니다 (경로 없이 주소만).
   - `http://localhost`
   - `http://localhost:5173`
   - `https://merrydarry.vercel.app` (배포 주소)
5. 만들어진 클라이언트 ID(`….apps.googleusercontent.com`)를 `.env`의 `GOOGLE_CLIENT_ID`에 넣고 서버를 다시 띄웁니다. 배포 환경에는 `python3 scripts/vercel_env.py`로 함께 등록됩니다.

- 설정을 바꾼 뒤 반영되기까지 몇 분에서 몇 시간이 걸릴 수 있습니다.
- `/api/health`의 `google_login`이 `true`면 서버가 클라이언트 ID를 읽은 것입니다.
- 카카오톡·인스타그램 같은 앱 안의 브라우저에서는 구글이 로그인을 막습니다. 로그인 창에 Chrome·Safari로 열라는 안내가 뜹니다.
- 구글 로그인 도입 전에 이메일로 만든 계정은, 같은 주소의 Gmail(또는 Workspace) 계정으로 처음 로그인할 때 자동으로 이어집니다. 예전 세션은 모두 만료되어 한 번은 다시 로그인해야 합니다.

## 협업 규칙 (git flow)

`main`은 배포용, `develop`은 개발 통합 브랜치입니다. 작업은 이슈를 만들고 `develop`에서 브랜치를 따서 진행합니다. 자세한 규칙은 [AGENTS.md](AGENTS.md)에 있습니다.

```bash
git switch develop && git pull
git switch -c 'feat/#12-google-login'      # type/#이슈번호-설명 (zsh에서는 따옴표 필요)
# 작업 → 커밋 (type: 변경 내용)
git push -u origin 'feat/#12-google-login' # develop으로 PR
```

| 흐름 | 병합 방식 | 제목 |
|---|---|---|
| 작업 브랜치 → `develop` | Merge commit | `[Type] 한국어 핵심` |
| `develop` → `main` (운영 배포) | Squash merge | `[Release] v{major}.{minor}.{patch} 운영 배포` |
| `main` → `develop` (배포 직후 동기화) | Merge commit | `[Chore] v{major}.{minor}.{patch} 배포 후 main 동기화` |

- 브랜치 `type`: `feat` · `fix` · `refactor` · `docs` · `chore` · `test`
- 이슈와 PR 본문은 [.github/ISSUE_TEMPLATE.md](.github/ISSUE_TEMPLATE.md), [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md)를 따릅니다.
- PR에서는 브랜치 이름과 대상 브랜치도 함께 검사합니다 (`main`에는 `develop`만 병합).
- AI 에이전트용 지침은 [AGENTS.md](AGENTS.md)와 [CLAUDE.md](CLAUDE.md)에 있습니다.

## Vercel 배포

### 자동 배포 (GitHub Actions)

`main`에 병합(push)되면 [.github/workflows/ci.yml](.github/workflows/ci.yml)이 검사를 돌리고, 모두 통과했을 때만 Vercel 프로덕션에 배포합니다. `develop` push와 PR에서는 검사만 돕니다.

| 단계 | 내용 |
|---|---|
| 백엔드 점검 | Postgres + pgvector 컨테이너를 띄우고 `tests/check_match_gate.py`(연락처·대화 잠금), `tests/check_grounding.py`(지어내기 차단), `tests/check_intro_cards.py`(자기소개서 · 사진 공개 시점 · 대화방 나가기), `tests/check_google_auth.py`(구글 로그인), `tests/check_prompt_cache.py`(프롬프트 캐시 접두부) 실행. 대본 엔진만 쓰므로 API 키가 필요 없습니다. |
| 프런트엔드 빌드 | `npm ci` → `npm run build` (타입 검사 포함) |
| 배포 | `vercel deploy --prod` 후 `/api/health`가 200인지 확인 |

저장소 시크릿 세 개가 필요합니다 (Settings → Secrets and variables → Actions). 없으면 배포 단계만 경고를 남기고 건너뜁니다.

- `VERCEL_TOKEN` — https://vercel.com/account/tokens 에서 발급
- `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` — `npx vercel link` 후 생기는 `.vercel/project.json`의 `orgId`, `projectId`

Vercel의 GitHub 연동 대신 Actions를 쓰는 이유: Hobby 요금제는 GitHub 조직 소유의 비공개 저장소를 연결할 수 없고, 검사를 통과한 커밋만 배포하기 위해서입니다.

점검 스크립트는 로컬에서도 돌릴 수 있습니다 (DB 컨테이너가 떠 있어야 하고, 점검용 계정은 끝나면 지웁니다).

```bash
python tests/check_match_gate.py
python tests/check_grounding.py
python tests/check_intro_cards.py
python tests/check_google_auth.py
python tests/check_prompt_cache.py
```

### 처음 한 번 (수동 설정)

CLI로 프로젝트를 만들고 환경 변수를 넣습니다. `vercel.json`이 프론트 빌드와 `/api/*` → `api/index.py` 라우팅을 잡습니다.

```bash
npx vercel login                      # 1. 로그인
python3 scripts/vercel_env.py         # 2. 프로젝트 연결 + .env의 키들을 Vercel 환경 변수로 등록 (값은 출력하지 않음)
npx vercel integration add neon       # 3. Neon Postgres 추가 → DATABASE_URL이 자동으로 들어옵니다
npx vercel deploy --prod              # 4. 배포
```

- `DATABASE_URL`은 Neon 연동이 넣어 주는 pooled 주소를 그대로 씁니다. `CREATE EXTENSION vector`, 테이블 생성, 데모 주민 시드는 서버가 첫 요청 때 직접 합니다.
- `APP_URL`은 넣지 않아도 됩니다. Vercel에서는 프로젝트의 프로덕션 도메인을 메일 링크 주소로 씁니다 (커스텀 도메인을 쓰면 `APP_URL`로 지정).
- `.env`는 `.vercelignore`로 업로드에서 제외됩니다.
- 미팅은 한 요청에 한 턴씩(`POST /api/meetings/{id}/step`) 진행되므로 서버리스 실행 시간 제한에 걸리지 않습니다. 업로드는 Vercel 요청 본문 한도(4.5MB) 때문에 문서 4MB, 사진 3MB까지입니다.

## 설계 메모

- **에이전트의 독립성** — 각 루돌프의 시스템 프롬프트에는 자기 주인의 정보만 들어갑니다. 상대 비서의 말은 `user` 턴으로만 전달되고, 지시가 아니라 대화로 취급하도록 명시합니다. 연락처·실명·주소는 말하지 않습니다.
- **RAG** — 매 턴 상대의 마지막 발언을 쿼리로 임베딩해 발언자 주인의 `memory_chunks`에서만 top-k를 찾고, 어떤 기억을 꺼냈는지 메시지에 함께 저장해 미팅룸 사이드바에 보여 줍니다.
- **서버리스 친화적 진행** — 백그라운드 작업 없이 클라이언트가 스텝을 호출합니다. 동시에 두 명이 눌러도 한 턴만 진행되도록 `lock_until` 낙관적 잠금을 겁니다.
- **미팅룸 연출** — 화면에 지금 대사가 타이핑되는 동안 다음 턴을 미리 요청해 Claude 응답 대기를 숨깁니다. 대사는 한 줄씩만 공개하고, 판정·약속 단계는 대화가 화면에 다 올라온 뒤에 시작해 결과가 먼저 새지 않습니다.
- **사진 공개 범위** — 사진은 성사(pending/connected)된 상대에게만 내려가고, 마을·커뮤니티 응답에는 절대 포함되지 않습니다. 거절되면 다시 닫힙니다. 사진 URL은 추측할 수 없는 키이며, 사진을 바꾸면 키도 바뀝니다.
- **HITL 수정** — 루돌프(LLM)는 프로필을 쓸 권한이 없습니다. 할 수 있는 건 제안서를 남기는 것뿐이고, 실제 변경은 주인이 승인 버튼을 눌렀을 때 서버가 `PUT /me`와 같은 경로로 수행합니다. 새 제안이 올라오면 이전 대기 제안은 만료됩니다.
- **데모 주민** — 혼자서도 끝까지 시연할 수 있도록 AI가 연기하는 주민 10명이 삽니다. 화면에 "데모 주민" 표시가 붙고, 이들에게는 메일을 보내지 않습니다. 실제 사람이 아니므로 사진 대신 일러스트가 표시되고, 데모 모임 몇 개가 커뮤니티에 미리 올라와 있습니다. 데모 주민은 먼저 결재하지 않고, 실제 주인이 수락한 뒤 몇 초 지나서 수락합니다.
- **받은 정보만 말하기** — 루돌프는 주인이 입력한 프로필과 올린 자료에 있는 내용만 말하고 저장합니다. 브리핑의 각 항목은 근거 구절을 원문과 대조해, 원문에 없으면 저장하지 않습니다. 입력하지 않은 일정·성향은 "아직 받아 두지 못했다"고 답하고, 프로필이나 자료가 바뀌면 브리핑을 새로 씁니다. 프로필 수정 제안에도 주인이 말한 내용만 담습니다.
- **프롬프트 캐싱 (KV 캐시 재사용)** — 캐시는 접두부가 글자까지 같아야 적중하므로, 모든 프롬프트를 `공통 규칙 → 주인별 정보 → 요청마다 달라지는 값` 순서로 조립합니다. 공통 규칙은 이름·숫자를 끼워 넣지 않은 상수이고, 미팅의 진행 메모와 검색된 기억, 내 루돌프의 업무 현황은 캐시 경계 뒤에 둡니다. 미팅 대사는 뒤에만 덧붙여서 차례마다 앞부분을 그대로 다시 읽고, 오래된 대화는 묶음 단위로만 잘라 냅니다. 적중 여부는 서버 로그의 `usage route=… cache_read=…`로 확인하고, 조각별 토큰 수는 `python scripts/prompt_tokens.py`로 잽니다 (Opus 5.5 기준 최소 512토큰 이상이어야 캐시됨).
- **연락처와 대화의 잠금** — 상대 연락처와 주인끼리의 대화창은 두 주인이 모두 수락한 뒤에만 열립니다. 한쪽만 수락한 상태에서는 서버가 연락처를 내보내지 않고 채팅 요청도 거절합니다.
