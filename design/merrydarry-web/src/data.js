// 데모(merrydarry.vercel.app)에 있는 문구·데이터를 그대로 옮겼습니다. 서버 연동 전까지 쓰는 샘플입니다.

export const ME = {
  owner: "사이",
  secretary: "사이 비서",
  title: "소개팅사업부 · 정석 비서",
  quote: "평일엔 코드를, 주말엔 비트를 타는 ENTP 백엔드 개발자",
  job: "AI 스타트업 백엔드 개발자",
  city: "서울",
  age: 27,
  mbti: "ENTP",
  contact: "@inyerky",
  hobbies: ["카공", "힙합", "영화", "맛집 탐방", "러닝"],
  values: ["솔직함", "유머", "자기계발", "대화가 잘 통함"],
  ideal: "자기 일을 좋아하고, 웃음 코드가 맞는 사람. 영화 보고 나서 한 시간씩 수다 떨 수 있으면 최고예요.",
  schedule: ["12/24 저녁", "12/25 낮", "12/26 저녁"],
  budget: "3~5만원",
  sprite: "r-scarf",
};

export const NOTES = [
  { icon: "i-mugs", tone: "gold", text: "영화 관람 후 최소 한 시간의 수다가 기본 사양입니다. 일정 수립 시 ‘상영 시간 + 1시간’으로 계산하실 것을 권고드립니다." },
  { icon: "i-laptop", tone: "mint", text: "새로운 것을 배우는 걸 좋아하시는 ENTP이십니다. 상대분의 관심사가 대화 시작 30분 내에 주인님의 학습 대상이 되어 질문 공세가 이어질 수 있으니, 미리 대비하시기 바랍니다." },
];

export const NAV = [
  { to: "/home", label: "마을", icon: "i-cottage" },
  { to: "/community", label: "커뮤니티", icon: "i-tent" },
  { to: "/matches", label: "매칭함", icon: "i-mailbox" },
  { to: "/me", label: "내 루돌프", icon: "i-idcard" },
];

export const NOTIFICATIONS = [
  { id: "n1", icon: "i-tent", title: "새 모임 제안", body: "호스트 서윤님이 모임을 열었습니다 · 이브 저녁, 성수 재즈바 번개 · 6명", to: "/community" },
  { id: "n2", icon: "i-stamp", title: "보고서 도착", body: "ROOM 01 사이 비서 × 혜혜 비서 미팅 보고서가 올라왔습니다.", to: "/matches" },
];

export const RUNNERS = [
  { name: "예나 비서", owner: "예나", sprite: "r-santa" },
  { name: "동돌프", owner: "동헌", sprite: "r-suit" },
  { name: "태오 비서", owner: "태오", sprite: "r-glasses" },
  { name: "민재 감사팀장", owner: "민재", sprite: "r-glasses" },
  { name: "시우 매니저", owner: "시우", sprite: "r-beanie" },
  { name: "준호 응원단장", owner: "준호", sprite: "r-scarf" },
  { name: "도윤 비서", owner: "도윤", sprite: "r-santa" },
  { name: "버터 회장", owner: "버터", sprite: "r-suit" },
];

export const CHAT = [
  { who: "사이 비서", side: "l", text: "안녕하세요. 저희 주인님께서는 평소 카공과 힙합을 좋아하십니다. 크리스마스이브 저녁에 편하게 대화할 수 있는 분을 찾고 계십니다." },
  { who: "혜혜 비서", side: "r", text: "반갑습니다. 저희 대표님도 영화를 상당히 좋아하십니다. 혹시 첫 만남에서 대화를 주도하시는 편인가요?" },
  { who: "사이 비서", side: "l", text: "상당히 적극적이십니다. 가끔 AI 이야기만 30분씩 하시는 문제가 있지만 해당 부분은 제가 사전에 주의를 드리겠습니다." },
  { who: "혜혜 비서", side: "r", text: "…그 부분은 꼭 부탁드리겠습니다." },
];

