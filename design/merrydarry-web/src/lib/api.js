/*
 * 데이터 계층
 * 지금은 브라우저 localStorage에 저장하는 목업입니다. 백엔드(FastAPI) 연결 시 이 파일의 함수만
 * 같은 이름과 같은 반환 형태로 fetch 호출로 바꾸면 화면 코드는 그대로 둡니다.
 */
const KEY_ACCOUNTS = "merrydarry.accounts";
const KEY_SESSION = "merrydarry.session";
const KEY_DRAFT = "merrydarry.hireDraft";

const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const read = (k, fallback) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* 저장 공간이 막힌 환경: 세션 동안만 유지 */
  }
};

export const OUTFITS = [
  { id: "scarf", label: "빨간 목도리", sprite: "r-scarf" },
  { id: "santa", label: "산타 모자", sprite: "r-santa" },
  { id: "beanie", label: "니트 비니", sprite: "r-beanie" },
  { id: "suit", label: "산타 재킷", sprite: "r-suit" },
  { id: "glasses", label: "동그란 안경", sprite: "r-glasses" },
];
export const NOSES = [
  { id: "red", label: "레드", color: "#d93033" },
  { id: "mint", label: "민트", color: "#5cc8a0" },
  { id: "gold", label: "골드", color: "#f4c152" },
];
export const TONES = [
  { id: "formal", label: "정석 비서", sample: "주인님, 오늘 탐색 결과를 보고드리겠습니다." },
  { id: "warm", label: "다정한 비서", sample: "주인님, 오늘도 좋은 분 찾아볼게요." },
  { id: "witty", label: "유쾌한 비서", sample: "주인님, 오늘 마을 소문 좀 듣고 왔습니다." },
];

export const spriteOf = (user) => OUTFITS.find((o) => o.id === user?.outfit?.hat)?.sprite || "r-scarf";
export const toneOf = (user) => TONES.find((t) => t.id === user?.outfit?.tone) || TONES[0];
export const secretaryName = (user) => `${user?.nickname || "이름 없는"} 비서`;

function freshState() {
  return {
    working: false,
    reports: [],
    joined: [],
    hosted: [],
    stats: { explored: 0, dates: 0, matched: 0, pending: 0, contacts: 0, suggested: 0 },
  };
}

/* ───────── 계정 ───────── */
export async function createAccount(profile) {
  await wait(700);
  const accounts = read(KEY_ACCOUNTS, []);
  const email = profile.email.trim().toLowerCase();
  if (accounts.some((a) => a.email === email)) {
    const err = new Error("이미 이 이메일로 채용한 루돌프가 있습니다. 로그인해 주세요.");
    err.code = "EMAIL_TAKEN";
    throw err;
  }
  const user = { id: `u_${Date.now()}`, createdAt: Date.now(), ...profile, email, state: freshState() };
  write(KEY_ACCOUNTS, [...accounts, user]);
  write(KEY_SESSION, user.id);
  localStorage.removeItem(KEY_DRAFT);
  return user;
}

export async function login(email) {
  await wait();
  const user = read(KEY_ACCOUNTS, []).find((a) => a.email === email.trim().toLowerCase());
  if (!user) {
    const err = new Error("이 이메일로 채용한 루돌프가 없습니다. 채용부터 진행해 주세요.");
    err.code = "NOT_FOUND";
    throw err;
  }
  write(KEY_SESSION, user.id);
  return user;
}

export function getSessionUser() {
  const id = read(KEY_SESSION, null);
  return id ? read(KEY_ACCOUNTS, []).find((a) => a.id === id) || null : null;
}

export function logout() {
  localStorage.removeItem(KEY_SESSION);
}

export function saveUser(user) {
  write(KEY_ACCOUNTS, read(KEY_ACCOUNTS, []).map((a) => (a.id === user.id ? user : a)));
  return user;
}

/* ───────── 채용 임시 저장 ───────── */
export const loadDraft = () => read(KEY_DRAFT, null);
export const saveDraft = (d) => write(KEY_DRAFT, d);
