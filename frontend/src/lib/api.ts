// 백엔드(FastAPI) 계약과 1:1로 맞춘 타입 + fetch 래퍼

export type Fur = 'caramel' | 'cocoa' | 'cream' | 'snow' | 'slate' | 'rose'
export type Nose = 'red' | 'gold' | 'mint' | 'pink' | 'sky' | 'violet'
export type Hat = 'none' | 'santa' | 'beanie' | 'headset' | 'crown'
export type Scarf = 'none' | 'tie' | 'red' | 'green' | 'stripe' | 'bow'
export type Acc = 'none' | 'glasses' | 'shades' | 'blush' | 'earmuffs'
export type RudolphStyle = { fur: Fur; nose: Nose; hat: Hat; scarf: Scarf; acc: Acc }
export type Tone = 'formal' | 'witty' | 'tsundere' | 'hype'

export type Profile = {
  job: string
  mbti: string
  age: number | null
  region: string
  intro: string
  hobbies: string[]
  values: string[]
  ideal_type: string
  dealbreakers: string
  christmas_wish: string
  availability: string[]
  talk_style: string
}

export type Briefing = {
  one_liner: string
  selling_points: string[]
  cautions: string[]
  pitch: string
  /** 예전 형식이거나 그 뒤 프로필·자료가 바뀐 브리핑 (내용을 믿지 않고 새로 요청) */
  stale: boolean
} | null

export type DocumentInfo = {
  id: string
  filename: string
  chunks: number
  chars: number
  created_at: string
}

/** 자기소개서 한 장 = 소개 문구 + 강조할 점(취미·가치관) + 사진 (이름·나이·직업은 모든 소개서가 공유) */
export type IntroCard = {
  id: string
  title: string
  intro: string
  hobbies: string[]
  values: string[]
  /** 온보딩 답변으로 만든 첫 소개서 (프로필의 자기소개·취미·가치관과 같은 내용, 지울 수 없음) */
  is_default: boolean
  photo_url: string | null
  /** 이 소개서만의 사진을 올렸는지 여부 (false면 기본 사진 사용) */
  own_photo: boolean
  /** 이 소개서에만 올린 자료 (기본 소개서는 공통 자료를 쓰므로 항상 빈 목록) */
  documents: DocumentInfo[]
}
export type IntroCardInput = { title: string; intro: string; hobbies: string[]; values: string[] }
/** 어떤 소개서로 다녀왔는지에 대한 기록 */
export type CardRef = { title: string }

export type Me = {
  id: string
  email: string
  nickname: string
  gender: 'male' | 'female' | 'other'
  seeking: 'male' | 'female' | 'any'
  contact: string
  onboarded: boolean
  /** 프로필 사진 = 기본 소개서의 사진 (소개팅은 둘 다 수락한 뒤, 모임은 참여한 사람끼리만 공개), 없으면 null */
  photo_url: string | null
  profile: Profile
  rudolph: { name: string; style: RudolphStyle; tone: Tone; briefing: Briefing }
  documents: DocumentInfo[]
  /** 자기소개서 (기본 소개서가 맨 앞, 채용 전에는 빈 배열) */
  cards: IntroCard[]
}

export type PublicRudolph = {
  user_id: string
  nickname: string
  rudolph_name: string
  style: RudolphStyle
  tone: Tone
  one_liner: string
  job: string
  region: string
  age: number | null
  mbti: string
  is_demo: boolean
  is_me: boolean
  status: 'idle' | 'meeting'
}

export type Source = { label: string; snippet: string }
export type MeetingMessage = {
  id: string
  seq: number
  speaker_id: string
  content: string
  sources: Source[]
  engine: 'claude' | 'mock'
  created_at: string
}
export type Verdict = {
  score: number
  verdict: 'match' | 'pass'
  headline: string
  good_points: string[]
  concerns: string[]
  report: string
}
export type Plan = {
  date: string
  time: string
  place: string
  activity: string
  note: string
} | null

