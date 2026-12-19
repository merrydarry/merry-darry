import type { Acc, Fur, Hat, Nose, RudolphStyle, Scarf, Tone } from './api'

export const DEFAULT_STYLE: RudolphStyle = {
  fur: 'caramel',
  nose: 'red',
  hat: 'none',
  scarf: 'tie',
  acc: 'none',
}

export const FUR: Record<Fur, { label: string; base: string; shade: string; light: string; antler: string }> = {
  caramel: { label: '카라멜', base: '#B9834F', shade: '#9A6A3C', light: '#EACDA6', antler: '#E3C393' },
  cocoa: { label: '코코아', base: '#7B5236', shade: '#603E27', light: '#D8B892', antler: '#D2AE7E' },
  cream: { label: '크림', base: '#E2C49A', shade: '#CBA877', light: '#FBF0DC', antler: '#B98E5E' },
  snow: { label: '눈송이', base: '#EEF1F6', shade: '#CDD6E4', light: '#FFFFFF', antler: '#B9A489' },
  slate: { label: '새벽회색', base: '#8794AB', shade: '#6B7891', light: '#DDE4EF', antler: '#D9CBB4' },
  rose: { label: '딸기우유', base: '#E7A6B4', shade: '#D0859A', light: '#FCE4E8', antler: '#F3E0C4' },
}

export const NOSE: Record<Nose, { label: string; color: string; deep: string }> = {
  red: { label: '정통 빨강', color: '#E5383B', deep: '#B81F22' },
  gold: { label: '트리 별', color: '#F4C152', deep: '#D2941A' },
  mint: { label: '민트초코', color: '#4FD1A5', deep: '#249B77' },
  pink: { label: '솜사탕', color: '#FF8FB1', deep: '#E0567F' },
  sky: { label: '겨울하늘', color: '#5FB4FF', deep: '#2B7FD4' },
  violet: { label: '오로라', color: '#A78BFA', deep: '#7453DB' },
}

export const HAT: Record<Hat, string> = {
  none: '맨머리',
  santa: '산타 모자',
  beanie: '비니',
  headset: '상담 헤드셋',
  crown: '왕관',
}

export const SCARF: Record<Scarf, string> = {
  none: '없음',
  tie: '넥타이',
  red: '빨간 목도리',
  green: '초록 목도리',
  stripe: '줄무늬 목도리',
  bow: '나비넥타이',
}

export const ACC: Record<Acc, string> = {
  none: '없음',
  glasses: '동그란 안경',
  shades: '선글라스',
  blush: '볼터치',
  earmuffs: '귀마개',
}

export const TONE: Record<Tone, { label: string; desc: string; sample: string }> = {
  formal: {
    label: '정석 비서',
    desc: '깍듯하고 사무적. 감정은 결재 후에 표현합니다.',
    sample: '“저희 주인님께서는 카공과 힙합을 좋아하십니다.”',
  },
  witty: {
    label: '능글 입담',
    desc: '분위기 메이커. 주인님 TMI를 맛깔나게 포장합니다.',
    sample: '“저희 주인님, 말은 많은데 귀엽게 많으세요.”',
  },
  tsundere: {
    label: '츤데레 팩폭',
    desc: '할 말은 합니다. 하지만 결국 주인님 편입니다.',
    sample: '“단점이요? 많습니다. 그래도 사람은 괜찮아요.”',
  },
  hype: {
    label: '팬클럽 회장',
    desc: '주인님 자랑에 진심. 영업력 최상급.',
    sample: '“이런 분을 놓치시면 올해 최대 실수입니다.”',
  },
}

// 취미·가치관은 자유 입력이 기본, 아래는 무엇을 적을지 떠올리게 돕는 예시 (누르면 그대로 추가)
export const HOBBY_EXAMPLES = ['러닝', '영화', '맛집 탐방', '카공', '여행', '게임', '독서', '전시', '요리', '반려동물']
export const HOBBY_PLACEHOLDER = '예: 한강 러닝, 넷플릭스 정주행, 재즈 LP 수집'
export const VALUE_EXAMPLES = ['솔직함', '유머', '배려', '성실함', '대화가 잘 통함', '취향 존중', '혼자만의 시간', '성장']
export const VALUE_PLACEHOLDER = '예: 약속을 잘 지키는 것, 연락은 꾸준히'

// 자기소개: 무엇을 쓰면 되는지 보여 주는 한두 줄 예시 (입력 칸에 자동으로 들어가지는 않음)
export const INTRO_PROMPTS = ['주말을 보내는 방법', '요즘 빠져 있는 것', '친구들이 말하는 내 성격']
export const INTRO_EXAMPLES = [
  '평일엔 야근 많은 개발자, 주말엔 한강에서 10km 뛰는 사람입니다. 뛰고 나서 먹는 국밥을 제일 좋아해요.',
  '처음엔 낯을 가리지만 친해지면 말이 많아져요. 요즘은 동네 맛집 지도를 만드는 데 빠져 있습니다.',
]

