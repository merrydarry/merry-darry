import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BriefcaseBusiness, CalendarDays, Camera, ChevronRight, Mail, MapPin, MessageCircle, Search, Sparkles, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { Candidate, CommunityEvent, Match, Meeting, PublicRudolph } from '../lib/api'
import { useAuth } from '../lib/auth'
import { TONE } from '../lib/options'
import { cardLabel, CardPicker } from '../components/IntroCards'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import Village from '../components/Village'
import { Button, cx, ErrorNote, Pill, ScoreRing, SectionTitle } from '../components/ui'

const INSTANT_KEY = 'merrydarry.instant'
const SCOUT_LINES = ['마을 주민 명부를 뒤지는 중…', '주인님 취향과 벡터 궁합을 계산하는 중…', '가장 잘 맞을 것 같은 분께 명함을 건네는 중…']

export function meetingStatusLabel(m: Meeting): { text: string; tone: 'nose' | 'gold' | 'pine' | 'frost' } {
  switch (m.status) {
    case 'running':
      return { text: `대화 중 ${m.turn}/${m.max_turns}`, tone: 'nose' }
    case 'judging':
      return { text: '보고서 작성 중', tone: 'gold' }
    case 'planning':
      return { text: '약속 조율 중', tone: 'gold' }
    case 'matched':
      return { text: '성사', tone: 'pine' }
    case 'passed':
      return { text: '보류', tone: 'frost' }
    default:
      return { text: '중단됨', tone: 'frost' }
  }
}

export function matchStatusLabel(m: Match): { text: string; tone: 'nose' | 'gold' | 'pine' | 'frost' } {
  if (m.status === 'connected') return { text: '사진 · 연락처 공개', tone: 'pine' }
  if (m.status === 'ended') return { text: m.ended_by_me ? '대화방 나옴' : '대화방 종료', tone: 'frost' }
  if (m.status === 'declined') return { text: '정중히 종료', tone: 'frost' }
  if (m.my_decision === 'pending') return { text: '결재 대기', tone: 'nose' }
  return { text: '상대 결재 대기', tone: 'gold' }
}