export type MeetingStatus = 'running' | 'judging' | 'planning' | 'matched' | 'passed' | 'error'
export type Meeting = {
  id: string
  room_no: number
  status: MeetingStatus
  a: PublicRudolph
  b: PublicRudolph
  turn: number
  max_turns: number
  similarity: number
  messages: MeetingMessage[]
  verdict_a: Verdict | null
  verdict_b: Verdict | null
  plan: Plan
  score: number | null
  match_id: string | null
  /** 내 루돌프가 이 미팅에 들고 간 자기소개서 */
  my_card: CardRef | null
  /** instant: 시연 모드로 바로 마친 미팅 */
  engine: 'claude' | 'mock' | 'instant'
  created_at: string
  finished_at: string | null
}

export type Decision = 'pending' | 'accepted' | 'declined'
export type Match = {
  id: string
  meeting_id: string
  room_no: number
  /** pending → connected | declined, connected → ended(한쪽이 대화방을 나감) */
  status: 'pending' | 'connected' | 'declined' | 'ended'
  me: PublicRudolph
  partner: PublicRudolph
  my_decision: Decision
  partner_decision: Decision
  score: number
  plan: Plan
  headline: string
  partner_contact: string | null
  my_contact: string
  /** 둘 다 수락한 뒤(connected)에만 전달됨, 데모 주민은 null → 일러스트로 대체 */
  partner_photo_url: string | null
  my_photo_url: string | null
  partner_gender: Me['gender']
  my_card: CardRef | null
  ended_by_me: boolean
  ended_at: string | null
  created_at: string
  connected_at: string | null
}
export type ChatMessage = { id: string; sender_id: string; content: string; created_at: string }
export type MatchDetail = Match & {
  meeting: Meeting
  chat: ChatMessage[]
  email: { status: 'sent' | 'preview' | 'failed' | 'skipped'; to: string } | null
}

export type Health = {
  ok: boolean
  llm: 'claude' | 'mock'
  model: string
  embeddings: 'voyage' | 'local'
  smtp: boolean
  /** 서버에 구글 OAuth 클라이언트 ID가 등록되어 있는지 */
  google_login: boolean
  residents: number
}
export type Village = {
  residents: PublicRudolph[]
  stats: { residents: number; meetings: number; matches: number }
}
export type Candidate = { rudolph: PublicRudolph; similarity: number }
export type OutboxMail = {
  id: string
  to: string
  subject: string
  status: 'sent' | 'preview' | 'failed' | 'skipped'
  created_at: string
  html: string
}

// ── 내 루돌프와 대화 (HITL 수정) ───────────────────────────
export type ProposalChange = { field: string; label: string; before: string; after: string }
export type Proposal = {
  id: string
  status: 'pending' | 'approved' | 'rejected' | 'expired'
  summary: string
  changes: ProposalChange[]
}
export type AssistantMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
  engine: 'claude' | 'mock' | null
  proposal: Proposal | null
}
export type AssistantStats = {
  explored: number
  meetings: number
  matched: number
  passed: number
  pending: number
  connected: number
  suggestions: number
}
export type AssistantState = { messages: AssistantMessage[]; stats: AssistantStats; suggestions?: string[] }

