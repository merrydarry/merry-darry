import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Camera, Check, Maximize2, Palette, PencilLine, RotateCcw, SendHorizontal, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { AssistantMessage, AssistantState, AssistantStats, Proposal } from '../lib/api'
import { useAuth } from '../lib/auth'
import { slotLabel, TONE } from '../lib/options'
import ChatLine from '../components/ChatLine'
import { IntroCardsPanel } from '../components/IntroCards'
import Modal from '../components/Modal'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import { Button, cx, ErrorNote, Img, Pill, Spinner, submitOnEnter } from '../components/ui'
import OnboardingModal from './Onboarding'

const FALLBACK_SUGGESTIONS = ['지금까지 몇 명 탐색했어?', '이 서비스 어떻게 돌아가?', '러닝 모임용 소개서 만들어줘', '사는 곳을 서울 성수로 바꿔줘']

/** 내 루돌프와 대화: 업무 현황·서비스 안내 질문, 말로 정보 수정 요청 (수정은 승인 후 반영) */
export default function MyRudolph() {
  const { me, setMe } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState('')
  const [pendingText, setPendingText] = useState<string | null>(null)
  const [error, setError] = useState('')
  /** 이 화면에서 새로 받은 답만 타자기 효과로 표시 */
  const [typingId, setTypingId] = useState<string | null>(null)
  /** 크게 띄운 수정 제안서 (채팅 안 카드는 작아서 결재는 팝업에서) */
  const [viewProposalId, setViewProposalId] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const editStep = params.get('edit')
  const editing = editStep !== null
  const closeEdit = () => {
    params.delete('edit')
    setParams(params, { replace: true })
  }

  const chat = useQuery({ queryKey: ['assistant'], queryFn: api.assistant })
  const apply = (state: AssistantState) => qc.setQueryData<AssistantState>(['assistant'], (prev) => ({ ...prev, ...state }))

  const ask = useMutation({
    mutationFn: (content: string) => api.askAssistant(content),
    onMutate: (content) => {
      setError('')
      setPendingText(content)
    },
    onSuccess: (state) => {
      apply(state)
      const last = state.messages[state.messages.length - 1]
      if (last?.role === 'assistant') setTypingId(last.id)
      if (last?.proposal?.status === 'pending') setViewProposalId(last.proposal.id)
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : '루돌프가 답하지 못했습니다. 다시 시도해 주세요.'),
    onSettled: () => setPendingText(null),
  })

  const resolve = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) => api.resolveProposal(id, decision),
    onMutate: () => setError(''),
    onSuccess: (res) => {
      apply(res)
      setMe(res.me)
      setViewProposalId(null)
      qc.invalidateQueries({ queryKey: ['village'] })
      const last = res.messages[res.messages.length - 1]
      if (last?.role === 'assistant') setTypingId(last.id)
    },
    onError: (e) => {
      setError(e instanceof ApiError ? e.message : '처리하지 못했습니다.')
      qc.invalidateQueries({ queryKey: ['assistant'] })
    },
  })

  const reset = useMutation({
    mutationFn: api.resetAssistant,
    onSuccess: (state) => {
      setTypingId(null)
      apply(state)
    },
  })

  const messages = chat.data?.messages ?? []
  const viewProposal = messages.find((m) => m.proposal?.id === viewProposalId)?.proposal ?? null
  const count = messages.length
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const stick = () => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    stick()
    const timer = window.setInterval(stick, 400)
    const stop = window.setTimeout(() => window.clearInterval(timer), 6000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stop)
    }
  }, [count, pendingText])

  if (!me) return null

  const send = (content: string) => {
    const value = content.trim()
    if (!value || ask.isPending) return
    setText('')
    ask.mutate(value)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    send(text)
  }

  const suggestions = chat.data?.suggestions?.length ? chat.data.suggestions : FALLBACK_SUGGESTIONS
  const name = me.rudolph.name

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
      {/* ── 대화 ───────────────────────────────────── */}
      <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:sticky lg:top-[88px] lg:h-[calc(100dvh-120px)] lg:min-h-[560px]">
        <header className="flex items-center gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-cream ring-1 ring-border">
            <Rudolph style={me.rudolph.style} size={46} glow={false} talking={ask.isPending} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[18px] font-semibold text-foreground">{name}</h1>
            <p className="truncate text-[12.5px] text-muted-foreground">
              {me.nickname} 주인님 전담 · {TONE[me.rudolph.tone]?.label ?? '비서'}
            </p>
          </div>
          <Pill tone="pine" dot>
            근무 중
          </Pill>
          <button
            type="button"
            onClick={() => reset.mutate()}
            disabled={reset.isPending || ask.isPending}
            title="대화 기록 지우기"
            aria-label="대화 기록 지우기"
            className="flex size-9 items-center justify-center rounded-xl text-subtle transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
          >
            <RotateCcw className="size-4" />
          </button>
        </header>

        <div ref={scroller} className="h-[54dvh] min-h-[360px] space-y-4 overflow-y-auto px-4 py-5 sm:px-5 lg:h-auto lg:min-h-0 lg:flex-1">
          {chat.isPending ? (
            <Spinner label="루돌프를 호출하는 중…" />
          ) : chat.isError ? (
            <div className="mx-auto max-w-sm pt-10">
              <ErrorNote>{chat.error instanceof ApiError ? chat.error.message : '대화를 불러오지 못했습니다.'}</ErrorNote>
            </div>
          ) : (
            <>
              <p className="mx-auto w-fit rounded-full bg-muted px-3 py-1 text-center text-[11.5px] text-subtle">
                정보 수정은 루돌프가 먼저 확인을 받고, 승인하신 뒤에만 반영합니다
              </p>
              {messages.map((m) => (
                <Line
                  key={m.id}
                  message={m}
                  rudolphName={name}
                  typeIn={m.id === typingId}
                  onTyped={() => setTypingId((id) => (id === m.id ? null : id))}
                  onOpenProposal={() => m.proposal && setViewProposalId(m.proposal.id)}
                />
              ))}
              {pendingText && (
                <>
                  <UserBubble text={pendingText} />
                  <ChatLine side="left" name={name} style={me.rudolph.style} thinking thinkingLabel="업무 기록 확인 중" />
                </>
              )}
            </>
          )}
        </div>

        <div className="border-t border-border bg-surface px-3 pb-3 pt-3 sm:px-4">
          <div className="no-scrollbar -mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                disabled={ask.isPending}
                className="press h-9 shrink-0 rounded-[10px] border border-input bg-surface px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          {error && (
            <div className="mb-2.5">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={submitOnEnter}
              placeholder={`${name}에게 물어보거나 시켜 보세요`}
              maxLength={1000}
              aria-label="루돌프에게 보낼 메시지"
              className="field-sizing-content max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-[10px] border border-input bg-surface px-4 py-3 text-base leading-6 text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/15"
            />
            <Button type="submit" aria-label="보내기" disabled={!text.trim()} loading={ask.isPending} className="size-12 shrink-0 px-0">
              {!ask.isPending && <SendHorizontal className="size-4.5" />}
            </Button>
          </form>
        </div>
      </section>

      {/* ── 사이드: 현황 + 인사 기록 ─────────────────── */}
      <aside className="space-y-4">
        <StatsCard stats={chat.data?.stats} />

        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center justify-between bg-foreground px-5 py-3">
            <p className="text-[13px] font-semibold text-white">주인님 인사 기록</p>
            <span className="text-[11px] font-semibold tracking-[0.08em] text-white/70">CONFIDENTIAL</span>
          </div>
          <div className="p-5">
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setParams({ edit: '1' }, { replace: true })}
                aria-label="사진 바꾸기"
                className="group relative h-[104px] w-[82px] shrink-0 overflow-hidden rounded-xl bg-cream"
              >
                {me.photo_url ? (
                  <Portrait url={me.photo_url} seed={me.id} name={me.nickname} />
                ) : (
                  <span className="flex size-full flex-col items-center justify-center gap-1 text-primary">
                    <Camera className="size-6" />
                    <span className="text-[10.5px] font-bold">사진 필요</span>
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-foreground/50 text-[12px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  바꾸기
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[18px] font-semibold text-foreground">{me.nickname}님</p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                  {[me.profile.job, me.profile.region, me.profile.age ? `${me.profile.age}세` : '', me.profile.mbti].filter(Boolean).join(' · ') || '아직 적은 내용이 없습니다'}
                </p>
                <p className="mt-2 truncate text-[12px] text-muted-foreground">연락처 · {me.contact || '매칭 수락 때 입력'}</p>
              </div>
            </div>

            <dl className="mt-4 space-y-2.5 border-t border-dashed border-border pt-4 text-[12.5px]">
              <Row label="취미" value={me.profile.hobbies.join(', ')} />
              <Row label="가치관" value={me.profile.values.join(', ')} />
              <Row label="이상형" value={me.profile.ideal_type} />
              <Row label="일정" value={me.profile.availability.map(slotLabel).join(', ')} />
              <Row label="첨부" value={me.documents.length ? `문서 ${me.documents.length}건` : ''} />
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="paper" size="sm" icon={<PencilLine className="size-3.5" />} onClick={() => setParams({ edit: '0' }, { replace: true })}>
                직접 수정
              </Button>
              <Button variant="paper" size="sm" icon={<Camera className="size-3.5" />} onClick={() => setParams({ edit: '1' }, { replace: true })}>
                사진 · 문서
              </Button>
              <Button variant="paper" size="sm" icon={<Palette className="size-3.5" />} onClick={() => setParams({ edit: '3' }, { replace: true })}>
                루돌프 꾸미기
              </Button>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">말로 시키셔도 됩니다. “사는 곳을 서울 성수로 바꿔줘”, “코 색을 민트로 바꿔줘”</p>
          </div>
        </div>

        <IntroCardsPanel />

        <button
          type="button"
          onClick={() => navigate('/home')}
          className="lift flex w-full items-center gap-4 rounded-2xl border border-border bg-surface px-5 py-4 text-left"
        >
          <Img name="i-search" className="size-12 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-foreground">소개팅 보내기</span>
            <span className="mt-0.5 block text-[13px] text-muted-foreground">소개서를 골라 루돌프를 출근시킵니다</span>
          </span>
          <ArrowRight className="size-4 text-brand-ink" />
        </button>
      </aside>

      {viewProposal && (
        <Modal label="수정 제안서" onClose={() => setViewProposalId(null)} dismissable={!resolve.isPending} className="max-h-[92dvh] overflow-y-auto sm:max-w-[560px]">
          <ProposalCard
            proposal={viewProposal}
            large
            busy={resolve.isPending}
            onResolve={(decision) => resolve.mutate({ id: viewProposal.id, decision })}
          />
        </Modal>
      )}

      {editing && (
        <OnboardingModal
          mode="edit"
          initialStep={Math.min(3, Math.max(0, Number(editStep) || 0))}
          onClose={closeEdit}
          onDone={() => {
            closeEdit()
            qc.invalidateQueries({ queryKey: ['assistant'] })
            qc.invalidateQueries({ queryKey: ['village'] })
          }}
        />
      )}
    </div>
  )
}

function Line({
  message: m, rudolphName, typeIn, onTyped, onOpenProposal,
}: {
  message: AssistantMessage
  rudolphName: string
  typeIn: boolean
  onTyped: () => void
  onOpenProposal: () => void
}) {
  const { me } = useAuth()
  if (m.role === 'user') return <UserBubble text={m.content} />
  return (
    <div className="space-y-2.5">
      <ChatLine side="left" name={rudolphName} style={me?.rudolph.style} text={m.content} typeIn={typeIn} onTyped={onTyped} />
      {m.proposal && <ProposalCard proposal={m.proposal} onOpen={onOpenProposal} />}
    </div>
  )
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex animate-rise justify-end">
      <p className="max-w-[82%] whitespace-pre-wrap rounded-xl rounded-br-[4px] bg-foreground px-4 py-2.5 text-[15px] leading-relaxed text-white">
        {text}
      </p>
    </div>
  )
}

