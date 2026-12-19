import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowLeft, ArrowRight, Paperclip, RotateCw } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { Meeting, MeetingStatus, PublicRudolph } from '../lib/api'
import { useAuth } from '../lib/auth'
import { TONE } from '../lib/options'
import ChatLine from '../components/ChatLine'
import Report, { Confetti } from '../components/Report'
import Rudolph from '../components/Rudolph'
import { Button, cx, ErrorNote, Pill, ScoreRing, Spinner, TypingDots } from '../components/ui'

const LIVE: MeetingStatus[] = ['running', 'judging', 'planning']
const RANK: Record<MeetingStatus, number> = { running: 0, judging: 1, planning: 2, matched: 3, passed: 3, error: 3 }
const STAGES = ['인사', '취향 탐색', '조건 확인', '일정 조율', '마무리', '보고서']
const TYPE_MS = 24
const WRAP_UP_MIN_MS = 1900
const STICK_THRESHOLD_PX = 80 // 맨 아래에서 이만큼 안쪽이면 새 대사를 따라 내려감

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 두 스냅샷 중 더 진행된 쪽 선택 (요청이 겹쳐 돌아와도 되감기지 않게) */
function further(prev: Meeting | null, next: Meeting): Meeting {
  if (!prev) return next
  if (next.messages.length !== prev.messages.length) return next.messages.length > prev.messages.length ? next : prev
  return RANK[next.status] >= RANK[prev.status] ? next : prev
}

export default function MeetingRoom() {
  const { id = '' } = useParams()
  // 미팅이 바뀌면 진행 상태를 통째로 초기화
  return <Room key={id} id={id} />
}

type Ceremony = 'idle' | 'judging' | 'planning' | 'done'

