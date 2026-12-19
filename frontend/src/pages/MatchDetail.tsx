import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Camera, Check, ChevronDown, Copy, DoorOpen, Lock, LockOpen, LogOut, Mail, Send, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { ChatMessage, MatchDetail as MatchDetailType } from '../lib/api'
import { useAuth } from '../lib/auth'
import Modal from '../components/Modal'
import Portrait from '../components/Portrait'
import Report, { Confetti, formatDate, formatTime, Transcript } from '../components/Report'
import Rudolph from '../components/Rudolph'
import { Button, cx, ErrorNote, Pill, Spinner, submitOnEnter, TypingDots } from '../components/ui'

export default function MatchDetail() {
  const { id = '' } = useParams()
  const { me } = useAuth()
  const qc = useQueryClient()
  const [params] = useSearchParams()
  const [showTranscript, setShowTranscript] = useState(false)
  const [mailOpen, setMailOpen] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [confirmDecline, setConfirmDecline] = useState(false)
  const [contact, setContact] = useState<string | null>(null)
  // 알림 등으로 다른 매칭에 들어오면 같은 화면이 재사용됨 → 거절 확인·입력 중이던 연락처 초기화
  useEffect(() => {
    setConfirmDecline(false)
    setContact(null)
  }, [id])

  const query = useQuery({
    queryKey: ['match', id],
    queryFn: () => api.match(id),
    // - 상대 결재를 기다리는 동안은 자주 확인
    // - 연결된 뒤에는 상대가 대화방을 나갔는지 가끔 확인
    refetchInterval: (q) => (q.state.data?.status === 'pending' ? 3000 : q.state.data?.status === 'connected' ? 8000 : false),
  })
  const match = query.data

  const decide = useMutation({
    mutationFn: ({ decision, contact }: { decision: 'accepted' | 'declined'; contact?: string }) => api.decide(id, decision, contact),
    onSuccess: (data) => {
      qc.setQueryData(['match', id], data)
      qc.invalidateQueries({ queryKey: ['matches'] })
      // 수락하며 적은 연락처가 내 정보에도 저장됨
      qc.invalidateQueries({ queryKey: ['me'] })
    },
  })

  // 연결되는 순간 색종이
  const prev = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (match?.status === 'connected' && prev.current && prev.current !== 'connected') {
      prev.current = match.status
      setCelebrate(true)
      // 연락처 카드는 맨 위에 생기므로 그쪽으로 스크롤
      window.scrollTo({ top: 0, behavior: 'smooth' })
      const t = window.setTimeout(() => setCelebrate(false), 5200)
      return () => window.clearTimeout(t)
    }
    prev.current = match?.status
  }, [match?.status])

  if (query.isError) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <ErrorNote>{query.error instanceof ApiError ? query.error.message : '매칭 정보를 불러오지 못했습니다.'}</ErrorNote>
        <Link to="/matches" className="mt-5 inline-block">
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />}>
            매칭함으로
          </Button>
        </Link>
      </div>
    )
  }
  if (!match || !me) return <Spinner label="서류를 꺼내 오는 중…" />

  const from = params.get('from')
  const connected = match.status === 'connected'
  const declined = match.status === 'declined'
  const ended = match.status === 'ended'
  /** 종료된 매칭: 거절했거나, 연결된 뒤 누군가 대화방을 나간 것 */
  const closed = declined || ended

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {celebrate && <Confetti />}

      <Link to="/matches" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 매칭함
      </Link>

      {from === 'mail' && match.status === 'pending' && (
        <p className="rounded-2xl border border-primary/40 bg-brand-tint px-4 py-3 text-sm leading-relaxed text-foreground">
          메일 링크로 들어오셨습니다. 두 비서의 대화록을 확인하고 결재해 주세요. 사진과 연락처는 두 분이 모두 수락한 뒤에 공개됩니다.
        </p>
      )}

      {/* ── 대화방 종료 안내 ─────────────────────────── */}
      {ended && <EndedNotice match={match} />}

      {/* ── 연결 완료: 연락처 공개 ───────────────────── */}
      {connected && <Connected match={match} />}

      {/* ── 상대 주인님: 사진은 두 분이 모두 수락한 뒤에만 공개 ── */}
      {!closed && <PartnerCard match={match} />}

      {/* ── 보고서 + 결재 ───────────────────────────── */}
      <Report
        meeting={match.meeting}
        approvals={[
          { label: '담당 비서', state: 'done' },
          { label: `${match.me.nickname}`, state: match.my_decision },
          { label: `${match.partner.nickname}`, state: match.partner_decision },
        ]}
      >
        {declined ? (
          <p className="text-[14px] leading-relaxed text-muted-foreground">
            이 건은 정중히 종료되었습니다. 루돌프가 다음 인연을 찾아오겠습니다.
          </p>
        ) : ended ? (
          <p className="text-[14px] leading-relaxed text-muted-foreground">
            {match.ended_by_me ? '주인님이 대화방을 나가셔서' : `${match.partner.nickname}님이 대화방을 나가셔서`} 이 건은 종료되었습니다. 보고서와 대화록은
            기록으로 남겨 둡니다.
          </p>
        ) : connected ? (
          <p className="text-[14px] leading-relaxed text-foreground">
            <b>양쪽 결재 완료.</b> 여기서부터는 주인님들이 직접 이어 가실 차례입니다. 루돌프는 이만 퇴근하겠습니다.
          </p>
        ) : match.my_decision === 'pending' && confirmDecline ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-[14px] leading-relaxed text-foreground">
              <b>정말 거절하시겠습니까?</b>
              <br />
              거절하면 되돌릴 수 없습니다. {match.partner.nickname}님께는 '정중히 사양하셨다'는 알림만 가고, 사진·대화는 열리지 않습니다.
            </p>
            <div className="flex items-center gap-2.5">
              <Button variant="paper" onClick={() => setConfirmDecline(false)} disabled={decide.isPending}>
                돌아가기
              </Button>
              <Button variant="danger" onClick={() => decide.mutate({ decision: 'declined' })} loading={decide.isPending} icon={<X className="size-4" />}>
                거절 확정
              </Button>
            </div>
          </div>
        ) : match.my_decision === 'pending' ? (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 flex-1 basis-72">
              <p className="text-[14px] leading-relaxed text-foreground">
                <b>{match.me.nickname} 주인님, 결재 부탁드립니다.</b>
                <br />
                두 분이 모두 수락해야 사진·연락처·대화가 열립니다. 한쪽만 수락해서는 공개되지 않습니다.
              </p>
              <label className="mt-3 block">
                <span className="text-[12px] font-bold text-muted-foreground">
                  {match.my_contact ? '수락하면 이 연락처가 상대에게 공개됩니다 (고칠 수 있어요)' : '상대에게 공개할 연락처 (수락할 때 필요)'}
                </span>
                <input
                  value={contact ?? match.my_contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="카카오톡 ID, 인스타그램, 전화번호 중 편한 것"
                  maxLength={80}
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3.5 text-[14.5px] text-foreground placeholder:text-subtle focus:border-primary focus:outline-none"
                />
              </label>
            </div>
            <div className="flex items-center gap-2.5">
              <Button variant="danger" onClick={() => setConfirmDecline(true)} disabled={decide.isPending} icon={<X className="size-4" />}>
                정중히 거절
              </Button>
              <Button
                size="lg"
                onClick={() => decide.mutate({ decision: 'accepted', contact: (contact ?? match.my_contact).trim() })}
                disabled={!(contact ?? match.my_contact).trim()}
                loading={decide.isPending}
                icon={<Check className="size-5" />}
              >
                수락하기
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-[14px] text-foreground">
            <span className="flex items-center gap-2 font-semibold">
              <span className="text-primary">
                <TypingDots />
              </span>
              {match.partner.nickname}님의 결재를 기다리는 중입니다
            </span>
            <span className="text-muted-foreground">
              {match.partner.is_demo
                ? '데모 주민은 AI가 주인 대신 보고서를 읽고 결재합니다. 잠시만 기다려 주세요.'
                : '상대도 수락해야 사진·연락처·대화가 열립니다.'}
            </span>
          </div>
        )}
        {decide.isError && (
          <div className="mt-3">
            <ErrorNote>{decide.error instanceof ApiError ? decide.error.message : '결재에 실패했습니다.'}</ErrorNote>
          </div>
        )}
      </Report>

      {/* ── 메일 발송 상태 ───────────────────────────── */}
      {match.email && (
        <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <p className="flex min-w-0 items-center gap-2.5 text-[13.5px] text-muted-foreground">
            <Mail className="size-4 shrink-0 text-brand-ink" />
            <span className="min-w-0">
              {match.email.status === 'sent' ? (
                <>
                  대화록 전문을 <b className="font-semibold text-foreground">{match.email.to}</b> 로 보냈습니다.
                </>
              ) : match.email.status === 'preview' ? (
                <>메일 서버(Gmail SMTP)가 아직 연결되지 않아 발송하지 않고 미리보기로 보관했습니다.</>
              ) : match.email.status === 'failed' ? (
                <>메일 발송에 실패했습니다. 미리보기로 내용을 확인할 수 있습니다.</>
              ) : (
                <>이 계정으로는 메일을 보내지 않았습니다.</>
              )}
            </span>
          </p>
          <Button variant="ghost" size="sm" onClick={() => setMailOpen(true)}>
            메일 미리보기
          </Button>
        </div>
      )}

      {/* ── 대화록 ───────────────────────────────────── */}
      <section className="glass overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => setShowTranscript((v) => !v)}
          aria-expanded={showTranscript}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
        >
          <span>
            <span className="label-mono text-brand-ink">Transcript</span>
            <span className="mt-1 block text-[15px] font-bold text-foreground">
              두 비서의 대화록 전문 <span className="font-normal text-subtle">· {match.meeting.messages.length}마디</span>
            </span>
          </span>
          <ChevronDown className={cx('size-5 text-muted-foreground transition-transform', showTranscript && 'rotate-180')} />
        </button>
        {showTranscript && (
          <div className="border-t border-border px-4 py-5 sm:px-5">
            <Transcript meeting={match.meeting} tone="dark" />
          </div>
        )}
      </section>

      {/* ── 주인님 채팅 ──────────────────────────────── */}
      {connected ? <OwnerChat match={match} myId={me.id} /> : !closed && <ChatLocked nickname={match.partner.nickname} />}

      {mailOpen && <MailPreview matchRoom={match.room_no} onClose={() => setMailOpen(false)} />}
    </div>
  )
}