// 참고 자료: 무엇을 올리면 되는지
export const DOCUMENT_EXAMPLES = [
  { title: '포트폴리오 · 이력서', desc: '어떤 일을 해 왔는지', ext: 'PDF' },
  { title: '블로그 · 브런치 글', desc: '평소 생각과 말투', ext: 'TXT · MD' },
  { title: '자기소개 글 · 일기', desc: '취향과 성격이 드러나는 글', ext: 'PDF · TXT' },
]

/**
 * 가능한 일정: 12월 달력에서 날짜를 고르고 낮·저녁을 정함
 * - 저장 값은 백엔드·주민 데이터와 같은 표기('12/24 저녁', 요일 없음)여야 일정 겹침 계산이 맞음
 */
export const SEASON = { year: 2026, month: 12, days: 31 }
export const SLOT_TIMES = ['낮', '저녁'] as const
export type SlotTime = (typeof SLOT_TIMES)[number]
export const MAX_SLOTS = 20
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
export const DAY_NOTES: Record<number, string> = { 24: '이브', 25: '성탄절', 31: '연말' }

export const slotOf = (day: number, time: SlotTime) => `${SEASON.month}/${day} ${time}`
export const weekdayOf = (day: number) => WEEKDAYS[new Date(SEASON.year, SEASON.month - 1, day).getDay()]

/** '12/24 저녁' → { day: 24, time: '저녁' } (달력이 모르는 표기는 null) */
export function parseSlot(slot: string): { day: number; time: SlotTime } | null {
  const m = /^(\d{1,2})\/(\d{1,2})\s+(낮|저녁)$/.exec(slot.trim())
  if (!m || Number(m[1]) !== SEASON.month) return null
  const day = Number(m[2])
  return day >= 1 && day <= SEASON.days ? { day, time: m[3] as SlotTime } : null
}

export function sortSlots(slots: string[]): string[] {
  const key = (slot: string) => {
    const parsed = parseSlot(slot)
    return parsed ? parsed.day * 2 + (parsed.time === '낮' ? 0 : 1) : 999
  }
  return [...new Set(slots)].sort((a, b) => key(a) - key(b))
}

/** '12/24 저녁' → '12/24(목) 저녁' */
export function slotLabel(slot: string): string {
  const parsed = parseSlot(slot)
  return parsed ? `${SEASON.month}/${parsed.day}(${weekdayOf(parsed.day)}) ${parsed.time}` : slot
}

export const TALK_STYLE_OPTIONS = [
  '주도하는 편',
  '들어주는 편',
  '티키타카 선호',
  '천천히 친해지는 편',
  '한 주제 딥다이브',
]
// MBTI: 네 쌍에서 하나씩 고름
export const MBTI_PAIRS: { key: string; options: [{ letter: string; label: string }, { letter: string; label: string }] }[] = [
  { key: '에너지', options: [{ letter: 'E', label: '외향' }, { letter: 'I', label: '내향' }] },
  { key: '인식', options: [{ letter: 'S', label: '감각' }, { letter: 'N', label: '직관' }] },
  { key: '판단', options: [{ letter: 'T', label: '사고' }, { letter: 'F', label: '감정' }] },
  { key: '생활', options: [{ letter: 'J', label: '계획' }, { letter: 'P', label: '즉흥' }] },
]
// 자기소개서 이름 예시
export const CARD_TITLE_EXAMPLES = ['러닝 모임용', '보드게임 모임용', '전시 메이트용', '맛집 탐방용']
export const MAX_CARDS = 6
/** 공통 자료 · 소개서 한 장에 올릴 수 있는 자료 수 (백엔드 routers/me.py와 같은 값) */
export const MAX_DOCUMENTS = 8
export const MAX_CARD_DOCUMENTS = 3
export const REGION_CHIPS = ['서울', '경기', '인천', '부산', '대구', '대전', '광주', '그 외']

export const GENDER_LABEL = { male: '남성', female: '여성', other: '기타' } as const
export const SEEKING_LABEL = { male: '남성', female: '여성', any: '상관없음' } as const

// 마을에서 루돌프들이 중얼거리는 말
export const VILLAGE_MUTTERS = [
  '주인님 자랑 중…',
  '이상형 수소문 중',
  '명함 돌리는 중',
  '야근 수당은요?',
  '캐럴 듣는 중 ♪',
  '소개팅 대리 출석',
  '주인님 TMI 정리 중',
  '코가 시렵네요',
  '오늘도 영업 뜁니다',
  '보고서 쓰는 중',
  '퇴근… 하고 싶다',
  '좋은 분 어디 없나',
]

// 모임 분류별 3D 아이콘 (public/assets)
const CATEGORY_ICON: Record<string, string> = {
  영화: 'i-popcorn', 운동: 'i-sneaker', 음악: 'i-sax', 게임: 'i-sparkle', 요리: 'i-mugs',
  스터디: 'i-laptop', 파티: 'i-heart-gift', 맛집: 'i-mugs', 전시: 'i-calendar', 기타: 'i-letter',
}
export const categoryIcon = (category: string) => CATEGORY_ICON[category] ?? 'i-letter'