export default function Home() {
  const { me, setMe } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [selected, setSelected] = useState<PublicRudolph | null>(null)

  // - 예전 형식이거나 프로필·자료가 바뀐 뒤의 브리핑은 서버가 stale로 표시
  // - 그런 브리핑은 보여 주지 않고, 현재 프로필만으로 다시 쓴 것을 한 번 요청
  const staleBriefing = !!me?.onboarded && !!me.rudolph.briefing?.stale
  const refreshingBriefing = useRef(false)
  const [briefingFailed, setBriefingFailed] = useState(false)
  useEffect(() => {
    if (!staleBriefing || refreshingBriefing.current) return
    refreshingBriefing.current = true
    setBriefingFailed(false)
    api
      .briefing()
      .then(setMe)
      .catch(() => setBriefingFailed(true))
      .finally(() => {
        refreshingBriefing.current = false
      })
  }, [staleBriefing, setMe])
  const [scoutLine, setScoutLine] = useState(0)
  /** 출근 전에 들려 보낼 자기소개서를 고르는 창 */
  const [picking, setPicking] = useState(false)
  const [result, setResult] = useState<{ meeting: Meeting; candidates: Candidate[] } | null>(null)

  const village = useQuery({ queryKey: ['village'], queryFn: api.village, refetchInterval: 12_000 })
  const meetings = useQuery({ queryKey: ['meetings'], queryFn: api.meetings, refetchInterval: 10_000 })
  const matches = useQuery({ queryKey: ['matches'], queryFn: api.matches, refetchInterval: 15_000 })
  const events = useQuery({ queryKey: ['events'], queryFn: api.events, staleTime: 20_000 })

  /** 시연 모드: 데모 주민과의 미팅을 바로 마치고 매칭 메일까지 발송 (켜 둔 상태는 이 브라우저에 기억) */
  const [instant, setInstant] = useState(() => localStorage.getItem(INSTANT_KEY) === '1')
  const toggleInstant = () => {
    const next = !instant
    setInstant(next)
    if (next) localStorage.setItem(INSTANT_KEY, '1')
    else localStorage.removeItem(INSTANT_KEY)
  }

  const scout = useMutation({
    mutationFn: async (cardId?: string) => {
      const [res] = await Promise.all([api.scout(cardId, instant), new Promise((r) => setTimeout(r, instant ? 1200 : 3200))])
      return res
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['meetings'] })
      // 이미 진행 중인 미팅이 있으면 후보 목록 없이 그 미팅만 반환됨 → 바로 입장
      if (res.candidates.length === 0) {
        navigate(`/meetings/${res.meeting.id}`)
        return
      }
      setResult(res)
      qc.invalidateQueries({ queryKey: ['village'] })
    },
  })

  useEffect(() => {
    if (!scout.isPending) return
    setScoutLine(0)
    const id = window.setInterval(() => setScoutLine((i) => Math.min(i + 1, SCOUT_LINES.length - 1)), 1100)
    return () => window.clearInterval(id)
  }, [scout.isPending])

  if (!me) return null
  const running = meetings.data?.find((m) => ['running', 'judging', 'planning'].includes(m.status))
  const briefing = me.rudolph.briefing
  const hour = new Date().getHours()
  const greeting = hour < 6 ? '늦은 밤입니다' : hour < 12 ? '좋은 아침입니다' : hour < 18 ? '좋은 오후입니다' : '좋은 저녁입니다'
  const scoutError = scout.error instanceof ApiError ? scout.error : null
  const nobodyLeft = scoutError?.status === 404

  return (
    <div className="space-y-10">
      {/* ── 상단: 인사 + 내 루돌프 ───────────────────── */}
      <section className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="glass relative overflow-clip rounded-[28px] p-6 sm:p-8">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-nose/20 blur-3xl" />
          <p className="label-mono text-gold">오늘의 업무 보고</p>
          <h1 className="text-balance-ko mt-3 text-[26px] font-bold leading-snug tracking-tight text-snow sm:text-[34px]">
            {me.nickname} 주인님, {greeting}.
            <br />
            <span className="text-frost">
              {running ? (
                <>
                  <b className="font-bold text-snow">{me.rudolph.name}</b>는 지금 소개팅 중입니다.
                </>
              ) : (
                <>
                  <b className="font-bold text-snow">{me.rudolph.name}</b>가 출근 대기 중입니다.
                </>
              )}
            </span>
          </h1>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {running ? (
              <Link to={`/meetings/${running.id}`}>
                <Button size="lg" icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
                  ROOM {String(running.room_no).padStart(2, '0')} 구경하러 가기
                </Button>
              </Link>
            ) : !me.photo_url ? (
              <Link to="/me?edit=1">
                <Button size="lg" variant="gold" icon={<Camera className="size-5" />}>
                  사진 등록하고 출근시키기
                </Button>
              </Link>
            ) : (
              <Button size="lg" onClick={() => (me.cards.length ? setPicking(true) : scout.mutate(undefined))} loading={scout.isPending} icon={<Search className="size-5" />} disabled={nobodyLeft && !instant}>
                {meetings.data?.length ? '다음 소개팅 보내기' : '루돌프 출근시키기'}
              </Button>
            )}
            <p className="text-[13px] leading-relaxed text-frost-dim">
              {!me.photo_url && !running ? (
                <>
                  프로필 사진이 있어야 소개팅을 보낼 수 있습니다.
                  <br className="hidden sm:block" /> 사진은 두 분이 모두 수락한 뒤에만 공개됩니다.
                </>
              ) : (
                <>
                  들려 보낼 자기소개서를 고르면, 가장 잘 맞는 상대를 찾아
                  <br className="hidden sm:block" /> 그쪽 루돌프와 대신 대화합니다.
                </>
              )}
            </p>
          </div>

          {!running && !!me.photo_url && (
            <label className="mt-4 inline-flex cursor-pointer select-none items-center gap-2.5 text-[13px] text-frost">
              <input type="checkbox" role="switch" checked={instant} onChange={toggleInstant} className="peer sr-only" />
              <span
                aria-hidden
                className={cx(
                  'relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-gold/70',
                  instant ? 'bg-gold' : 'bg-white/15',
                )}
              >
                <span className={cx('absolute top-0.5 size-4 rounded-full bg-white transition-all', instant ? 'left-[18px]' : 'left-0.5')} />
              </span>
              <span>
                <b className={cx('font-semibold', instant ? 'text-gold' : 'text-snow')}>시연 모드</b>
                <span className="text-frost-dim"> · 데모 주민과의 미팅을 바로 마치고 매칭 메일을 즉시 보냅니다</span>
              </span>
            </label>
          )}

          {scoutError && (
            <div className="mt-5 max-w-lg">
              <ErrorNote>
                {nobodyLeft ? '마을의 모든 루돌프를 이미 만나고 왔습니다. 새 주민이 이사 오면 다시 출근시켜 주세요.' : scoutError.message}
              </ErrorNote>
            </div>
          )}

          {/* 개인 인사말 아래라 내 기록으로 읽히지 않도록 마을 전체 통계임을 밝힘 (내 기록은 내 루돌프 화면 '업무 현황') */}
          <p className="label-mono mt-8 text-frost-dim">루돌프 마을 전체 현황</p>
          <dl className="mt-2.5 grid max-w-md grid-cols-3 gap-3">
            {[
              ['마을 주민', village.data?.stats.residents],
              ['마을 누적 소개팅', village.data?.stats.meetings],
              ['마을 성사 매칭', village.data?.stats.matches],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
                <dt className="text-[11.5px] font-medium text-frost-dim">{label}</dt>
                <dd className="mt-1 font-display text-2xl text-snow">{value ?? '–'}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* 내 루돌프 사원증 */}
        <div className="paper-plain relative overflow-hidden rounded-[28px]">
          <div className="flex items-center justify-between bg-nose px-5 py-3 text-white">
            <span className="label-mono">Merrydarry Inc. · 사원증</span>
            <Link to="/me" aria-label="내 루돌프와 대화" title="내 루돌프와 대화" className="flex h-7 items-center gap-1.5 rounded-full bg-white/20 px-2.5 text-[11.5px] font-bold hover:bg-white/30">
              <MessageCircle className="size-3.5" /> 대화
            </Link>
          </div>
          <div className="flex items-center gap-4 px-5 pt-5">
            <div className="flex size-[104px] shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-[#efe6d3]">
              <Rudolph style={me.rudolph.style} size={100} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xl font-bold text-ink">{me.rudolph.name}</p>
              <p className="mt-0.5 text-[13px] text-ink-soft">소개팅사업부 · {TONE[me.rudolph.tone].label}</p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft">
                <BriefcaseBusiness className="size-3" /> {me.nickname} 주인님 전담
              </p>
            </div>
          </div>
          <div className="px-5 pb-5 pt-4">
            {briefing?.stale ? (
              <p className="text-[13px] leading-relaxed text-ink-soft">
                {briefingFailed
                  ? '브리핑을 새로 쓰지 못했습니다. 잠시 뒤 다시 들어와 주세요.'
                  : '브리핑을 다시 정리하는 중입니다…'}
              </p>
            ) : briefing ? (
              <>
                <p className="font-serif text-[15px] font-bold leading-snug text-ink">“{briefing.one_liner}”</p>
                <ul className="mt-3 space-y-1.5">
                  {briefing.selling_points.slice(0, 2).map((c, i) => (
                    <li key={`s${i}`} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-pine" />
                      {c}
                    </li>
                  ))}
                  {briefing.selling_points.length === 0 &&
                    briefing.cautions.slice(0, 2).map((c, i) => (
                      <li key={`c${i}`} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-soft">
                        <span className="mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full bg-nose text-[9px] font-bold text-white">!</span>
                        {c}
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p className="text-[13px] text-ink-soft">아직 브리핑이 없습니다. 프로필을 저장하면 루돌프가 주인님을 파악합니다.</p>
            )}
            <p className="mt-4 border-t border-dashed border-ink/15 pt-3 font-mono text-[10.5px] tracking-wider text-ink-soft">
              첨부 문서 {me.documents.length}건 · 취미 {me.profile.hobbies.length}개 · 가능 일정 {me.profile.availability.length}개
            </p>
          </div>
        </div>
      </section>

      {/* ── 마을 ─────────────────────────────────────── */}
      <section>
        <SectionTitle
          eyebrow="Rudolph Village"
          title="루돌프 마을"
          action={
            <Pill tone="pine" dot>
              {village.data ? `${village.data.residents.length}마리 근무 중` : '불러오는 중'}
            </Pill>
          }
        />
        <div className="relative">
          {village.data ? (
            <Village residents={village.data.residents} selectedId={selected?.user_id} onSelect={(r) => setSelected(r)} />
          ) : (
            <div className="skeleton h-[340px] w-full rounded-[28px] sm:h-[380px]" />
          )}
          {selected && <ResidentCard resident={selected} onClose={() => setSelected(null)} />}
        </div>
        <p className="mt-3 text-center text-[12.5px] text-frost-dim">루돌프를 눌러 보면 누구의 비서인지 알 수 있습니다.</p>
      </section>

      {/* ── 루돌프가 물어 온 모임 ─────────────────────── */}
      <EventSuggestions events={events.data} rudolphName={me.rudolph.name} />

      {/* ── 소개팅 기록 + 매칭함 ─────────────────────── */}
      <section className="grid gap-8 lg:grid-cols-2">
        <div className="min-w-0">
          <SectionTitle eyebrow="Meeting Log" title="소개팅 기록" />
          {meetings.isPending ? (
            <ListSkeleton />
          ) : meetings.data?.length ? (
            <ul className="space-y-2.5">
              {meetings.data.slice(0, 6).map((m) => (
                <MeetingRow key={m.id} meeting={m} myId={me.id} />
              ))}
            </ul>
          ) : (
            <Empty title="아직 다녀온 소개팅이 없습니다" body="위의 버튼으로 루돌프를 출근시켜 보세요. 첫 미팅은 1분이면 끝납니다." />
          )}
        </div>
        <div className="min-w-0">
          <SectionTitle
            eyebrow="Inbox"
            title="매칭함"
            action={
              !!matches.data?.length && (
                <Link to="/matches" className="inline-flex items-center gap-1 text-[13px] font-semibold text-gold hover:underline">
                  전체 보기 <ChevronRight className="size-3.5" />
                </Link>
              )
            }
          />
          {matches.isPending ? (
            <ListSkeleton />
          ) : matches.data?.length ? (
            <ul className="space-y-2.5">
              {matches.data.slice(0, 6).map((m) => (
                <MatchRow key={m.id} match={m} />
              ))}
            </ul>
          ) : (
            <Empty title="결재할 서류가 없습니다" body="루돌프 둘이 “잘 맞겠다”고 판단하면 이곳에 보고서가 올라옵니다." />
          )}
        </div>
      </section>

      {picking && (
        <CardPicker
          label="출근 준비"
          title="어떤 자기소개서를 들려 보낼까요?"
          description={`${me.rudolph.name}는 고르신 소개서에 적힌 내용으로만 상대 루돌프와 대화하고, 궁합도 그 소개서로 계산합니다.`}
          confirmLabel="이 소개서로 출근시키기"
          onClose={() => setPicking(false)}
          onConfirm={(cardId) => {
            setPicking(false)
            scout.mutate(cardId)
          }}
        />
      )}

      {(scout.isPending || result) && (
        <ScoutOverlay
          pending={scout.isPending}
          line={SCOUT_LINES[scoutLine]}
          style={me.rudolph.style}
          result={result}
          onEnter={() => result && navigate(`/meetings/${result.meeting.id}`)}
          onClose={() => setResult(null)}
        />
      )}
    </div>
  )
}

/* ── 커뮤니티 제안 요약 ──────────────────────────────── */
function EventSuggestions({ events, rudolphName }: { events?: CommunityEvent[]; rudolphName: string }) {
  if (!events) return null
  const open = events.filter((e) => e.status === 'open' || e.status === 'full')
  const suggested = open.filter((e) => e.suggestion && !e.joined && !e.is_host)
  const list = (suggested.length ? suggested : open.filter((e) => !e.joined)).slice(0, 3)
  if (!list.length) return null
  return (
    <section>
      <SectionTitle
        eyebrow="Community"
        title={suggested.length ? `${rudolphName}가 물어 온 모임` : '마을 게시판'}
        action={
          <Link to="/community" className="inline-flex items-center gap-1 text-[13px] font-semibold text-gold hover:underline">
            커뮤니티 <ChevronRight className="size-3.5" />
          </Link>
        }
      />
      <ul className={`grid gap-3 ${list.length >= 3 ? 'md:grid-cols-3' : list.length === 2 ? 'md:grid-cols-2' : ''}`}>
        {list.map((e) => (
          <li key={e.id} className="min-w-0">
            <Link
              to={`/community?event=${e.id}`}
              className="glass group flex h-full flex-col rounded-2xl p-4 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <span className="flex items-center gap-2">
                <Pill tone="gold">{e.category}</Pill>
                {e.suggestion && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-nose-soft">
                    <Sparkles className="size-3" /> 루돌프 추천
                  </span>
                )}
              </span>
              <span className="mt-2.5 line-clamp-2 text-[15.5px] font-bold leading-snug text-snow">{e.title}</span>
              {e.suggestion && <span className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-frost">{e.suggestion.reason}</span>}
              <span className="mt-auto flex items-center gap-3 pt-3 text-[12px] text-frost-dim">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" /> {formatEventDate(e.date)} {e.time}
                </span>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="size-3.5 shrink-0" /> <span className="truncate">{e.place}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
/** '2026-12-24' → '12/24(목)' */
export function formatEventDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return date
  return `${m}/${d}(${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`
}

/* ── 목록 행 ─────────────────────────────────────────── */
export function MeetingRow({ meeting: m, myId }: { meeting: Meeting; myId: string }) {
  const other = m.a.user_id === myId ? m.b : m.a
  const label = meetingStatusLabel(m)
  const live = ['running', 'judging', 'planning'].includes(m.status)
  return (
    <li>
      <Link
        to={`/meetings/${m.id}`}
        className="glass group flex items-center gap-3.5 rounded-2xl px-4 py-3.5 transition-transform duration-200 hover:-translate-y-0.5"
      >
        <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-night-700">
          <Rudolph style={other.style} size={46} glow={false} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="font-mono text-[11px] tracking-widest text-gold">ROOM {String(m.room_no).padStart(2, '0')}</span>
            <Pill tone={label.tone} dot={live}>
              {label.text}
            </Pill>
          </span>
          <span className="mt-1 block truncate text-[15px] font-semibold text-snow">
            {other.rudolph_name} <span className="font-normal text-frost-dim">· {other.nickname}님</span>
          </span>
        </span>
        {m.score != null ? (
          <span className="font-display text-xl text-snow">{m.score}</span>
        ) : (
          <span className="text-[12px] font-semibold text-frost-dim">궁합 {Math.round(m.similarity)}</span>
        )}
        <ChevronRight className="size-4 text-frost-dim transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  )
}

export function MatchRow({ match: m }: { match: Match }) {
  const label = matchStatusLabel(m)
  return (
    <li>
      <Link
        to={`/matches/${m.id}`}
        className={cx(
          'group flex items-center gap-3.5 rounded-2xl px-4 py-3.5 transition-transform duration-200 hover:-translate-y-0.5',
          m.status === 'pending' && m.my_decision === 'pending' ? 'paper-plain' : 'glass',
        )}
      >
        <span
          className={cx(
            'flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl',
            m.status === 'pending' && m.my_decision === 'pending' ? 'bg-[#efe6d3]' : 'bg-night-700',
          )}
        >
          {/* 사진은 두 분이 모두 수락한 뒤(connected)에만 내려옴 */}
          {m.status === 'connected' ? (
            <Portrait url={m.partner_photo_url} seed={m.partner.user_id} gender={m.partner_gender} name={m.partner.nickname} />
          ) : (
            <Rudolph style={m.partner.style} size={46} glow={false} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <Pill tone={m.status === 'pending' && m.my_decision === 'pending' ? 'ink' : label.tone} dot={m.status === 'pending'}>
              {label.text}
            </Pill>
          </span>
          <span className="mt-1 block truncate text-[15px] font-semibold">
            {m.partner.nickname}님 <span className="font-normal opacity-60">· {m.partner.job || m.partner.rudolph_name}</span>
          </span>
          <span className="block truncate text-[12.5px] opacity-70">{m.headline}</span>
        </span>
        <span className="font-display text-xl">{m.score}</span>
        <ChevronRight className="size-4 opacity-50 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  )
}

function ListSkeleton() {
  return (
    <div className="space-y-2.5">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-[74px] rounded-2xl" />
      ))}
    </div>
  )
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 px-5 py-9 text-center">
      <p className="text-[15px] font-semibold text-snow">{title}</p>
      <p className="mx-auto mt-1.5 max-w-xs text-[13px] leading-relaxed text-frost-dim">{body}</p>
    </div>
  )
}

/* ── 마을 주민 카드 ──────────────────────────────────── */
function ResidentCard({ resident: r, onClose }: { resident: PublicRudolph; onClose: () => void }) {
  return (
    <div className="absolute inset-x-3 bottom-3 z-[70] animate-pop sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:w-80">
      <div className="paper-plain rounded-3xl p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-[#efe6d3]">
            <Rudolph style={r.style} size={62} glow={false} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[15px] font-bold text-ink">{r.rudolph_name}</p>
              {r.is_me && <Pill tone="ink">내 비서</Pill>}
              {r.is_demo && <Pill tone="ink">데모 주민</Pill>}
            </div>
            <p className="mt-0.5 text-[12.5px] text-ink-soft">
              {r.nickname}님 전담 · {TONE[r.tone]?.label ?? '비서'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-1 text-ink-soft hover:bg-ink/10">
            <X className="size-4" />
          </button>
        </div>
        {r.one_liner && <p className="mt-3 font-serif text-[14px] leading-relaxed text-ink">“{r.one_liner}”</p>}
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11.5px] font-medium text-ink-soft">
          {r.job && <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{r.job}</span>}
          {r.region && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.06] px-2.5 py-1">
              <MapPin className="size-3" />
              {r.region}
            </span>
          )}
          {r.age && <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{r.age}세</span>}
          {r.mbti && <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{r.mbti}</span>}
        </div>
      </div>
    </div>
  )
}

/* ── 출근(탐색) 오버레이 ─────────────────────────────── */
function ScoutOverlay({
  pending, line, style, result, onEnter, onClose,
}: {
  pending: boolean
  line: string
  style: PublicRudolph['style']
  result: { meeting: Meeting; candidates: Candidate[] } | null
  onEnter: () => void
  onClose: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-night-950/80 p-4 backdrop-blur-md">
      <div role="dialog" aria-modal="true" aria-label="상대 탐색" className="glass w-full max-w-lg animate-pop rounded-[30px] p-6 sm:p-8">
        {pending || !result ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="relative">
              <span aria-hidden className="absolute inset-0 -m-6 animate-ping rounded-full border border-gold/40" />
              <span aria-hidden className="absolute inset-0 -m-12 animate-ping rounded-full border border-gold/20" style={{ animationDelay: '0.4s' }} />
              <div className="animate-hop">
                <Rudolph style={style} size={132} variant="walker" walking />
              </div>
            </div>
            <p className="mt-8 text-lg font-bold text-snow">루돌프가 마을을 수소문하고 있습니다</p>
            <p key={line} className="mt-2 animate-rise text-sm text-frost">
              {line}
            </p>
          </div>
        ) : (
          <>
            <p className="label-mono text-gold">탐색 보고</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-snow">후보를 {result.candidates.length}분 찾았습니다</h2>
            <p className="mt-1.5 text-sm text-frost">
              {result.meeting.my_card ? `‘${cardLabel(result.meeting.my_card.title)}’를 들고, ` : ''}궁합이 가장 높은 분의 비서와 먼저 미팅을 잡았습니다.
            </p>
            {result.meeting.engine === 'instant' && (
              <p className="mt-3 flex items-start gap-2 rounded-2xl border border-gold/30 bg-gold/[0.08] px-3.5 py-3 text-[13px] leading-relaxed text-snow">
                <Mail className="mt-0.5 size-4 shrink-0 text-gold" />
                <span>
                  <b className="font-semibold text-gold">시연 모드</b> · 미팅을 바로 마쳤고, 매칭 메일을 방금 보냈습니다. 메일함을 확인해 주세요.
                </span>
              </p>
            )}

            <ul className="mt-6 space-y-2.5">
              {result.candidates.map((c, i) => (
                <li
                  key={c.rudolph.user_id}
                  className={cx(
                    'flex animate-rise items-center gap-3.5 rounded-2xl border px-3.5 py-3',
                    i === 0 ? 'border-gold/50 bg-gold/10' : 'border-white/10 bg-white/[0.03]',
                  )}
                  style={{ animationDelay: `${i * 120}ms` }}
                >
                  <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-night-700">
                    <Rudolph style={c.rudolph.style} size={46} glow={false} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-snow">{c.rudolph.nickname}님</span>
                      {i === 0 && <Pill tone="gold">미팅 확정</Pill>}
                    </span>
                    <span className="block truncate text-[12.5px] text-frost-dim">{c.rudolph.one_liner || c.rudolph.job}</span>
                  </span>
                  <ScoreRing value={c.similarity} size={50} label="" tone="dark" />
                </li>
              ))}
            </ul>

            <div className="mt-7 flex items-center justify-between gap-3">
              <Button variant="ghost" onClick={onClose}>
                나중에 보기
              </Button>
              <Button size="lg" onClick={onEnter}>
                ROOM {String(result.meeting.room_no).padStart(2, '0')} 입장 <ArrowRight className="size-4" />
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