/* ── 대화방 종료 안내 ───────────────────────────────── */
function EndedNotice({ match }: { match: MatchDetailType }) {
  return (
    <section className="glass flex items-start gap-4 rounded-2xl px-5 py-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-cream text-muted-foreground">
        <DoorOpen className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="label-mono text-subtle">종료된 매칭</p>
        <p className="mt-1 text-[16px] font-bold text-foreground">
          {match.ended_by_me ? '대화방을 나왔습니다' : `${match.partner.nickname}님이 대화방을 나갔습니다`}
          {match.ended_at && <span className="ml-2 text-[12.5px] font-normal text-subtle">{formatDate(match.ended_at)}</span>}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          서로의 사진·연락처·대화는 두 분 모두에게 다시 잠겼습니다. 보고서와 두 비서의 대화록은 계속 볼 수 있습니다.
        </p>
      </div>
    </section>
  )
}

/* ── 상대 주인님 카드 (사진은 두 분이 모두 수락한 뒤에만) ── */
function PartnerCard({ match }: { match: MatchDetailType }) {
  const p = match.partner
  const connected = match.status === 'connected'
  const facts = [p.job, p.region, p.age ? `${p.age}세` : '', p.mbti].filter(Boolean).join(' · ')
  const illustrated = connected && !match.partner_photo_url
  return (
    <section className="glass relative overflow-clip rounded-2xl px-5 py-7 sm:px-8 sm:py-8">
      <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 size-72 rounded-full bg-brand-tint blur-3xl" />
      <div className="relative flex flex-col items-center gap-7 sm:flex-row sm:items-center sm:gap-10">
        {/* 폴라로이드 */}
        <div className="relative shrink-0">
          <span aria-hidden className="absolute -top-3 left-1/2 z-10 h-6 w-20 -translate-x-1/2 -rotate-3 rounded-[3px] bg-brand-tint shadow-sm" />
          <figure className="-rotate-2 animate-pop rounded-[6px] bg-surface p-2.5 pb-3">
            <div className="h-[232px] w-[186px] overflow-hidden rounded-[3px] bg-cream">
              {connected ? (
                <Portrait url={match.partner_photo_url} seed={p.user_id} gender={match.partner_gender} name={p.nickname} />
              ) : (
                <div
                  role="img"
                  aria-label="사진은 두 분이 모두 수락한 뒤에 공개됩니다"
                  className="flex size-full flex-col items-center justify-center gap-3 px-4 text-center"
                  style={{ background: 'repeating-linear-gradient(135deg,#e9dfca 0 10px,#efe6d3 10px 20px)' }}
                >
                  <span className="flex size-14 items-center justify-center rounded-full bg-surface text-primary">
                    <Lock className="size-6" />
                  </span>
                  <span className="text-[12.5px] font-bold leading-snug text-foreground">
                    두 분이 모두 수락하면
                    <br />
                    사진이 공개됩니다
                  </span>
                </div>
              )}
            </div>
            <figcaption className="mt-2.5 flex items-baseline gap-2 px-0.5 text-foreground">
              <span className="font-serif text-[14px] font-bold">{p.nickname}</span>
              <span className="tabular-nums text-[9.5px] text-muted-foreground">ROOM {String(match.room_no).padStart(2, '0')}</span>
            </figcaption>
          </figure>
          <span className="absolute -bottom-3 -right-5 flex size-[58px] items-end justify-center overflow-hidden rounded-2xl bg-cream ring-4 ring-surface" title={p.rudolph_name}>
            <Rudolph style={p.style} size={54} glow={false} />
          </span>
        </div>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="label-mono text-brand-ink">{connected ? '상대 주인님 · 사진 공개됨' : '상대 주인님 · 사진은 수락 후 공개'}</p>
          <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-[32px]">{p.nickname}님</h1>
          {facts && <p className="mt-1.5 text-[14px] text-muted-foreground">{facts}</p>}
          {p.one_liner && (
            <p className="text-balance-ko mt-3.5 text-[15.5px] leading-relaxed text-foreground">
              “{p.one_liner}”
              <span className="ml-1.5 whitespace-nowrap font-sans text-[12px] text-subtle">— {p.rudolph_name}</span>
            </p>
          )}

          <ul className="mt-5 space-y-2 text-left text-[13px]">
            <li className="flex items-start gap-2.5 rounded-xl border border-border bg-muted px-3 py-2 text-muted-foreground">
              {connected ? <Camera className="mt-0.5 size-4 shrink-0 text-success" /> : <Lock className="mt-0.5 size-4 shrink-0 text-brand-ink" />}
              <span>
                <b className="font-semibold text-foreground">{connected ? '사진 공개됨' : '사진은 아직 잠겨 있습니다'}</b> ·{' '}
                {connected ? `내 사진도 ${p.nickname}님에게 보입니다` : `내 사진도 ${p.nickname}님에게 아직 보이지 않습니다`}
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-border bg-muted px-3 py-2 text-muted-foreground">
              {connected ? <LockOpen className="mt-0.5 size-4 shrink-0 text-success" /> : <Lock className="mt-0.5 size-4 shrink-0 text-brand-ink" />}
              <span>
                <b className="font-semibold text-foreground">{connected ? '연락처 공개됨' : '연락처와 대화도 잠겨 있습니다'}</b> ·{' '}
                {connected ? '위 카드에서 확인하세요' : '두 분이 모두 수락하면 사진과 함께 서로에게 열립니다'}
              </span>
            </li>
          </ul>
          {illustrated && (
            <p className="mt-3 text-left text-[11.5px] leading-relaxed text-subtle">
              데모 주민은 실제 사람이 아니어서 사진 대신 일러스트가 표시됩니다. 실제 가입자끼리는 올린 사진이 보입니다.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

/* ── 연락처 공개 카드 ───────────────────────────────── */
function Connected({ match }: { match: MatchDetailType }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (!match.partner_contact) return
    try {
      await navigator.clipboard.writeText(match.partner_contact)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* 클립보드 권한이 없으면 무시 */
    }
  }
  return (
    <section
      className="relative animate-rise overflow-hidden rounded-2xl border border-primary/40 p-6 sm:p-8"
      style={{ background: 'radial-gradient(600px 300px at 20% 0%, rgba(244,193,82,.28), transparent 60%), linear-gradient(135deg,#7c1d1f,#1a2b49 55%,#124a39)' }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex shrink-0 -space-x-5">
          <span className="flex size-20 items-end justify-center overflow-hidden rounded-2xl bg-cream ring-4 ring-border">
            <Rudolph style={match.me.style} size={78} />
          </span>
          <span className="flex size-20 items-end justify-center overflow-hidden rounded-2xl bg-cream ring-4 ring-border">
            <Rudolph style={match.partner.style} size={78} />
          </span>
        </div>
        <div className="min-w-0 sm:flex-1">
          <p className="label-mono text-brand-ink">Connected · 사진 · 연락처 공개</p>
          <h1 className="text-balance-ko mt-2 text-[28px] leading-tight text-foreground sm:text-[36px]">
            메리 크리스마스,
            <br className="sm:hidden" /> 이제 직접 연락하세요
          </h1>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4 text-foreground">
          <p className="text-[12px] font-semibold text-muted-foreground">{match.partner.nickname}님의 연락처</p>
          <p className="mt-1.5 break-all text-lg font-bold">{match.partner_contact}</p>
          <button type="button" onClick={copy} className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary hover:underline">
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? '복사했습니다' : '복사하기'}
          </button>
        </div>
        <div className="rounded-2xl border border-border bg-muted p-4">
          <p className="text-[12px] font-semibold text-muted-foreground">상대에게 공개된 내 연락처</p>
          <p className="mt-1.5 break-all text-lg font-bold text-foreground">{match.my_contact}</p>
          <p className="mt-3 text-[12.5px] text-subtle">먼저 인사를 건네 보세요. 루돌프가 이미 분위기는 만들어 놨습니다.</p>
        </div>
      </div>
    </section>
  )
}

/* ── 주인님끼리 채팅 ────────────────────────────────── */
/* ── 수락 전: 주인끼리의 대화는 연락처와 함께 잠금 ─────────── */
function ChatLocked({ nickname }: { nickname: string }) {
  return (
    <section className="glass flex items-center gap-4 rounded-2xl px-5 py-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-cream text-brand-ink">
        <Lock className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-bold text-foreground">{nickname}님과의 대화는 아직 잠겨 있습니다</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-subtle">
          두 분이 모두 수락하면 사진·연락처와 함께 여기에 대화창이 열립니다.
        </p>
      </div>
    </section>
  )
}

function OwnerChat({ match, myId }: { match: MatchDetailType; myId: string }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [partnerTyping, setPartnerTyping] = useState(false)
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  // 대화방 나가기: 사진·연락처·대화가 두 사람 모두에게 다시 잠김 (되돌릴 수 없음)
  const leave = useMutation({
    mutationFn: () => api.leaveMatch(match.id),
    onSuccess: (data) => {
      setLeaving(false)
      qc.setQueryData(['match', match.id], data)
      qc.invalidateQueries({ queryKey: ['matches'] })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
  })

  const chat = useQuery({
    queryKey: ['chat', match.id],
    queryFn: () => api.chat(match.id),
    initialData: match.chat,
    refetchInterval: 3500,
  })
  const messages: ChatMessage[] = chat.data ?? []

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, partnerTyping])

  const send = async (e: FormEvent) => {
    e.preventDefault()
    const content = text.trim()
    if (!content) return
    setText('')
    setError('')
    try {
      qc.setQueryData(['chat', match.id], await api.sendChat(match.id, content))
      if (match.partner.is_demo) {
        // 데모 주민은 AI가 주인 역할을 연기해 답장
        setPartnerTyping(true)
        try {
          qc.setQueryData(['chat', match.id], await api.demoReply(match.id))
        } finally {
          setPartnerTyping(false)
        }
      }
    } catch (err) {
      setText(content)
      setError(err instanceof ApiError ? err.message : '메시지를 보내지 못했습니다.')
    }
  }

  return (
    <section className="glass overflow-hidden rounded-2xl">
      <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-11 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-cream">
            <Rudolph style={match.partner.style} size={42} glow={false} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold text-foreground">{match.partner.nickname}님과의 대화</p>
            <p className="text-[12px] text-subtle">여기서부터는 비서 없이, 주인님끼리 직접</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {match.partner.is_demo && (
            <span className="hidden sm:inline-flex">
              <Pill tone="gold">데모 주민 · AI가 연기 중</Pill>
            </span>
          )}
          <Button variant="ghost" size="sm" icon={<LogOut className="size-3.5" />} onClick={() => setLeaving(true)}>
            대화방 나가기
          </Button>
        </div>
      </header>

      <div ref={scroller} className="h-80 space-y-2.5 overflow-y-auto px-4 py-4 sm:px-5">
        {messages.length === 0 && (
          <p className="mx-auto mt-8 max-w-xs text-center text-[13px] leading-relaxed text-subtle">
            루돌프들이 이미 어색함은 다 깨 놨습니다.
            <br />“안녕하세요, 저희 비서가 실례가 많았죠?” 정도면 충분합니다.
          </p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === myId
          return (
            <div key={m.id} className={cx('flex animate-rise items-end gap-2', mine && 'flex-row-reverse')}>
              <p
                className={cx(
                  'max-w-[78%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-relaxed',
                  mine ? 'rounded-br-md bg-foreground text-white' : 'rounded-bl-md border border-border bg-muted text-foreground',
                )}
              >
                {m.content}
              </p>
              <span className="pb-0.5 tabular-nums text-[10px] text-subtle">{formatTime(m.created_at)}</span>
            </div>
          )
        })}
        {partnerTyping && (
          <div className="flex animate-rise">
            <p className="rounded-2xl rounded-bl-md border border-border bg-muted px-4 py-3 text-foreground">
              <TypingDots />
            </p>
          </div>
        )}
      </div>

      <form onSubmit={send} className="flex items-end gap-2 border-t border-border bg-muted p-3">
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={submitOnEnter}
          placeholder="메시지를 입력하세요"
          maxLength={500}
          aria-label="메시지"
          className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-border bg-muted px-4 py-2.5 text-[15px] leading-6 text-foreground placeholder:text-subtle focus:border-primary/40 focus:outline-none"
        />
        <Button type="submit" disabled={!text.trim()} aria-label="보내기" className="w-11 shrink-0 px-0">
          <Send className="size-4" />
        </Button>
      </form>
      {error && (
        <div className="px-3 pb-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {leaving && (
        <Modal label="대화방 나가기" onClose={() => setLeaving(false)} dismissable={!leave.isPending} className="sm:max-w-[440px]">
          <div className="px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-7">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-tint text-brand-ink">
              <LogOut className="size-5" />
            </span>
            <h2 className="mt-4 text-[20px] font-bold tracking-tight text-foreground">{match.partner.nickname}님과의 대화방을 나갈까요?</h2>
            <ul className="mt-3 space-y-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
              <li>· 이 매칭은 종료되고, 매칭함의 ‘종료’로 옮겨집니다.</li>
              <li>· 서로의 사진·연락처·대화가 두 분 모두에게 다시 잠깁니다.</li>
              <li>· {match.partner.nickname}님에게는 대화방이 닫혔다는 알림만 갑니다.</li>
              <li className="font-semibold text-foreground">· 나간 뒤에는 되돌릴 수 없습니다.</li>
            </ul>
            {leave.isError && (
              <div className="mt-4">
                <ErrorNote>{leave.error instanceof ApiError ? leave.error.message : '대화방을 나가지 못했습니다.'}</ErrorNote>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2.5">
              <Button variant="ghost" onClick={() => setLeaving(false)} disabled={leave.isPending}>
                계속 대화하기
              </Button>
              <Button onClick={() => leave.mutate()} loading={leave.isPending} icon={<LogOut className="size-4" />}>
                나가기
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}

/* ── 메일 미리보기 ──────────────────────────────────── */
function MailPreview({ matchRoom, onClose }: { matchRoom: number; onClose: () => void }) {
  const outbox = useQuery({ queryKey: ['outbox'], queryFn: api.outbox })
  const room = `ROOM ${String(matchRoom).padStart(2, '0')}`
  const mail = outbox.data?.find((m) => m.subject.includes(room)) ?? outbox.data?.[0]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-muted p-3 backdrop-blur-md sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="메일 미리보기"
        className="flex h-[88dvh] w-full max-w-2xl animate-pop flex-col overflow-hidden rounded-2xl border border-border bg-muted"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <p className="label-mono text-brand-ink">Mail preview</p>
            <p className="mt-1 truncate text-[14px] font-semibold text-foreground">{mail?.subject ?? '메일'}</p>
            {mail && <p className="truncate text-[12px] text-subtle">받는 사람: {mail.to}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-2 text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </button>
        </header>
        {outbox.isPending ? (
          <Spinner label="메일을 꺼내 오는 중…" />
        ) : mail ? (
          <iframe title="메일 미리보기" srcDoc={mail.html} sandbox="" className="min-h-0 w-full flex-1 bg-white" />
        ) : (
          <p className="p-8 text-center text-sm text-muted-foreground">보관된 메일이 없습니다.</p>
        )}
      </div>
    </div>
  )
}
