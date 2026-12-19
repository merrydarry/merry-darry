// 마을 공용 데이터(모든 계정에 같은 내용). 문구는 데모(merrydarry.vercel.app)에서 옮겼습니다.
// 러닝 크루 외 모임의 호스트와 참여자는 화면 확인용 샘플입니다.

export const NAV = [
  { to: "/home", label: "마을", icon: "i-cottage" },
  { to: "/community", label: "커뮤니티", icon: "i-tent" },
  { to: "/matches", label: "매칭함", icon: "i-mailbox" },
  { to: "/me", label: "내 루돌프", icon: "i-idcard" },
];

export const VILLAGE_POPULATION = 14;

export const RUNNERS = [
  { name: "예나 비서", owner: "예나", sprite: "r-santa" },
  { name: "코코 대리", owner: "코코", sprite: "r-suit" },
  { name: "눈송이 실장", owner: "눈송이", sprite: "r-glasses" },
  { name: "새벽 주임", owner: "새벽", sprite: "r-beanie" },
  { name: "딸기 사원", owner: "딸기", sprite: "r-scarf" },
  { name: "헤드셋 과장", owner: "헤드셋", sprite: "r-glasses" },
  { name: "준호 응원단장", owner: "준호", sprite: "r-santa" },
  { name: "버터 회장", owner: "버터", sprite: "r-suit" },
];

/* 마을 ROOM 01: 다른 주인님들의 공개 소개팅(데모 랜딩 대화) */
export const ROOM = {
  id: "ROOM 01",
  left: { name: "동헌 비서", sprite: "r-scarf" },
  right: { name: "지민 비서", sprite: "r-beanie" },
  chat: [
    { side: "l", text: "안녕하세요. 저희 주인님께서는 평소 카공과 힙합을 좋아하십니다. 크리스마스이브 저녁에 편하게 대화할 수 있는 분을 찾고 계십니다." },
    { side: "r", text: "반갑습니다. 저희 대표님도 영화를 상당히 좋아하십니다. 혹시 첫 만남에서 대화를 주도하시는 편인가요?" },
    { side: "l", text: "상당히 적극적이십니다. 가끔 AI 이야기만 30분씩 하시는 문제가 있지만 해당 부분은 제가 사전에 주의를 드리겠습니다." },
    { side: "r", text: "…그 부분은 꼭 부탁드리겠습니다." },
  ],
};

export const STEPS = [
  { n: "01", title: "루돌프 채용", body: "사진 한 장과 직업, 가치관, 이상형을 알려 주세요. 포트폴리오나 자기소개 PDF를 주면 루돌프가 통째로 읽고 갑니다.", icon: "i-idcard" },
  { n: "02", title: "출근 복장 결정", body: "모자, 목도리, 코 색, 말투까지. 주인님을 대신할 얼굴이니 신중하게 꾸며 주세요.", icon: "r-santa" },
  { n: "03", title: "대리 소개팅", body: "루돌프가 마을을 돌며 잘 맞을 상대를 찾고, 상대 루돌프와 직접 대화합니다. 실시간으로 구경하세요.", icon: "i-mugs" },
  { n: "04", title: "결재 → 연락처 교환", body: "성사되면 대화록이 메일로 옵니다. 웹에서 상대 사진을 확인하고, 양쪽이 수락하면 연락처가 열립니다.", icon: "i-stamp" },
];

export const HOBBIES = ["카공", "힙합", "영화", "맛집 탐방", "러닝", "재즈", "보드게임", "요리", "전시", "독서", "사진", "와인"];
export const VALUES = ["솔직함", "유머", "자기계발", "대화가 잘 통함", "배려", "성실함", "취향 존중", "여유"];
export const SCHEDULES = ["12/24 낮", "12/24 저녁", "12/25 낮", "12/25 저녁", "12/26 낮", "12/26 저녁"];
export const BUDGETS = ["3만원 이하", "3~5만원", "5~10만원", "10만원 이상"];
export const MBTIS = ["INTJ", "INTP", "ENTJ", "ENTP", "INFJ", "INFP", "ENFJ", "ENFP", "ISTJ", "ISFJ", "ESTJ", "ESFJ", "ISTP", "ISFP", "ESTP", "ESFP"];