function Room({ id }: { id: string }) {
  const { me } = useAuth()
  const qc = useQueryClient()
  /** 서버 기준 최신 상태 (화면은 아래 view가 한 줄씩 따라감) */
  const [server, setServer] = useState<Meeting | null>(null)
  const [error, setError] = useState('')
  const [stalled, setStalled] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const [runKey, setRunKey] = useState(0)
  /** 화면에 올린 대사 수 — 서버가 앞서가도 한 줄씩만 공개 */
  const [revealed, setRevealed] = useState(0)
  /** 방금 올린 대사가 아직 타이핑 중인지 */
  const [typing, setTyping] = useState(false)
  /** 화면보다 서버가 먼저 끝났을 때, 보고서 쓰는 장면을 잠깐 표시 */
  const [ceremony, setCeremony] = useState<Ceremony>('idle')
  /** 입장 시점에 이미 있던 메시지 수 — 그 뒤로 온 것만 타자기 효과 */
  const instantCount = useRef<number | null>(null)
  /** 실제 판정·조율 단계를 화면에서 이미 봤다면 연출을 반복하지 않음 */
  const sawLiveWrapUp = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)
  /** 드라이버(비동기 루프)가 화면 진행 상황을 읽기 위한 거울 */
  const screen = useRef({ revealed: 0, typing: false })
  screen.current = { revealed, typing }

  // ── 진행 드라이버: step을 한 번씩 호출해 대화를 한 턴씩 전진 ──
  // 다음 대사는 지금 대사가 화면에 쳐지는 동안 미리 요청 (Claude 응답 대기 시간을 숨김)
  useEffect(() => {
    let alive = true
    setError('')
    setStalled(false)

    const run = async () => {
      let current: Meeting
      try {
        current = await api.meeting(id)
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : '미팅룸을 불러오지 못했습니다.')
        return
      }
      if (!alive) return
      if (instantCount.current === null) {
        instantCount.current = current.messages.length
        setRevealed(current.messages.length)
        if (!LIVE.includes(current.status)) setCeremony('done')
      }
      setServer((prev) => further(prev, current))

      let failures = 0
      while (alive && LIVE.includes(current.status)) {
        const before = current.messages.length
        const beforeStatus = current.status
        const wrapUp = beforeStatus !== 'running'
        if (wrapUp) {
          // 판정·약속 단계는 대화가 화면에 다 올라온 뒤에 시작 (결과가 먼저 새지 않게)
          while (alive && (screen.current.revealed < before || screen.current.typing)) await sleep(200)
          if (!alive) return
        }
        const startedAt = Date.now()
        let next: Meeting
        try {
          next = await api.stepMeeting(id)
          failures = 0
          // 대본 모드처럼 응답이 즉시 와도 '보고서 쓰는 중' 장면은 읽을 시간만큼 표시
          if (wrapUp) await sleep(Math.max(0, WRAP_UP_MIN_MS - (Date.now() - startedAt)))
        } catch (e) {
          failures += 1
          if (failures >= 3) {
            if (alive) {
              setStalled(true)
              setError(e instanceof ApiError ? e.message : '진행 중 문제가 생겼습니다.')
            }
            return
          }
          await sleep(1500)
          continue
        }
        if (!alive) return
        current = further(current, next)
        setServer((prev) => further(prev, next))

        if (current.messages.length > before) {
          await sleep(250)
        } else if (current.status === beforeStatus) {
          await sleep(1400) // 다른 참가자가 진행 중이거나 아직 준비 중
        } else {
          await sleep(300)
        }
      }
      if (alive && !LIVE.includes(current.status)) {
        qc.invalidateQueries({ queryKey: ['meetings'] })
        qc.invalidateQueries({ queryKey: ['matches'] })
        qc.invalidateQueries({ queryKey: ['village'] })
      }
    }
    run()
    return () => {
      alive = false
    }
  }, [id, runKey, qc])

  // ── 공개 큐: 앞 대사가 다 쳐지면 한 박자 쉬고 다음 대사 공개 ──
  const total = server?.messages.length ?? 0
  useEffect(() => {
    if (typing || revealed >= total) return
    const first = revealed === (instantCount.current ?? 0)
    const t = window.setTimeout(
      () => {
        setTyping(true)
        setRevealed((r) => r + 1)
      },
      first ? 500 : 950,
    )
    return () => window.clearTimeout(t)
  }, [typing, revealed, total])

  // 타자기 완료 신호를 놓쳐도(백그라운드 탭 등) 멈추지 않게 하는 안전장치
  const typingChars = typing && server ? (server.messages[revealed - 1]?.content.length ?? 0) : 0
  useEffect(() => {
    if (!typing) return
    const t = window.setTimeout(() => setTyping(false), typingChars * TYPE_MS + 4000)
    return () => window.clearTimeout(t)
  }, [typing, typingChars, revealed])

  // ── 마무리 연출: 판정 → (성사면) 약속 조율 → 보고서 ──
  const serverStatus = server?.status
  const settled = !!server && revealed >= total && !typing
  useEffect(() => {
    if (!settled || !serverStatus) return
    if (serverStatus === 'judging' || serverStatus === 'planning') {
      sawLiveWrapUp.current = true
      return
    }
    if (serverStatus !== 'matched' && serverStatus !== 'passed') return
    if (ceremony === 'done') return
    if (sawLiveWrapUp.current) {
      setCeremony('done')
      return
    }
    if (ceremony === 'idle') {
      setCeremony('judging')
      return
    }
    const next: Ceremony = ceremony === 'judging' && serverStatus === 'matched' ? 'planning' : 'done'
    const t = window.setTimeout(() => setCeremony(next), ceremony === 'judging' ? 2000 : 1700)
    return () => window.clearTimeout(t)
  }, [settled, serverStatus, ceremony])

  /** 화면에 보여 줄 상태: 아직 공개하지 않은 대사·결과는 숨김 */
  const view = useMemo<Meeting | null>(() => {
    if (!server) return null
    if (server.status === 'error') return server
    const ended = server.status === 'matched' || server.status === 'passed'
    const catchingUp = revealed < server.messages.length || typing
    let status: MeetingStatus = server.status
    if (catchingUp) status = 'running'
    else if (ended && ceremony !== 'done' && !sawLiveWrapUp.current) status = ceremony === 'planning' ? 'planning' : 'judging'
    if (!catchingUp && status === server.status) return server
    return {
      ...server,
      status,
      messages: server.messages.slice(0, revealed),
      turn: Math.min(revealed, server.turn),
      verdict_a: null,
      verdict_b: null,
      score: null,
      match_id: null,
    }
  }, [server, revealed, typing, ceremony])

  // 새 대사가 오면 맨 아래로 (사용자가 맨 아래 근처에 있을 때만 따라 내려감)
  const messageCount = view?.messages.length ?? 0
  const status = view?.status
  const pinned = useRef(true)
  const [unseen, setUnseen] = useState(false)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let lastTop = el.scrollTop
    const onScroll = () => {
      // 자동 스크롤은 아래로만 움직이므로, 위로 움직였다면 사용자가 올린 것
      if (el.scrollTop < lastTop - 2) pinned.current = false
      if (el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_THRESHOLD_PX) {
        pinned.current = true
        setUnseen(false)
      }
      lastTop = el.scrollTop
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [Boolean(view && me)])

  const scrollToBottom = () => {
    pinned.current = true
    setUnseen(false)
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    if (!pinned.current) {
      if (messageCount > 0) setUnseen(true)
      return
    }
    // 타자기 효과로 대사 높이가 늘어나는 동안 따라 내려가도록 잠시 반복
    const timer = window.setInterval(() => {
      if (!pinned.current) return window.clearInterval(timer)
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    }, 450)
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    const stop = window.setTimeout(() => window.clearInterval(timer), 9000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stop)
    }
  }, [messageCount, status])

  // 지켜보던 미팅이 끝나면 보고서로 이동
  const reportRef = useRef<HTMLDivElement>(null)
  const watchedLive = useRef(false)
  useEffect(() => {
    if (!status) return
    if (LIVE.includes(status)) {
      watchedLive.current = true
      return
    }
    if (!watchedLive.current || (status !== 'matched' && status !== 'passed')) return
    watchedLive.current = false
    const t = window.setTimeout(() => reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 1100)
    return () => window.clearTimeout(t)
  }, [status])

  // 성사 순간 색종이
  const prevStatus = useRef<MeetingStatus | undefined>(undefined)
  useEffect(() => {
    if (status === 'matched' && prevStatus.current && prevStatus.current !== 'matched') {
      prevStatus.current = status
      setCelebrate(true)
      const t = window.setTimeout(() => setCelebrate(false), 5200)
      return () => window.clearTimeout(t)
    }
    prevStatus.current = status
  }, [status])

  const sources = useMemo(() => {
    if (!view) return []
    return view.messages
      .flatMap((m) =>
        m.sources.map((s) => ({ ...s, who: m.speaker_id === view.a.user_id ? view.a.rudolph_name : view.b.rudolph_name, key: `${m.id}-${s.label}-${s.snippet}` })),
      )
      .slice(-6)
      .reverse()
  }, [view])

  if (error && !server) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <ErrorNote>{error}</ErrorNote>
        <Link to="/home" className="mt-5 inline-block">
          <Button variant="ghost" icon={<ArrowLeft className="size-4" />}>
            마을로 돌아가기
          </Button>
        </Link>
      </div>
    )
  }
  if (!view || !me) return <Spinner label="미팅룸 문을 여는 중…" />

  // 여기부터는 화면용 상태(view)만 사용
  const meeting = view
  const live = LIVE.includes(meeting.status)
  const lastLine = meeting.messages[meeting.messages.length - 1]
  const talkingId = typing && lastLine ? lastLine.speaker_id : null
  const nextSpeaker: PublicRudolph = meeting.turn % 2 === 0 ? meeting.a : meeting.b
  const stageIndex =
    meeting.status === 'running' ? Math.min(4, Math.floor((meeting.turn / Math.max(meeting.max_turns, 1)) * 5)) : 5
  const room = `ROOM ${String(meeting.room_no).padStart(2, '0')}`
  const statusPill =
    meeting.status === 'running'
      ? { tone: 'nose' as const, text: `대화 중 ${meeting.turn}/${meeting.max_turns}` }
      : meeting.status === 'judging'
        ? { tone: 'gold' as const, text: '보고서 작성 중' }
        : meeting.status === 'planning'
          ? { tone: 'gold' as const, text: '약속 조율 중' }
          : meeting.status === 'matched'
            ? { tone: 'pine' as const, text: '성사' }
            : { tone: 'frost' as const, text: meeting.status === 'passed' ? '보류' : '중단됨' }

  return (
    <div className="space-y-6">
      {celebrate && <Confetti />}

      <div className="flex items-center justify-between gap-3">
        <Link to="/home" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-frost hover:text-snow">
          <ArrowLeft className="size-4" /> 마을
        </Link>
        {meeting.engine === 'mock' && (
          <Pill tone="gold" className="normal-case">
            대본 모드 · API 키를 넣으면 Claude가 직접 대화합니다
          </Pill>
        )}
        {meeting.engine === 'instant' && (
          <Pill tone="gold" className="normal-case">
            시연 모드 · 미팅을 바로 마치고 매칭 메일을 보냈습니다
          </Pill>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {/* ── 대화 ──────────────────────────────────── */}
        <section className="glass flex min-w-0 flex-col overflow-hidden rounded-[28px]">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div className="min-w-0">
              <p className="label-mono text-gold">{room}</p>
              <h1 className="mt-1 truncate text-lg font-bold text-snow sm:text-xl">
                {meeting.a.rudolph_name} <span className="font-normal text-frost-dim">×</span> {meeting.b.rudolph_name}
              </h1>
              {meeting.my_card && (
                <p className="mt-1 truncate text-[12.5px] text-frost">
                  들려 보낸 자기소개서 · <b className="font-semibold text-snow">{meeting.my_card.title}</b>
                </p>
              )}
            </div>
            <Pill tone={statusPill.tone} dot={live}>
              {statusPill.text}
            </Pill>
          </header>

          {/* 진행 단계 */}
          <ol className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-white/[0.07] bg-night-900/40 px-5 py-2.5">
            {STAGES.map((s, i) => {
              const done = i < stageIndex || !live
              const active = live && i === stageIndex
              return (
                <li key={s} className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={cx(
                      'inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold transition-colors',
                      active ? 'bg-gold text-ink' : done ? 'bg-white/10 text-frost' : 'text-frost-dim/70',
                    )}
                  >
                    {s}
                  </span>
                  {i < STAGES.length - 1 && <span className={cx('h-px w-3', done ? 'bg-white/25' : 'bg-white/10')} />}
                </li>
              )
            })}
          </ol>

          <div ref={scroller} className="h-[56dvh] min-h-[380px] space-y-4 overflow-y-auto px-4 py-5 sm:px-5">
            <p className="mx-auto w-fit rounded-full bg-white/[0.06] px-3 py-1 text-center text-[11.5px] text-frost-dim">
              두 비서가 입장했습니다 · 주인님들은 관전만 가능합니다
            </p>

            {meeting.messages.map((m, i) => {
              const isA = m.speaker_id === meeting.a.user_id
              const who = isA ? meeting.a : meeting.b
              return (
                <ChatLine
                  key={m.id}
                  side={isA ? 'left' : 'right'}
                  name={who.is_me ? `${who.rudolph_name} · 내 비서` : who.rudolph_name}
                  style={who.style}
                  text={m.content}
                  typeIn={typing && i === meeting.messages.length - 1}
                  onTyped={i === meeting.messages.length - 1 ? () => setTyping(false) : undefined}
                  sources={m.sources}
                />
              )
            })}

            {meeting.status === 'running' && !typing && !stalled && (
              <ChatLine
                key={`thinking-${meeting.turn}`}
                side={nextSpeaker.user_id === meeting.a.user_id ? 'left' : 'right'}
                name={nextSpeaker.rudolph_name}
                style={nextSpeaker.style}
                thinking
                thinkingLabel="주인님 자료 확인 중"
              />
            )}

            {(meeting.status === 'judging' || meeting.status === 'planning') && !stalled && (
              <div className="mx-auto flex w-fit animate-rise items-center gap-3 rounded-2xl border border-gold/30 bg-gold/10 px-4 py-3 text-[13.5px] font-medium text-gold">
                <TypingDots />
                {meeting.status === 'judging'
                  ? '두 비서가 각자 주인님께 올릴 보고서를 쓰고 있습니다'
                  : '서로 긍정적입니다. 약속 초안을 맞추고 결과 메일을 준비합니다'}
              </div>
            )}

            {stalled && (
              <div className="mx-auto flex w-fit flex-col items-center gap-3 rounded-2xl border border-nose/30 bg-nose/10 px-5 py-4 text-center">
                <p className="text-[13.5px] text-nose-soft">{error || '잠시 연결이 끊겼습니다.'}</p>
                <Button size="sm" variant="ghost" icon={<RotateCw className="size-3.5" />} onClick={() => setRunKey((k) => k + 1)}>
                  이어서 진행
                </Button>
              </div>
            )}

            {unseen && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="sticky bottom-0 mx-auto flex h-8 items-center gap-1 rounded-full bg-gold px-3.5 text-[12.5px] font-bold text-ink shadow-[0_10px_24px_-10px_rgba(244,193,82,.9)]"
              >
                새 대사 <ArrowDown className="size-3.5" />
              </button>
            )}
          </div>
        </section>

        {/* ── 사이드 ────────────────────────────────── */}
        <aside className="space-y-4">
          <div className="glass rounded-[24px] p-5">
            <div className="flex items-center justify-between gap-2">
              <Side who={meeting.a} talking={talkingId === meeting.a.user_id} />
              <ScoreRing value={meeting.score ?? meeting.similarity} size={76} label={meeting.score != null ? '종합' : '사전 궁합'} tone="dark" />
              <Side who={meeting.b} talking={talkingId === meeting.b.user_id} />
            </div>
            <p className="mt-4 text-center text-[12px] leading-relaxed text-frost-dim">
              사전 궁합은 두 주인님의 프로필 벡터(pgvector) 유사도로 계산했습니다.
            </p>
          </div>

          {[meeting.a, meeting.b].map((r) => (
            <div key={r.user_id} className="glass rounded-[24px] p-4">
              <div className="flex items-center gap-2">
                <p className="truncate text-[14px] font-bold text-snow">{r.nickname}님</p>
                {r.is_me && <Pill tone="gold">나</Pill>}
                {r.is_demo && <Pill>데모 주민</Pill>}
              </div>
              {r.one_liner && <p className="mt-1.5 text-[13px] leading-relaxed text-frost">“{r.one_liner}”</p>}
              <p className="mt-2 text-[11.5px] text-frost-dim">
                {[r.job, r.region, r.age ? `${r.age}세` : '', r.mbti].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-2 text-[11.5px] text-frost-dim">담당: {r.rudolph_name} ({TONE[r.tone]?.label ?? '비서'})</p>
            </div>
          ))}

          <div className="glass rounded-[24px] p-4">
            <p className="label-mono flex items-center gap-1.5 text-gold">
              <Paperclip className="size-3" /> 꺼내 쓴 기억 (RAG)
            </p>
            {sources.length ? (
              <ul className="mt-3 space-y-2.5">
                {sources.map((s) => (
                  <li key={s.key} className="animate-rise rounded-xl bg-white/[0.04] px-3 py-2">
                    <p className="text-[11px] font-semibold text-frost">
                      {s.who} ← <span className="text-snow">{s.label}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-frost-dim">{s.snippet}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[12.5px] leading-relaxed text-frost-dim">
                비서가 대답하기 전에 주인님 프로필·문서에서 관련 대목을 찾아옵니다. 찾은 내용이 여기에 쌓입니다.
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* ── 결과 보고서 ─────────────────────────────── */}
      {(meeting.status === 'matched' || meeting.status === 'passed') && (
        <div ref={reportRef} className="animate-rise scroll-mt-24">
          <Report meeting={meeting}>
            {meeting.status === 'matched' && meeting.match_id ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-[14px] leading-relaxed text-ink">
                  <b>주인님, 결재 부탁드립니다.</b> 대화록 전문은 메일로도 보냈습니다.
                  <br />
                  두 분이 모두 수락하면 사진과 연락처가 공개됩니다.
                </p>
                <Link to={`/matches/${meeting.match_id}`}>
                  <Button size="lg">
                    결재하러 가기 <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-[14px] leading-relaxed text-ink">
                  이번 분은 보류하기로 했습니다. 루돌프는 지치지 않습니다. 다음 분을 만나러 갈까요?
                </p>
                <Link to="/home">
                  <Button size="lg" variant="pine">
                    마을로 돌아가기 <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </div>
            )}
          </Report>
        </div>
      )}
    </div>
  )
}

function Side({ who, talking }: { who: PublicRudolph; talking: boolean }) {
  return (
    <div className="flex w-[92px] flex-col items-center text-center">
      <span className={cx('flex size-[72px] items-end justify-center overflow-hidden rounded-2xl bg-night-700 ring-1 transition-shadow', talking ? 'ring-gold shadow-[0_0_24px_-4px_rgba(244,193,82,.7)]' : 'ring-white/10')}>
        <Rudolph style={who.style} size={70} talking={talking} />
      </span>
      <span className="mt-2 w-full truncate text-[12.5px] font-semibold text-snow">{who.rudolph_name}</span>
    </div>
  )
}