// ── 커뮤니티 · 알림 ────────────────────────────────────────
export type EventStatus = 'open' | 'full' | 'ended' | 'cancelled'
/** 모임 참가자: card는 보는 사람이 그 모임에 참여했을 때만 전달 (그 참가자가 고른 소개서의 사진과 소개) */
export type EventPerson = PublicRudolph & {
  card: { intro: string; hobbies: string[]; values: string[]; photo_url: string | null } | null
}
export type EventChatMessage = {
  id: string
  sender_id: string
  nickname: string
  style: RudolphStyle | null
  is_host: boolean
  content: string
  created_at: string
}
/** 모임 채팅방: 참가자(호스트 포함)만, 취소된 모임은 읽기만 */
export type EventChat = { messages: EventChatMessage[]; read_only: boolean }
export type CommunityEvent = {
  id: string
  title: string
  description: string
  category: string
  tags: string[]
  date: string
  time: string
  place: string
  capacity: number
  joined_count: number
  host: EventPerson
  participants: EventPerson[]
  is_host: boolean
  joined: boolean
  /** 내가 이 모임에 들고 온 소개서 */
  my_card: { id: string; title: string; is_default: boolean } | null
  /** 루돌프가 이 모임에 추천하는 소개서 (열려 있는 모임에만) */
  card_pick: { card_id: string; title: string; reason: string } | null
  status: EventStatus
  /** 내 루돌프가 이 모임을 제안했을 때만 */
  suggestion: { reason: string; score: number } | null
  created_at: string
}
export type EventInput = {
  title: string
  description: string
  category: string
  tags: string[]
  date: string
  time: string
  place: string
  capacity: number
  card_id?: string
}
export type NotificationKind =
  | 'event_suggestion'
  | 'event_joined'
  | 'event_cancelled'
  | 'match_created'
  | 'match_connected'
  | 'match_declined'
  | 'match_ended'
export type Notification = {
  id: string
  kind: NotificationKind
  title: string
  body: string
  link: string
  read: boolean
  created_at: string
  actor: PublicRudolph | null
}
export type NotificationList = { items: Notification[]; unread: number }

export type MeUpdate = {
  nickname?: string
  gender?: Me['gender']
  seeking?: Me['seeking']
  contact?: string
  profile?: Partial<Profile>
  rudolph?: { name?: string; style?: RudolphStyle; tone?: Tone }
}