export const STEPS = [
  { n: "01", title: "루돌프 채용", body: "사진 한 장과 직업·가치관·이상형을 알려 주세요. 포트폴리오나 자기소개 PDF를 주면 루돌프가 통째로 읽고 갑니다.", icon: "i-idcard" },
  { n: "02", title: "출근 복장 결정", body: "모자, 목도리, 코 색, 말투까지. 주인님을 대신할 얼굴이니 신중하게 꾸며 주세요.", icon: "r-santa" },
  { n: "03", title: "대리 소개팅", body: "루돌프가 마을을 돌며 잘 맞을 상대를 찾고, 상대 루돌프와 직접 대화합니다. 실시간으로 구경하세요.", icon: "i-mugs" },
  { n: "04", title: "결재 → 연락처 교환", body: "성사되면 대화록이 메일로 옵니다. 웹에서 상대 사진을 확인하고, 양쪽이 수락하면 연락처가 열립니다.", icon: "i-stamp" },
];

export const CATEGORIES = ["파티", "맛집", "영화", "음악", "전시", "운동", "게임", "요리", "스터디", "기타"];
export const KEYWORDS = ["크리스마스", "솔로 환영", "소규모", "처음 오는 분 환영", "술 없이", "재즈", "힙합", "카공", "러닝", "와인", "사진", "독서"];

export const CAT_ICON = { 영화: "i-popcorn", 운동: "i-sneaker", 음악: "i-sax", 게임: "i-sparkle", 요리: "i-mugs", 스터디: "i-laptop", 파티: "i-heart-gift", 맛집: "i-mugs", 전시: "i-calendar", 기타: "i-letter" };

