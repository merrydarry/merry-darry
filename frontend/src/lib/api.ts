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
  budget: string
  talk_style: string
}

export type Briefing = {
  one_liner: string
  selling_points: string[]
  cautions: string[]
  pitch: string
  /** 예전 형식이거나 그 뒤 프로필·자료가 바뀐 브리핑. 내용을 믿지 않고 새로 받아 온다. */
  stale: boolean
} | null

export type DocumentInfo = {
  id: string
  filename: string
  chunks: number
  chars: number
  created_at: string
}

export type Me = {
  id: string
  email: string
  nickname: string
  gender: 'male' | 'female' | 'other'
  seeking: 'male' | 'female' | 'any'
  contact: string
  onboarded: boolean
  /** 프로필 사진 (성사된 상대에게만 공개). 없으면 null */
  photo_url: string | null
  profile: Profile
  rudolph: { name: string; style: RudolphStyle; tone: Tone; briefing: Briefing }
  documents: DocumentInfo[]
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
  budget: string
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
  engine: 'claude' | 'mock'
  created_at: string
  finished_at: string | null
}

export type Decision = 'pending' | 'accepted' | 'declined'
export type Match = {
  id: string
  meeting_id: string
  room_no: number
  status: 'pending' | 'connected' | 'declined'
  me: PublicRudolph
  partner: PublicRudolph
  my_decision: Decision
  partner_decision: Decision
  score: number
  plan: Plan
  headline: string
  partner_contact: string | null
  my_contact: string
  /** 성사된 뒤에만 내려온다. 데모 주민은 null → 일러스트로 대체 */
  partner_photo_url: string | null
  my_photo_url: string | null
  partner_gender: Me['gender']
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
  host: PublicRudolph
  participants: PublicRudolph[]
  is_host: boolean
  joined: boolean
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
}
export type NotificationKind =
  | 'event_suggestion'
  | 'event_joined'
  | 'event_cancelled'
  | 'match_created'
  | 'match_connected'
  | 'match_declined'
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

  signup: (email: string, nickname: string) =>
    request<{ token: string; me: Me }>('/auth/signup', { method: 'POST', body: json({ email, nickname }) }),
  login: (email: string) =>
    request<{ token?: string; me?: Me; sent?: boolean }>('/auth/login', { method: 'POST', body: json({ email }) }),
  magic: (token: string) =>
    request<{ token: string; me: Me }>('/auth/magic', { method: 'POST', body: json({ token }) }),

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

  village: () => request<Village>('/village'),
  scout: () => request<{ meeting: Meeting; candidates: Candidate[] }>('/scout', { method: 'POST' }),

  meetings: () => request<Meeting[]>('/meetings'),
  meeting: (id: string) => request<Meeting>(`/meetings/${id}`),
  stepMeeting: (id: string) => request<Meeting>(`/meetings/${id}/step`, { method: 'POST' }),

  matches: () => request<Match[]>('/matches'),
  match: (id: string) => request<MatchDetail>(`/matches/${id}`),
  decide: (id: string, decision: 'accepted' | 'declined') =>
    request<MatchDetail>(`/matches/${id}/decision`, { method: 'POST', body: json({ decision }) }),
  decideByToken: (token: string) =>
    request<{ token: string; match_id: string; decision: string }>('/matches/decide-by-token', {
      method: 'POST',
      body: json({ token }),
    }),
  chat: (id: string) => request<ChatMessage[]>(`/matches/${id}/chat`),
  sendChat: (id: string, content: string) =>
    request<ChatMessage[]>(`/matches/${id}/chat`, { method: 'POST', body: json({ content }) }),
  demoReply: (id: string) => request<ChatMessage[]>(`/matches/${id}/chat/demo-reply`, { method: 'POST' }),

  openByToken: (token: string) =>
    request<{ token: string; match_id: string }>('/matches/open-by-token', { method: 'POST', body: json({ token }) }),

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
  joinEvent: (id: string) => request<CommunityEvent>(`/events/${id}/join`, { method: 'POST' }),
  leaveEvent: (id: string) => request<CommunityEvent>(`/events/${id}/join`, { method: 'DELETE' }),
  cancelEvent: (id: string) => request<void>(`/events/${id}`, { method: 'DELETE' }),
  scoutEvents: () => request<{ suggestions: CommunityEvent[]; created: number }>('/events/scout', { method: 'POST' }),

  notifications: () => request<NotificationList>('/notifications'),
  readNotifications: (ids?: string[]) =>
    request<NotificationList>('/notifications/read', { method: 'POST', body: json(ids ? { ids } : {}) }),
}