// ── fetch 래퍼 ────────────────────────────────────────────
const TOKEN_KEY = 'merrydarry.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new ApiError(0, '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
  }
  if (!res.ok) {
    let message = `요청에 실패했습니다 (${res.status})`
    try {
      const data = await res.json()
      if (typeof data?.detail === 'string') message = data.detail
      else if (Array.isArray(data?.detail) && data.detail[0]?.msg) message = data.detail[0].msg
    } catch {
      /* 본문이 JSON이 아니면 기본 메시지 사용 */
    }
    throw new ApiError(res.status, message)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  health: () => request<Health>('/health'),

  /** 구글 로그인 버튼을 그릴 때 쓰는 공개 설정 */
  authConfig: () => request<{ google_client_id: string }>('/auth/config'),
  /** 구글 ID 토큰으로 로그인 (처음 온 계정이면 가입) */
  googleLogin: (credential: string) =>
    request<{ token: string; me: Me; created: boolean }>('/auth/google', { method: 'POST', body: json({ credential }) }),

  me: () => request<Me>('/me'),
  updateMe: (body: MeUpdate) => request<Me>('/me', { method: 'PUT', body: json(body) }),
  uploadDocument: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Me>('/me/documents', { method: 'POST', body: form })
  },
  deleteDocument: (id: string) => request<Me>(`/me/documents/${id}`, { method: 'DELETE' }),
  uploadPhoto: (file: Blob, filename = 'photo.jpg') => {
    const form = new FormData()
    form.append('file', file, filename)
    return request<Me>('/me/photo', { method: 'POST', body: form })
  },
  briefing: () => request<Me>('/me/briefing', { method: 'POST' }),

  createCard: (body: IntroCardInput) => request<Me>('/me/cards', { method: 'POST', body: json(body) }),
  updateCard: (id: string, body: Partial<IntroCardInput>) =>
    request<Me>(`/me/cards/${id}`, { method: 'PUT', body: json(body) }),
  deleteCard: (id: string) => request<Me>(`/me/cards/${id}`, { method: 'DELETE' }),
  uploadCardPhoto: (id: string, file: Blob, filename = 'photo.jpg') => {
    const form = new FormData()
    form.append('file', file, filename)
    return request<Me>(`/me/cards/${id}/photo`, { method: 'POST', body: form })
  },
  deleteCardPhoto: (id: string) => request<Me>(`/me/cards/${id}/photo`, { method: 'DELETE' }),
  /** 소개서 한 장에만 쓰는 자료 (지울 때는 deleteDocument) */
  uploadCardDocument: (id: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Me>(`/me/cards/${id}/documents`, { method: 'POST', body: form })
  },

  village: () => request<Village>('/village'),
  /**
   * - cardId: 들려 보낼 자기소개서 (없으면 기본 소개서)
   * - instant: 시연 모드 (데모 주민과의 미팅을 바로 마치고 매칭 메일 발송)
   */
  scout: (cardId?: string, instant = false) =>
    request<{ meeting: Meeting; candidates: Candidate[] }>('/scout', {
      method: 'POST',
      body: json({ ...(cardId ? { card_id: cardId } : {}), ...(instant ? { instant: true } : {}) }),
    }),

  meetings: () => request<Meeting[]>('/meetings'),
  meeting: (id: string) => request<Meeting>(`/meetings/${id}`),
  stepMeeting: (id: string) => request<Meeting>(`/meetings/${id}/step`, { method: 'POST' }),

  matches: () => request<Match[]>('/matches'),
  match: (id: string) => request<MatchDetail>(`/matches/${id}`),
  /** 수락할 때 contact를 보내면 상대에게 공개할 연락처로 저장 (저장된 연락처가 없으면 필수) */
  decide: (id: string, decision: 'accepted' | 'declined', contact?: string) =>
    request<MatchDetail>(`/matches/${id}/decision`, { method: 'POST', body: json({ decision, contact }) }),
  chat: (id: string) => request<ChatMessage[]>(`/matches/${id}/chat`),
  sendChat: (id: string, content: string) =>
    request<ChatMessage[]>(`/matches/${id}/chat`, { method: 'POST', body: json({ content }) }),
  demoReply: (id: string) => request<ChatMessage[]>(`/matches/${id}/chat/demo-reply`, { method: 'POST' }),
  /** 대화방 나가기: 성사된 매칭 종료 (되돌릴 수 없음) */
  leaveMatch: (id: string) => request<MatchDetail>(`/matches/${id}/leave`, { method: 'POST' }),

  outbox: () => request<OutboxMail[]>('/outbox'),

  assistant: () => request<AssistantState>('/assistant'),
  askAssistant: (content: string) => request<AssistantState>('/assistant', { method: 'POST', body: json({ content }) }),
  resolveProposal: (id: string, decision: 'approve' | 'reject') =>
    request<AssistantState & { me: Me }>(`/assistant/proposals/${id}`, { method: 'POST', body: json({ decision }) }),
  resetAssistant: () => request<AssistantState>('/assistant', { method: 'DELETE' }),

  events: () => request<CommunityEvent[]>('/events'),
  event: (id: string) => request<CommunityEvent>(`/events/${id}`),
  createEvent: (body: EventInput) =>
    request<{ event: CommunityEvent; notified: number; invited: PublicRudolph[] }>('/events', { method: 'POST', body: json(body) }),
  /** cardId: 이 모임에 들고 갈 자기소개서 (이미 참여 중이면 소개서만 교체) */
  joinEvent: (id: string, cardId?: string) =>
    request<CommunityEvent>(`/events/${id}/join`, { method: 'POST', body: json(cardId ? { card_id: cardId } : {}) }),
  leaveEvent: (id: string) => request<CommunityEvent>(`/events/${id}/join`, { method: 'DELETE' }),
  cancelEvent: (id: string) => request<void>(`/events/${id}`, { method: 'DELETE' }),
  eventChat: (id: string) => request<EventChat>(`/events/${id}/chat`),
  sendEventChat: (id: string, content: string) =>
    request<EventChat>(`/events/${id}/chat`, { method: 'POST', body: json({ content }) }),
  scoutEvents: () => request<{ suggestions: CommunityEvent[]; created: number }>('/events/scout', { method: 'POST' }),

  notifications: () => request<NotificationList>('/notifications'),
  readNotifications: (ids?: string[]) =>
    request<NotificationList>('/notifications/read', { method: 'POST', body: json(ids ? { ids } : {}) }),
}