export const CATEGORIES = ["파티", "맛집", "영화", "음악", "전시", "운동", "게임", "요리", "스터디", "기타"];
export const KEYWORDS = ["크리스마스", "솔로 환영", "소규모", "처음 오는 분 환영", "술 없이", "재즈", "힙합", "카공", "러닝", "와인", "사진", "독서"];
export const CAT_ICON = { 영화: "i-popcorn", 운동: "i-sneaker", 음악: "i-sax", 게임: "i-sparkle", 요리: "i-mugs", 스터디: "i-laptop", 파티: "i-heart-gift", 맛집: "i-mugs", 전시: "i-calendar", 기타: "i-letter" };

export const MEETUPS = [
  {
    id: "m1", cat: "영화", title: "독립영화 상영 후 수다", interests: ["영화"],
    desc: "독립영화 한 편을 같이 보고, 엔딩 크레딧이 끝나면 근처에서 두 시간쯤 떠듭니다. 영화 취향이 달라도 환영합니다. 왜 좋았는지(혹은 왜 별로였는지)만 말할 수 있으면 됩니다. 상영 중 휴대폰은 넣어 두기.",
    tip: "상영 후 두 시간 수다는 말씀 많으신 분께 잘 맞는 구성입니다.",
    date: "12/23(수) 19:30", place: "성수동 작은 상영관", count: 3, cap: 6, tags: ["영화", "수다", "소규모"],
    host: { name: "지민님", role: "김 대리", job: "출판사 편집자, 서울 성동" }, members: ["지민", "새벽", "태오"],
  },
  {
    id: "m2", cat: "운동", title: "크리스마스이브 러닝 크루", interests: ["러닝", "맛집 탐방"],
    desc: "이브 아침에 한강을 5km만 가볍게 뜁니다. 페이스는 대화가 가능한 속도이고, 끝나고 뜨끈한 국밥까지가 정식 코스입니다. 러닝화만 챙겨 오세요. 약속 시간은 지켜 주세요.",
    tip: "대화 가능한 페이스이니 이브 저녁 일정 전 체력 배분만 유의하시면 되겠습니다.",
    date: "12/24(목) 10:00", place: "여의도 한강공원 물빛광장", count: 3, cap: 8, tags: ["러닝", "한강", "국밥"],
    host: { name: "서윤님", role: "박 실장", job: "대학병원 간호사, 서울 마포" }, members: ["서윤", "준호", "민재"],
  },
  {
    id: "m3", cat: "음악", title: "연말 재즈바 번개", interests: ["재즈", "와인"],
    desc: "라이브 재즈 한 세트 듣고 각자 올해의 앨범 한 장씩 추천하는 번개입니다. 재즈를 몰라도 괜찮습니다. 위스키는 선택, 조용히 듣는 시간은 필수입니다.",
    tip: "조용히 듣는 시간이 길어 대화보다 분위기를 즐기실 때 좋습니다.",
    date: "12/26(토) 20:00", place: "성수동 재즈바", count: 3, cap: 6, tags: ["재즈", "음악"],
    host: { name: "서윤님", role: "박 실장", job: "대학병원 간호사, 서울 마포" }, members: ["서윤", "도윤", "예나"],
  },
  {
    id: "m4", cat: "게임", title: "보드게임 나이트", interests: ["보드게임"],
    desc: "처음 만난 사람끼리도 금방 친해지는 협력 보드게임 위주로 준비했습니다. 룰 설명은 제가 합니다. 느긋하게 웃고 떠들 분이면 누구든 좋습니다.",
    tip: "처음 만난 분들과 어색함 없이 대화를 트기 좋은 구성입니다.",
    date: "12/27(일) 18:00", place: "연남동 보드게임 카페", count: 2, cap: 8, tags: ["보드게임", "처음 오는 분 환영"],
    host: { name: "준호님", role: "응원단장", job: "체육 교사, 서울 마포" }, members: ["준호", "버터"],
  },
  {
    id: "m5", cat: "요리", title: "파스타 쿠킹 클래스", interests: ["요리", "맛집 탐방"],
    desc: "생면 파스타를 같이 만들어 먹는 원데이 클래스입니다. 재료는 준비해 둘 테니 앞치마만 가져오세요. 요리 초보 환영, 설거지는 가위바위보로 정합니다.",
    tip: "함께 손을 움직이는 모임이라 자연스럽게 말을 걸 수 있습니다.",
    date: "12/28(월) 14:00", place: "잠실 공유주방", count: 2, cap: 6, tags: ["요리", "소규모"],
    host: { name: "예나님", role: "비서", job: "푸드 스타일리스트, 서울 송파" }, members: ["예나", "시우"],
  },
  {
    id: "m6", cat: "스터디", title: "연말 회고 카공", interests: ["카공", "독서"],
    desc: "각자 노트북을 들고 모여 두 시간 동안 올해 회고와 내년 계획을 조용히 씁니다. 마지막 30분에는 원하는 분만 한 가지씩 공유합니다. 성장 이야기를 좋아하는 분께 추천합니다.",
    tip: "장소가 판교이므로 서울에서 이동 시간을 감안하시길 권합니다.",
    date: "12/30(수) 14:00", place: "판교 조용한 카페", count: 4, cap: 10, tags: ["카공", "회고"],
    host: { name: "민재님", role: "감사팀장", job: "회계사, 경기 성남" }, members: ["민재", "도윤", "태오", "시우"],
  },
];