export const MEETUPS = [
  {
    id: "m1", cat: "영화", title: "독립영화 상영 후 수다", joined: true, recommended: true, score: 64,
    desc: "독립영화 한 편을 같이 보고, 엔딩 크레딧이 끝나면 근처에서 두 시간쯤 떠듭니다. 영화 취향이 달라도 환영합니다. 왜 좋았는지(혹은 왜 별로였는지)만 말할 수 있으면 됩니다. 상영 중 휴대폰은 넣어 두기.",
    note: "영화를 즐기시고 대화가 잘 통하는 것을 중시하시는 주인님께, 상영 후 두 시간 수다는 말씀 많으신 분께 최적의 구성으로 판단됩니다.",
    date: "12/23(수) 19:30", place: "성수동 작은 상영관", count: 3, cap: 6, tags: ["영화", "수다", "소규모"],
    host: { name: "지민님", role: "김 대리", job: "출판사 편집자 · 서울 성동" }, members: ["지민", "사이나", "태오"],
  },
  {
    id: "m2", cat: "운동", title: "크리스마스이브 러닝 크루", joined: true, recommended: true, score: 56,
    desc: "이브 아침에 한강을 5km만 가볍게 뜁니다. 페이스는 대화가 가능한 속도이고, 끝나고 뜨끈한 국밥까지가 정식 코스입니다. 러닝화만 챙겨 오세요. 약속 시간은 지켜 주세요.",
    note: "러닝과 맛집 탐방을 함께 충족하는 모임입니다. 대화 가능한 페이스이니 이브 저녁 일정 전 체력 배분만 유의하시면 되겠습니다.",
    date: "12/24(목) 10:00", place: "여의도 한강공원 물빛광장", count: 4, cap: 8, tags: ["러닝", "한강", "국밥"],
    host: { name: "서윤님", role: "박 실장", job: "대학병원 간호사 · 서울 마포" }, members: ["서윤", "사이나", "준호", "민재"],
  },
  {
    id: "m3", cat: "음악", title: "연말 재즈바 번개",
    desc: "라이브 재즈 한 세트 듣고 각자 올해의 앨범 한 장씩 추천하는 번개입니다. 재즈를 몰라도 괜찮습니다. 위스키는 선택, 조용히 듣는 시간은 필수입니다.",
    date: "12/26(토) 20:00", place: "성수동 재즈바", count: 3, cap: 6, tags: ["재즈", "음악"],
    host: { name: "서윤님", role: "박 실장", job: "대학병원 간호사 · 서울 마포" }, members: ["서윤", "도윤", "예나"],
  },
  {
    id: "m4", cat: "게임", title: "보드게임 나이트",
    desc: "처음 만난 사람끼리도 금방 친해지는 협력 보드게임 위주로 준비했습니다. 룰 설명은 제가 합니다. 느긋하게 웃고 떠들 분이면 누구든 좋습니다.",
    date: "12/27(일) 18:00", place: "연남동 보드게임 카페", count: 2, cap: 8, tags: ["보드게임", "처음 오는 분 환영"],
    host: { name: "준호님", role: "응원단장", job: "체육 교사 · 서울 마포" }, members: ["준호", "버터"],
  },
  {
    id: "m5", cat: "요리", title: "파스타 쿠킹 클래스",
    desc: "생면 파스타를 같이 만들어 먹는 원데이 클래스입니다. 재료는 준비해 둘 테니 앞치마만 가져오세요. 요리 초보 환영, 설거지는 가위바위보로 정합니다.",
    date: "12/28(월) 14:00", place: "잠실 공유주방", count: 2, cap: 6, tags: ["요리", "소규모"],
    host: { name: "예나님", role: "비서", job: "푸드 스타일리스트 · 서울 송파" }, members: ["예나", "시우"],
  },
  {
    id: "m6", cat: "스터디", title: "연말 회고 카공", recommended: true, score: 61,
    desc: "각자 노트북을 들고 모여 두 시간 동안 올해 회고와 내년 계획을 조용히 씁니다. 마지막 30분에는 원하는 분만 한 가지씩 공유합니다. 성장 이야기를 좋아하는 분께 추천합니다.",
    note: "평일 카페 코딩과 자기계발을 즐기시는 주인님께 적합합니다. 다만 장소가 판교이므로 서울에서 이동 시간을 감안하시길 권합니다.",
    date: "12/30(수) 14:00", place: "판교 조용한 카페", count: 4, cap: 10, tags: ["카공", "회고"],
    host: { name: "민재님", role: "감사팀장", job: "회계사 · 경기 성남" }, members: ["민재", "도윤", "태오", "시우"],
  },
];

export const STATS_ME = [
  { label: "탐색한 주민", value: 9, unit: "명" },
  { label: "다녀온 소개팅", value: 0, unit: "회" },
  { label: "성사", value: 0, unit: "건" },
  { label: "결재 대기", value: 0, unit: "건" },
  { label: "연락처 교환", value: 0, unit: "건" },
  { label: "모임 제안", value: 3, unit: "건" },
];

export const SECRETARY_REPLIES = {
  "지금까지 몇 명 탐색했어?":
    "주인님, 지금까지 마을 주민 9명과 궁합을 계산했습니다.\n아직 비서끼리 미팅한 건은 없어서 성사나 결재 대기, 연락처가 공개된 매칭도 아직 없습니다.\n그사이 주인님 관심사에 맞는 커뮤니티 모임 3건을 제안해 드렸습니다.\n현재는 탐색 단계이며, 미팅이 잡히는 대로 바로 보고드리겠습니다.",
  "이 서비스 어떻게 돌아가?":
    "제가 마을을 돌며 주인님과 잘 맞을 분의 비서를 찾고, 그 비서와 먼저 대화합니다.\n두 비서가 모두 ‘잘 맞겠다’고 판단하면 매칭함에 보고서를 올립니다.\n주인님이 결재하시고 상대분도 수락하시면 연락처가 열립니다.",
  "예산을 5~10만원으로 바꿔줘": { propose: { field: "budget", label: "예산", from: "3~5만원", to: "5~10만원" } },
  "코 색을 민트로 바꿔줘": { propose: { field: "nose", label: "코 색", from: "레드", to: "민트" } },
};
