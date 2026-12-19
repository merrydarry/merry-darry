import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BriefcaseBusiness, CalendarDays, Camera, ChevronRight, Mail, MapPin, MessageCircle, Search, Sparkles, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { Candidate, CommunityEvent, Match, Meeting, PublicRudolph } from '../lib/api'
import { useAuth } from '../lib/auth'
import { categoryIcon, TONE } from '../lib/options'
import { cardLabel, CardPicker } from '../components/IntroCards'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import Village, { VillageBadges } from '../components/Village'
import { Button, CountUp, cx, EmptyState, ErrorNote, Img, Pill, ScoreRing } from '../components/ui'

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

  const residents = village.data?.residents ?? []
  const meetingCount = Math.ceil(residents.filter((r) => r.status === 'meeting').length / 2)

  const intro = (
    <div className="flex flex-col items-start gap-4">
      <span className="text-[13px] font-semibold text-brand-ink">오늘의 업무 보고</span>
      <h1 className="text-balance-ko text-[28px] font-semibold leading-snug md:text-[36px]">
        {me.nickname} 주인님, {greeting}.
        <br />
        <span className="text-primary">{me.rudolph.name}</span>
        {running ? '는 지금 소개팅 중입니다.' : '가 출근 대기 중입니다.'}
      </h1>
      <p className="text-[15px] leading-relaxed text-muted-foreground md:text-base">
        {!me.photo_url && !running
          ? '프로필 사진이 있어야 소개팅을 보낼 수 있습니다. 사진은 두 분이 모두 수락한 뒤에만 공개됩니다.'
          : '들려 보낼 자기소개서를 고르면, 가장 잘 맞는 상대를 찾아 그쪽 루돌프와 대신 대화합니다.'}
      </p>
      {running ? (
        <Link to={`/meetings/${running.id}`}>
          <Button size="lg" icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
            ROOM {String(running.room_no).padStart(2, '0')} 구경하러 가기
          </Button>
        </Link>
      ) : !me.photo_url ? (
        <Link to="/me?edit=1">
          <Button size="lg" icon={<Camera className="size-5" />}>
            사진 등록하고 출근시키기
          </Button>
        </Link>
      ) : (
        <Button
          size="lg"
          onClick={() => (me.cards.length ? setPicking(true) : scout.mutate(undefined))}
          loading={scout.isPending}
          icon={<Search className="size-5" />}
          disabled={nobodyLeft && !instant}
        >
          {meetings.data?.length ? '다음 소개팅 보내기' : '루돌프 출근시키기'}
        </Button>
      )}
      {!running && !!me.photo_url && (
        <label className="inline-flex cursor-pointer select-none items-center gap-2.5 text-[13px] text-muted-foreground">
          <input type="checkbox" role="switch" checked={instant} onChange={toggleInstant} className="peer sr-only" />
          <span
            aria-hidden
            className={cx(
              'relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/30',
              instant ? 'bg-primary' : 'bg-input',
            )}
          >
            <span className={cx('absolute top-0.5 size-4 rounded-full bg-white transition-all', instant ? 'left-[18px]' : 'left-0.5')} />
          </span>
          <span>
            <b className={cx('font-semibold', instant ? 'text-brand-ink' : 'text-foreground')}>시연 모드</b>
            <span> · 데모 주민과의 미팅을 바로 마치고 매칭 메일을 즉시 보냅니다</span>
          </span>
        </label>
      )}
      {scoutError && (
        <div className="max-w-lg">
          <ErrorNote>
            {nobodyLeft ? '마을의 모든 루돌프를 이미 만나고 왔습니다. 새 주민이 이사 오면 다시 출근시켜 주세요.' : scoutError.message}
          </ErrorNote>
        </div>
      )}
    </div>
  )

  // 개인 인사말 아래라 내 기록으로 읽히지 않도록 마을 전체 통계임을 밝힘 (내 기록은 내 루돌프 화면 '업무 현황')
  const stats = [
    { label: '마을 주민', value: village.data?.stats.residents, unit: '마리', icon: 'i-cottage' },
    { label: '마을 누적 소개팅', value: village.data?.stats.meetings, unit: '회', icon: 'i-mugs' },
    { label: '마을 성사 매칭', value: village.data?.stats.matches, unit: '건', icon: 'i-heart-gift' },
  ]

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      {/* ── 인사 + 마을 ─────────────────────────────── */}
      <div className="flex flex-col gap-6">
        <div className="md:hidden">{intro}</div>
        <div className="relative">
          {village.data ? (
            <Village
              residents={residents}
              selectedId={selected?.user_id}
              onSelect={(r) => setSelected(r)}
              intro={intro}
              badges={<VillageBadges working={residents.length} meeting={meetingCount} />}
            />
          ) : (
            <div className="skeleton h-[440px] w-full rounded-2xl md:h-[clamp(560px,72vh,720px)]" />
          )}
          {selected && <ResidentCard resident={selected} onClose={() => setSelected(null)} />}
        </div>

        <section className="grid grid-cols-3 gap-3 md:gap-4" aria-label="루돌프 마을 전체 현황">
          {stats.map((st) => (
            <div key={st.label} className="flex flex-col items-start gap-2 rounded-2xl border border-border bg-surface p-4 md:flex-row md:items-center md:gap-4 md:p-6">
              <Img name={st.icon} className="size-10 shrink-0 md:size-14" />
              <div className="min-w-0">
                <div className="truncate text-[13px] text-muted-foreground md:text-[14px]">{st.label}</div>
                <div className="text-[20px] font-semibold md:text-[28px]">
                  {st.value == null ? '–' : <CountUp to={st.value} />}
                  <span className="ml-1 text-[13px] font-semibold text-muted-foreground md:text-[15px]">{st.unit}</span>
                </div>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* ── 소개팅 기록·매칭함 + 내 루돌프 사원증 ─────────── */}
      <section className="grid items-start gap-4 lg:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <ListCard title="소개팅 기록" eyebrow="내 루돌프가 다녀온 미팅">
            {meetings.isPending ? (
              <ListSkeleton />
            ) : meetings.data?.length ? (
              <ul className="space-y-2">
                {meetings.data.slice(0, 6).map((m) => (
                  <MeetingRow key={m.id} meeting={m} myId={me.id} />
                ))}
              </ul>
            ) : (
              <Empty icon="i-mugs" title="아직 다녀온 소개팅이 없습니다" body="위의 버튼으로 루돌프를 출근시켜 보세요. 첫 미팅은 1분이면 끝납니다." />
            )}
          </ListCard>
          <ListCard
            title="매칭함"
            eyebrow="결재할 보고서"
            action={
              !!matches.data?.length && (
                <Link to="/matches" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-ink hover:underline">
                  전체 보기 <ChevronRight className="size-3.5" />
                </Link>
              )
            }
          >
            {matches.isPending ? (
              <ListSkeleton />
            ) : matches.data?.length ? (
              <ul className="space-y-2">
                {matches.data.slice(0, 6).map((m) => (
                  <MatchRow key={m.id} match={m} />
                ))}
              </ul>
            ) : (
              <Empty icon="i-letter" title="결재할 서류가 없습니다" body="루돌프 둘이 “잘 맞겠다”고 판단하면 이곳에 보고서가 올라옵니다." />
            )}
          </ListCard>
        </div>

        {/* 내 루돌프 사원증 */}
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center justify-between bg-primary px-6 py-3 text-white">
            <span className="text-[12px] font-semibold">MERRYDARRY INC. 사원증</span>
            <Link
              to="/me"
              aria-label="내 루돌프와 대화"
              className="flex items-center gap-1 rounded-[6px] bg-white/15 px-2 py-0.5 text-[12px] font-semibold hover:bg-white/25"
            >
              <MessageCircle className="size-3.5" /> 대화
            </Link>
          </div>
          <div className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-4">
              <div className="grid size-16 shrink-0 place-items-center rounded-xl bg-cream">
                <Rudolph style={me.rudolph.style} size={56} glow={false} />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="truncate text-[18px] font-semibold">{me.rudolph.name}</p>
                <p className="text-[13px] text-muted-foreground">소개팅사업부 {TONE[me.rudolph.tone].label}</p>
                <span className="inline-flex w-fit items-center gap-1 rounded-[6px] border border-border px-2 py-0.5 text-[12px] font-semibold">
                  <BriefcaseBusiness className="size-3.5" /> {me.nickname} 주인님 전담
                </span>
              </div>
            </div>
            {briefing?.stale ? (
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                {briefingFailed ? '브리핑을 새로 쓰지 못했습니다. 잠시 뒤 다시 들어와 주세요.' : '브리핑을 다시 정리하는 중입니다…'}
              </p>
            ) : briefing ? (
              <>
                <p className="rounded-[10px] bg-muted px-4 py-3 text-[14px] font-medium leading-relaxed">“{briefing.one_liner}”</p>
                <ul className="space-y-1.5">
                  {briefing.selling_points.slice(0, 2).map((c, i) => (
                    <li key={`s${i}`} className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-success" />
                      {c}
                    </li>
                  ))}
                  {briefing.selling_points.length === 0 &&
                    briefing.cautions.slice(0, 2).map((c, i) => (
                      <li key={`c${i}`} className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
                        <span className="mt-[3px] flex size-3.5 shrink-0 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-white">!</span>
                        {c}
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p className="text-[13px] text-muted-foreground">아직 브리핑이 없습니다. 프로필을 저장하면 루돌프가 주인님을 파악합니다.</p>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-border px-6 py-4 text-[13px] text-muted-foreground">
            <span>
              취미 {me.profile.hobbies.length}개, 가능 일정 {me.profile.availability.length}개, 첨부 {me.documents.length}건
            </span>
            <Link to="/me" className="font-semibold text-brand-ink underline-offset-4 hover:underline">
              인사 기록 보기
            </Link>
          </div>
        </div>
      </section>

      {/* ── 루돌프가 물어 온 모임 ─────────────────────── */}
      <EventSuggestions events={events.data} rudolphName={me.rudolph.name} />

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
  return (
    <section className="flex flex-col gap-6" aria-labelledby="meetup-title">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-brand-ink">커뮤니티</span>
          <h2 id="meetup-title" className="text-[20px] font-semibold md:text-[24px]">
            {suggested.length ? `${rudolphName}가 물어 온 모임` : '마을 게시판'}
          </h2>
        </div>
        <Link to="/community" className="press inline-flex h-11 items-center gap-1 rounded-[10px] px-3 text-[15px] font-semibold hover:bg-muted">
          전체 모임 <ChevronRight className="size-[18px]" />
        </Link>
      </div>
      {list.length ? (
        <div className="grid gap-4 md:grid-cols-3">
          {list.map((e) => (
            <Link
              key={e.id}
              to={`/community?event=${e.id}`}
              className="lift group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30"
            >
              <div className="grid h-36 place-items-center bg-cream">
                <Img name={categoryIcon(e.category)} className="size-24 transition duration-300 group-hover:scale-[1.03]" />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-5">
                <div className="flex flex-wrap gap-1.5">
                  <Pill>{e.category}</Pill>
                  {e.suggestion && (
                    <Pill tone="nose">
                      <Sparkles className="size-3" /> 루돌프 추천
                    </Pill>
                  )}
                </div>
                <span className="line-clamp-2 text-[16px] font-semibold">{e.title}</span>
                {e.suggestion && <span className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">{e.suggestion.reason}</span>}
                <span className="mt-auto flex flex-col gap-1 pt-1 text-[13px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="size-4" />
                    {formatEventDate(e.date)} {e.time}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <MapPin className="size-4 shrink-0" />
                    <span className="truncate">{e.place}</span>
                  </span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState
          icon="i-tent"
          title="아직 관심사와 맞는 모임이 없습니다"
          desc="인사 기록에 취미를 더 적어 주시면 루돌프가 맞는 모임을 찾아 옵니다."
          action={
            <Link to="/community">
              <Button variant="ghost">모든 모임 보기</Button>
            </Link>
          }
        />
      )}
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
        className="group flex items-center gap-3.5 rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-muted"
      >
        <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-cream">
          <Rudolph style={other.style} size={46} glow={false} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-[12px] font-semibold text-brand-ink">ROOM {String(m.room_no).padStart(2, '0')}</span>
            <Pill tone={label.tone} dot={live}>
              {label.text}
            </Pill>
          </span>
          <span className="mt-1 block truncate text-[15px] font-semibold text-foreground">
            {other.rudolph_name} <span className="font-normal text-subtle">· {other.nickname}님</span>
          </span>
        </span>
        {m.score != null ? (
          <span className="text-xl font-semibold tabular-nums text-foreground">{m.score}</span>
        ) : (
          <span className="text-[12px] font-semibold text-subtle">궁합 {Math.round(m.similarity)}</span>
        )}
        <ChevronRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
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
          'group flex items-center gap-3.5 rounded-xl border px-4 py-3 transition-colors hover:bg-muted',
          m.status === 'pending' && m.my_decision === 'pending' ? 'border-primary/30 bg-brand-tint/40' : 'border-border bg-surface',
        )}
      >
        <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-cream">
          {/* 사진은 두 분이 모두 수락한 뒤(connected)에만 내려옴 */}
          {m.status === 'connected' ? (
            <Portrait url={m.partner_photo_url} seed={m.partner.user_id} gender={m.partner_gender} name={m.partner.nickname} />
          ) : (
            <Rudolph style={m.partner.style} size={46} glow={false} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <Pill tone={label.tone} dot={m.status === 'pending'}>
              {label.text}
            </Pill>
          </span>
          <span className="mt-1 block truncate text-[15px] font-semibold">
            {m.partner.nickname}님 <span className="font-normal text-subtle">· {m.partner.job || m.partner.rudolph_name}</span>
          </span>
          <span className="block truncate text-[13px] text-muted-foreground">{m.headline}</span>
        </span>
        <span className="text-xl font-semibold tabular-nums">{m.score}</span>
        <ChevronRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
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

function Empty({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-5 py-8 text-center">
      <Img name={icon} className="idle size-14" />
      <p className="text-[15px] font-semibold text-foreground">{title}</p>
      <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">{body}</p>
    </div>
  )
}

function ListCard({ title, eyebrow, action, children }: { title: string; eyebrow: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-[12px] font-semibold text-muted-foreground">{eyebrow}</span>
          <h2 className="text-[18px] font-semibold leading-snug">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

/* ── 마을 주민 카드 ──────────────────────────────────── */
function ResidentCard({ resident: r, onClose }: { resident: PublicRudolph; onClose: () => void }) {
  return (
    <div className="pop-in absolute inset-x-3 bottom-12 z-[70] sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-24 sm:w-80">
      <div className="rounded-2xl border border-border bg-surface p-4 shadow-[0_12px_32px_rgba(25,31,40,0.12)]">
        <div className="flex items-start gap-3">
          <span className="flex size-16 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-cream">
            <Rudolph style={r.style} size={62} glow={false} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[15px] font-bold text-foreground">{r.rudolph_name}</p>
              {r.is_me && <Pill tone="ink">내 비서</Pill>}
              {r.is_demo && <Pill tone="ink">데모 주민</Pill>}
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              {r.nickname}님 전담 · {TONE[r.tone]?.label ?? '비서'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-1 text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>
        {r.one_liner && <p className="mt-3 text-[14px] leading-relaxed text-foreground">“{r.one_liner}”</p>}
        <div className="mt-3 flex flex-wrap gap-1.5 text-[11.5px] font-medium text-muted-foreground">
          {r.job && <span className="rounded-full bg-muted px-2.5 py-1">{r.job}</span>}
          {r.region && (
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
              <MapPin className="size-3" />
              {r.region}
            </span>
          )}
          {r.age && <span className="rounded-full bg-muted px-2.5 py-1">{r.age}세</span>}
          {r.mbti && <span className="rounded-full bg-muted px-2.5 py-1">{r.mbti}</span>}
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
    <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-[#191f28]/45 p-4">
      <div role="dialog" aria-modal="true" aria-label="상대 탐색" className="pop-in w-full max-w-lg rounded-2xl bg-surface p-6 shadow-[0_24px_64px_rgba(25,31,40,0.18)] sm:p-8">
        {pending || !result ? (
          <div className="flex flex-col items-center py-6 text-center">
            <div className="relative">
              <span aria-hidden className="absolute inset-0 -m-6 animate-ping rounded-full border border-primary/40" />
              <span aria-hidden className="absolute inset-0 -m-12 animate-ping rounded-full border border-primary/40" style={{ animationDelay: '0.4s' }} />
              <div className="animate-hop">
                <Rudolph style={style} size={132} variant="walker" walking />
              </div>
            </div>
            <p className="mt-8 text-lg font-semibold text-foreground">루돌프가 마을을 수소문하고 있습니다</p>
            <p key={line} className="mt-2 animate-rise text-sm text-muted-foreground">
              {line}
            </p>
          </div>
        ) : (
          <>
            <p className="text-[13px] font-semibold text-brand-ink">탐색 보고</p>
            <h2 className="mt-2 text-2xl font-semibold text-foreground">후보를 {result.candidates.length}분 찾았습니다</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {result.meeting.my_card ? `‘${cardLabel(result.meeting.my_card.title)}’를 들고, ` : ''}궁합이 가장 높은 분의 비서와 먼저 미팅을 잡았습니다.
            </p>
            {result.meeting.engine === 'instant' && (
              <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-brand-tint px-3.5 py-3 text-[13px] leading-relaxed text-foreground">
                <Mail className="mt-0.5 size-4 shrink-0 text-brand-ink" />
                <span>
                  <b className="font-semibold text-brand-ink">시연 모드</b> · 미팅을 바로 마쳤고, 매칭 메일을 방금 보냈습니다. 메일함을 확인해 주세요.
                </span>
              </p>
            )}

            <ul className="mt-6 space-y-2.5">
              {result.candidates.map((c, i) => (
                <li
                  key={c.rudolph.user_id}
                  className={cx(
                    'flex animate-rise items-center gap-3.5 rounded-2xl border px-3.5 py-3',
                    i === 0 ? 'border-primary/40 bg-brand-tint' : 'border-border bg-muted',
                  )}
                  style={{ animationDelay: `${i * 120}ms` }}
                >
                  <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-cream">
                    <Rudolph style={c.rudolph.style} size={46} glow={false} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[15px] font-semibold text-foreground">{c.rudolph.nickname}님</span>
                      {i === 0 && <Pill tone="gold">미팅 확정</Pill>}
                    </span>
                    <span className="block truncate text-[12.5px] text-subtle">{c.rudolph.one_liner || c.rudolph.job}</span>
                  </span>
                  <ScoreRing value={c.similarity} size={50} label="" />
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