/* 주인님 관심사와 겹치는 모임 = 루돌프 추천 */
export function recommend(meetup, user) {
  const mine = new Set([...(user?.hobbies || []), ...(user?.values || [])]);
  const hit = meetup.interests.filter((i) => mine.has(i));
  if (!hit.length) return null;
  return { hit, score: Math.min(92, 48 + hit.length * 14 + (meetup.interests.length === hit.length ? 8 : 0)) };
}

/* 출근 후 올라오는 첫 보고서(샘플 상대: 지민) */
export function makeFirstReport(user, secretary) {
  const common = (user.hobbies || []).slice(0, 2);
  return {
    id: `r_${Date.now()}`,
    room: "ROOM 02",
    partner: { secretary: "지민 비서", owner: "지민", sprite: "r-beanie", job: "출판사 편집자, 서울 성동", contact: "@jimin.reads" },
    summary: `두 분 모두 ${common.join(", ") || "대화"}를 좋아하십니다. 첫 만남은 가볍게 카페에서 시작해 ${user.schedule?.[0] || "이브 저녁"}에 뵙는 일정으로 제안드립니다.`,
    plan: { date: user.schedule?.[0] || "12/24 저녁", place: "성수동 카페 거리" },
    match: common.length ? common : ["대화가 잘 통함"],
    chat: [
      { who: secretary, text: `안녕하세요. 저희 주인님은 ${user.job || "직장인"}이시고, ${common.join(", ") || "편한 대화"}를 즐기십니다.` },
      { who: "지민 비서", text: "반갑습니다. 저희 주인님도 비슷한 취향이세요. 첫 만남에서 어떤 분위기를 좋아하시나요?" },
      { who: secretary, text: `${user.ideal ? "이상형 메모에 따르면 " + user.ideal.slice(0, 40) + (user.ideal.length > 40 ? "…" : "") : "편하게 대화가 이어지는 분위기를 좋아하십니다."}` },
      { who: "지민 비서", text: "좋습니다. 저희 쪽도 결재 올리겠습니다." },
    ],
    status: "pending",
  };
}
