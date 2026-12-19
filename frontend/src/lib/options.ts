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

export const HOBBY_CHIPS = [
  '카공', '힙합', '영화', '러닝', '헬스', '전시', '맛집 탐방', '요리', '독서', '게임',
  '여행', '사진', '보드게임', '등산', '클라이밍', '재즈', '콘서트', '드라마 정주행', '반려동물', '와인',
]
export const VALUE_CHIPS = [
  '솔직함', '유머', '성실함', '배려', '자기계발', '워라밸', '안정감', '도전', '대화가 잘 통함', '취향 존중',
  '연락은 꾸준히', '혼자만의 시간', '가족', '성장',
]
/** value는 백엔드·주민 데이터와 같은 표기(요일 없음)여야 일정 겹침 계산이 맞습니다. */
export const AVAILABILITY_CHIPS = [
  { value: '12/24 낮', label: '12/24(목) 낮' },
  { value: '12/24 저녁', label: '12/24(목) 저녁' },
  { value: '12/25 낮', label: '12/25(금) 낮' },
  { value: '12/25 저녁', label: '12/25(금) 저녁' },
  { value: '12/26 낮', label: '12/26(토) 낮' },
  { value: '12/26 저녁', label: '12/26(토) 저녁' },
]
export const BUDGET_OPTIONS = ['3만원 이하', '3~5만원', '5~10만원', '10만원 이상', '상관없음']
export const TALK_STYLE_OPTIONS = [
  '주도하는 편',
  '들어주는 편',
  '티키타카 선호',
  '천천히 친해지는 편',
  '한 주제 딥다이브',
]
export const MBTI_OPTIONS = [
  'ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ',
]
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
