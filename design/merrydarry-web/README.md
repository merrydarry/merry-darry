# merrydarry-web — 토스 무드 랜딩 + 서비스 4페이지

메리대리 데모(merrydarry.vercel.app)의 기능을 그대로 옮기고, 랜딩 페이지와 비주얼 에셋을 더한 디자인 개발 버전입니다.

```bash
npm install
npm run dev        # 처음 실행할 때 public/assets/에 이미지 37개를 받아 잘라 저장합니다
```

## 페이지
| 경로 | 내용 |
|---|---|
| `/` | 랜딩: 실사 히어로 + 후킹 카피 → 귤 까는 중(실시간 대화) → 업무 프로세스(스크롤 고정 패널) → 루돌프 마을(실제 화면) → 커뮤니티 → 마지막 CTA. 히어로를 지나면 하단에 “메리대리 들어가기” 버튼이 나타납니다 |
| `/home` | 마을: 뛰어다니는 루돌프(누르면 누구의 비서인지), 카페 소개팅 말풍선, 통계, ROOM 01 대화, 사원증, 추천 모임 |
| `/community` | 커뮤니티: 전체/루돌프 추천/참여·개최 필터, 모임 개최하기(필수값 검증·예시 채우기·키워드 6개), 모임 상세 시트(참여 신청/취소) |
| `/matches` | 매칭함: 보고서 결재/반려 → 상대 수락 대기 → 사진·연락처 공개, 빈 상태 |
| `/me` | 내 루돌프: 비서와 대화(질문 칩, 수정안 승인 후 반영), 업무 현황 6개, 인사 기록·직접 수정 시트·첨부 |

## 시스템
- shadcn/ui (new-york, JSX): button, card, badge, avatar, alert, separator, popover, tabs, dialog, sheet, input, textarea, label, sonner
- 폰트: Pretendard, 최대 굵기 semibold(600), 자간 0 / 본문 행간 1.6
- 색: 크림 #F4EFE4 · 레드 #D93033(데모 레드를 흰 글자 대비 4.5:1 이상으로 조정) · 네이비 #1B2233
- 모션: 히어로 진입 1회, 업무 프로세스 스크롤 패널, 실시간 대화·카운트업, 버튼 누름. `prefers-reduced-motion`이면 정지
- 라우팅: react-router-dom, `vercel.json`에 SPA 리라이트 포함

## 에셋
- `scripts/fetch-assets.mjs`가 ElevenLabs로 만든 시트(루돌프·마을 소품·아이콘)와 실사 사진 4장을 받아 `public/assets/`에 저장합니다.
- 다운로드 링크는 2026-12-21경 만료됩니다. 한 번 실행한 뒤 `public/assets/`를 커밋해 두세요. 다시 받기: `npm run assets -- --force`
- 사진은 AI로 생성한 연출 이미지입니다(실제 사용자 아님).

## 샘플 데이터
`src/data.js` — 데모 화면 문구를 옮긴 것입니다. 러닝 크루 외 모임의 호스트·참여자, 매칭함 보고서(ROOM 01 기반)는 화면 확인용 샘플입니다.