/** 수정 제안서: 주인님이 승인해야만 반영 (Human-in-the-loop) */
// - 채팅 안(large 아님): 요약만 보이고 결재는 '크게 보기' 팝업에서
// - 팝업(large): 변경 전 → 후 전체와 승인·반려 버튼
function ProposalCard({
  proposal: p, large = false, busy = false, onResolve, onOpen,
}: {
  proposal: Proposal
  large?: boolean
  busy?: boolean
  onResolve?: (decision: 'approve' | 'reject') => void
  onOpen?: () => void
}) {
  const pending = p.status === 'pending'
  if (!large && pending) {
    return (
      <div className="ml-[58px] max-w-[440px] animate-rise">
        <button
          type="button"
          onClick={onOpen}
          className="paper flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-transform hover:-translate-y-0.5"
        >
          <span className="min-w-0">
            <span className="label-mono block text-primary">수정 제안서 · 결재 대기 {p.changes.length}건</span>
            <span className="mt-1 block truncate text-[13.5px] font-semibold text-foreground">{p.summary || p.changes.map((c) => c.label).join(', ')}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[12.5px] font-bold text-primary">
            <Maximize2 className="size-3.5" /> 크게 보고 결재
          </span>
        </button>
      </div>
    )
  }
  return (
    <div className={cx(!large && 'ml-[58px] max-w-[440px] animate-rise')}>
      <div className={cx('paper relative overflow-hidden', large ? 'rounded-none sm:rounded-2xl' : 'rounded-2xl', !pending && 'opacity-95')}>
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="label-mono text-primary">수정 제안서 · 결재 요청</p>
          {p.status === 'expired' && <span className="text-[11px] font-semibold text-muted-foreground">새 제안으로 대체됨</span>}
        </div>
        <div className={large ? 'px-6 py-5' : 'px-4 py-3.5'}>
          {p.summary && <p className={cx('font-semibold leading-relaxed text-foreground', large ? 'text-[16px]' : 'text-[13.5px]')}>{p.summary}</p>}
          <ul className={cx('space-y-2', p.summary && 'mt-3')}>
            {p.changes.map((c) => (
              <li key={c.field} className="rounded-xl border border-border bg-muted px-3 py-2">
                <p className="text-[11px] font-bold text-muted-foreground">{c.label}</p>
                <p className={cx('mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 leading-relaxed', large ? 'text-[15.5px]' : 'text-[13.5px]')}>
                  <span className="text-muted-foreground line-through decoration-ink/30">{c.before || '비어 있음'}</span>
                  <ArrowRight className="size-3 shrink-0 translate-y-0.5 text-primary" />
                  <span className="font-bold text-foreground">{c.after || '비움'}</span>
                </p>
              </li>
            ))}
          </ul>

          {pending ? (
            <div className="mt-3.5 flex items-center justify-end gap-2">
              <Button variant="danger" size={large ? 'md' : 'sm'} icon={<X className="size-3.5" />} onClick={() => onResolve?.('reject')} disabled={busy}>
                반려
              </Button>
              <Button size={large ? 'md' : 'sm'} icon={<Check className="size-3.5" />} onClick={() => onResolve?.('approve')} loading={busy}>
                승인하고 반영
              </Button>
            </div>
          ) : (
            p.status !== 'expired' && (
              <div className="mt-2 flex justify-end">
                <span className={cx('stamp animate-stamp flex size-16 items-center justify-center text-[17px]', p.status === 'rejected' && 'stamp--gray')}>
                  {p.status === 'approved' ? '승인' : '반려'}
                </span>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}

function StatsCard({ stats }: { stats?: AssistantStats }) {
  const items: Array<[string, number | undefined, string]> = [
    ['탐색한 주민', stats?.explored, '명'],
    ['다녀온 소개팅', stats?.meetings, '회'],
    ['성사', stats?.matched, '건'],
    ['결재 대기', stats?.pending, '건'],
    ['연락처 교환', stats?.connected, '건'],
    ['모임 제안', stats?.suggestions, '건'],
  ]
  return (
    <div className="rounded-2xl border border-border bg-surface p-5">
      <p className="text-[16px] font-semibold">업무 현황</p>
      <dl className="mt-3 grid grid-cols-3 gap-x-2 gap-y-4">
        {items.map(([label, value, unit]) => (
          <div key={label}>
            <dt className="text-[13px] text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-[22px] font-semibold leading-none tabular-nums text-foreground">
              {value ?? '–'}
              <span className="ml-0.5 font-sans text-[11px] font-semibold text-subtle">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <dt className="w-10 shrink-0 font-bold text-muted-foreground">{label}</dt>
      <dd className={cx('min-w-0 flex-1 leading-relaxed', value ? 'text-foreground' : 'text-subtle')}>{value || '미입력'}</dd>
    </div>
  )
}
