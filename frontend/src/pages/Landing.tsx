import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronDown, MapPin, Users, X } from 'lucide-react'
import { api } from '../lib/api'
import type { Me, PublicRudolph, RudolphStyle } from '../lib/api'
import { useAuth } from '../lib/auth'
import { categoryIcon } from '../lib/options'
import GoogleSignIn from '../components/GoogleSignIn'
import { daysToChristmas, Wordmark } from '../components/Layout'
import Modal from '../components/Modal'
import Village, { VillageBadges } from '../components/Village'
import { asset, Button, cx, Img, Pill, prefersReducedMotion, TypingDots } from '../components/ui'
import OnboardingModal from './Onboarding'

// 랜딩 시연용 대화 (실제 주민 아님)
const ROOM = {
  left: { name: '동헌 비서', sprite: 'r-scarf' },
  right: { name: '지민 비서', sprite: 'r-beanie' },
  chat: [
    { side: 'l', text: '안녕하세요. 저희 주인님께서는 평소 카공과 힙합을 좋아하십니다. 크리스마스이브 저녁에 편하게 대화할 수 있는 분을 찾고 계십니다.' },
    { side: 'r', text: '반갑습니다. 저희 대표님도 영화를 상당히 좋아하십니다. 혹시 첫 만남에서 대화를 주도하시는 편인가요?' },
    { side: 'l', text: '상당히 적극적이십니다. 가끔 AI 이야기만 30분씩 하시는 문제가 있지만 해당 부분은 제가 사전에 주의를 드리겠습니다.' },
    { side: 'r', text: '…그 부분은 꼭 부탁드리겠습니다.' },
  ] as { side: 'l' | 'r'; text: string }[],
}

const STEPS = [
  { n: '01', title: '루돌프 채용', body: '사진 한 장과 직업, 가치관, 이상형을 알려 주세요. 답변으로 첫 자기소개서가 만들어지고, 목적별로 여러 장 더 만들 수 있습니다.', icon: 'i-idcard' },
  { n: '02', title: '출근 복장 결정', body: '모자, 목도리, 코 색, 말투까지. 주인님을 대신할 얼굴이니 신중하게 꾸며 주세요.', icon: 'r-santa' },
  { n: '03', title: '대리 소개팅', body: '들려 보낼 자기소개서를 고르면 루돌프가 잘 맞을 상대를 찾아, 상대 루돌프와 직접 대화합니다. 실시간으로 구경하세요.', icon: 'i-mugs' },
  { n: '04', title: '결재 → 연락처 교환', body: '성사되면 대화록이 메일로 옵니다. 읽어 보고 결재하세요. 두 분이 모두 수락하면 사진과 연락처가 열립니다.', icon: 'i-stamp' },
]

// 랜딩 커뮤니티 미리보기 (로그인 전이라 실제 게시판 대신 예시)
const SAMPLE_MEETUPS = [
  { title: '독립영화 상영 후 수다', category: '영화', date: '12/23(수) 19:30', place: '성수동 작은 상영관', count: 3, cap: 6 },
  { title: '크리스마스이브 러닝 크루', category: '운동', date: '12/24(목) 10:00', place: '여의도 한강공원 물빛광장', count: 3, cap: 8 },
  { title: '연말 재즈바 번개', category: '음악', date: '12/26(토) 20:00', place: '성수동 재즈바', count: 3, cap: 6 },
]

const CAST: PublicRudolph[] = (
  [
    ['동헌 비서', { scarf: 'red' }],
    ['지민 비서', { hat: 'beanie' }],
    ['코코 대리', { scarf: 'tie' }],
    ['눈송이 실장', { acc: 'glasses' }],
    ['새벽 주임', { hat: 'santa' }],
    ['딸기 사원', { scarf: 'bow' }],
    ['헤드셋 과장', { hat: 'headset' }],
    ['버터 회장', { hat: 'crown' }],
  ] as [string, Partial<RudolphStyle>][]
).map(([name, style], i) => ({
  user_id: `cast-${i}`,
  nickname: name,
  rudolph_name: name,
  style: { fur: 'caramel', nose: 'red', hat: 'none', scarf: 'none', acc: 'none', ...style },
  tone: 'formal',
  one_liner: '',
  job: '',
  region: '',
  age: null,
  mbti: '',
  is_demo: true,
  is_me: false,
  status: 'idle',
}))

export default function Landing({ start = false }: { start?: boolean }) {
  const { token, me, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  /** 로그인 없이 열려던 화면 (메일 링크 등) — 로그인 뒤 그곳으로 이동 */
  const from = (location.state as { from?: string } | null)?.from
  const resume = from && from.startsWith('/') && from !== '/home' ? from : undefined
  /** login: 다시 온 주인님 · hire: 채용을 시작하려는 주인님 (구글 계정은 같은 버튼) */
  const [auth, setAuth] = useState<'login' | 'hire' | null>(() => (resume ? 'login' : null))
  const [solid, setSolid] = useState(false)
  const [showCta, setShowCta] = useState(false)
  // 브리핑 직후에는 완료 화면을 보여 줘야 하므로, 들어올 때 이미 채용을 끝낸 경우만 마을로 이동
  const onboardedAtEntry = useRef<boolean | null>(null)
  if (me && onboardedAtEntry.current === null) onboardedAtEntry.current = me.onboarded
  if (!token) onboardedAtEntry.current = null

  // 히어로를 지나면 상단 바를 흰 면으로, 하단 진입 버튼을 표시
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      const h = window.innerHeight
      setSolid(y > h - 80)
      const nearEnd = y + h > document.documentElement.scrollHeight - 520
      setShowCta(y > h * 0.8 && !nearEnd)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (token && loading) return null
  if (token && me?.onboarded && (!start || onboardedAtEntry.current)) return <Navigate to={resume ?? '/home'} replace />
  /** 가입만 하고 채용을 끝내지 않은 주인님 */
  const resuming = !!token && !!me && !me.onboarded
  /** 채용 버튼: 로그인 전이면 구글 로그인부터 */
  const hire = () => (token ? navigate('/start') : setAuth('hire'))
  /** 채용 주소로 바로 들어왔는데 로그인 전인 경우 */
  const authMode = auth ?? (start && !token ? 'hire' : null)
  const hireLabel = resuming ? '채용 이어서 하기' : '내 루돌프 채용하기'
  const dDay = daysToChristmas()

  return (
    <div className="bg-surface">
      {/* ── 상단 바: 히어로 위에서는 투명, 스크롤하면 흰 면 ── */}
      <header
        className={cx(
          'fixed inset-x-0 top-0 z-40 border-b transition-[background-color,border-color] duration-300',
          solid ? 'border-border bg-surface/95 backdrop-blur' : 'border-transparent',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 md:px-6">
          <a href="#top" aria-label="메리대리" className={cx('press transition', !solid && 'invert')}>
            <Wordmark />
          </a>
          <div className="flex items-center gap-2">
            {token ? (
              <Button size="sm" variant="ghost" onClick={signOut} className={cx(!solid && 'border-transparent bg-transparent text-white hover:bg-white/10')}>
                로그아웃
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setAuth('login')} className={cx(!solid && 'border-transparent bg-transparent text-white hover:bg-white/10')}>
                로그인
              </Button>
            )}
            <Button size="sm" onClick={hire} className={cx(!solid && 'bg-secondary text-secondary-foreground hover:bg-[#e8eaed]')}>
              {resuming ? '채용 이어서 하기' : '채용하기'}
            </Button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* ── 1. 히어로 ─────────────────────────────── */}
        <section className="relative isolate flex min-h-[100svh] items-end overflow-hidden bg-navy text-white" aria-labelledby="hero-title">
          <img src={asset('photo-hero')} alt="" fetchPriority="high" className="absolute inset-0 -z-10 h-full w-full object-cover object-[70%_50%]" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(17,22,34,0.86)_0%,rgba(17,22,34,0.6)_42%,rgba(17,22,34,0.12)_72%,rgba(17,22,34,0)_100%)]" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[rgba(17,22,34,0.6)] to-transparent" />
          <div className="enter mx-auto flex w-full max-w-[1200px] flex-col items-start gap-6 px-4 pb-20 pt-32 md:px-6 md:pb-28">
            <span className="text-[14px] font-semibold text-white/85">
              AI 비서 대리 소개팅{dDay > 0 ? `, 크리스마스까지 D-${dDay}` : ''}
            </span>
            <h1 id="hero-title" className="text-[30px] font-semibold leading-[1.3] md:text-[44px]">
              올해 크리스마스 소개팅,
              <br />
              루돌프가 대신 다녀옵니다
            </h1>
            <p className="max-w-[520px] text-[16px] leading-relaxed text-white/85">
              취향, 일정, 이상형까지 아는 AI 루돌프 비서끼리 먼저 만나 대화합니다. 잘 맞으면 보고서가 올라오고, 주인님은 결재만 하세요.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button size="lg" className="h-14 px-6" onClick={hire}>
                {hireLabel}
              </Button>
              {!token ? (
                <Button size="lg" variant="ghost" className="h-14 border-transparent bg-transparent px-6 text-white hover:bg-white/10" onClick={() => setAuth('login')}>
                  이미 채용했어요
                </Button>
              ) : (
                <a href="#how" className="press inline-flex h-14 items-center rounded-[10px] px-6 text-base font-semibold text-white hover:bg-white/10">
                  진행 방식 보기
                </a>
              )}
            </div>
          </div>
          <a href="#hook" aria-label="아래로 이동" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-white/70 transition hover:text-white md:block">
            <ChevronDown className="size-6 animate-bounce motion-reduce:animate-none" />
          </a>
        </section>

        {/* ── 2. 귤 까는 동안 비서들이 대화 중 ─────────── */}
        <section id="hook" className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-24 md:gap-14 md:px-6 md:py-32" aria-labelledby="hook-title">
          <h2 id="hook-title" className="text-[28px] font-semibold md:text-[36px]">
            주인님들은 지금
            <br />
            각자 집에서 귤 까는 중
          </h2>
          <div className="grid gap-4 md:grid-cols-2 md:gap-6">
            <div className="relative overflow-hidden rounded-2xl">
              <img src={asset('photo-mandarin')} alt="" loading="lazy" className="h-full min-h-[320px] w-full object-cover" />
            </div>
            <LiveChatCard />
          </div>
          <p className="max-w-[640px] text-[16px] leading-relaxed text-muted-foreground">
            자기소개, 어색한 첫 대화, 일정 조율은 루돌프끼리 끝냅니다. 두 비서가 모두 “잘 맞겠다”고 판단해야 주인님께 보고서가 올라갑니다.
          </p>
        </section>

        {/* ── 3. 진행 방식 ───────────────────────────── */}
        <How />

        {/* ── 4. 루돌프 마을 ─────────────────────────── */}
        <section className="mx-auto flex max-w-[1200px] flex-col gap-10 px-4 py-24 md:px-6 md:py-32" aria-labelledby="village-preview-title">
          <div className="flex max-w-[640px] flex-col gap-4">
            <span className="text-sm font-semibold text-brand-ink">루돌프 마을</span>
            <h2 id="village-preview-title" className="text-[28px] font-semibold md:text-[36px]">
              지금도 누군가의 루돌프가
              <br />
              영업 중입니다
            </h2>
            <p className="text-[16px] leading-relaxed text-muted-foreground">
              채용한 루돌프는 이 마을에서 출근합니다. 마을에는 루돌프만 돌아다니고, 사진은 두 분이 모두 수락한 뒤에만 열립니다.
            </p>
          </div>
          <Village residents={CAST} compact badges={<VillageBadges working={CAST.length} meeting={0} />} />
        </section>

        {/* ── 5. 커뮤니티 ───────────────────────────── */}
        <section className="bg-background" aria-labelledby="comm-title">
          <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-4 py-24 md:grid-cols-[1.1fr_1fr] md:gap-16 md:px-6 md:py-32">
            <div className="min-w-0 overflow-hidden rounded-2xl">
              <img src={asset('photo-jazz')} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
            </div>
            <div className="flex min-w-0 flex-col gap-6">
              <span className="text-sm font-semibold text-brand-ink">커뮤니티</span>
              <h2 id="comm-title" className="text-[28px] font-semibold md:text-[36px]">모임은 루돌프가 물어 옵니다</h2>
              <p className="text-base leading-relaxed text-muted-foreground">
                누구든 커뮤니티에 모임을 열 수 있습니다. 루돌프들이 게시판을 훑어보다가 주인님 관심사와 맞으면 알림으로 제안합니다.
              </p>
              <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface">
                {SAMPLE_MEETUPS.map((m) => (
                  <li key={m.title} className="flex items-center gap-4 px-4 py-4">
                    <Img name={categoryIcon(m.category)} className="size-12 shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-semibold">{m.title}</span>
                      <span className="flex flex-wrap gap-x-3 text-[13px] text-muted-foreground">
                        <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />{m.date}</span>
                        <span className="flex items-center gap-1"><MapPin className="size-3.5" />{m.place}</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold"><Users className="size-3.5" />{m.count}/{m.cap}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── 6. 마지막 CTA ─────────────────────────── */}
        <section className="relative isolate overflow-hidden bg-navy text-white" aria-labelledby="final-title">
          <img src={asset('photo-cocoa')} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-[rgba(17,22,34,0.62)]" />
          <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-6 px-4 py-28 text-center md:py-40">
            <h2 id="final-title" className="text-[28px] font-semibold md:text-[36px]">
              올해 크리스마스는
              <br />
              루돌프한테 맡기세요
            </h2>
            <p className="text-[16px] text-white/85">채용은 3분, 소개팅은 루돌프가. 주인님은 따뜻한 데서 결과 보고만 받으시면 됩니다.</p>
            <Button size="lg" className="mt-2 h-14 px-6" onClick={hire}>
              {resuming ? '채용 이어서 하기' : '3분 만에 채용하기'}
            </Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-10 text-[13px] text-muted-foreground md:flex-row md:items-center md:justify-between md:px-6">
        <span className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-5 w-auto opacity-70" draggable={false} />
          © 2026 메리대리, YAPP × goorm 얍커톤
        </span>
        <span>FastAPI, React, pgvector, Claude. 사진은 AI로 생성한 연출 이미지입니다</span>
      </footer>

      {/* 스크롤하면 나타나는 하단 진입 버튼 */}
      <div
        className={cx(
          'fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[calc(16px+env(safe-area-inset-bottom))] transition-[transform,opacity] duration-500 md:pb-6',
          showCta ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0',
        )}
        aria-hidden={!showCta}
      >
        <Button
          size="lg"
          tabIndex={showCta ? 0 : -1}
          onClick={hire}
          className="h-14 w-full max-w-[400px] px-6 shadow-[0_12px_32px_-12px_rgba(217,48,51,0.55)] md:w-auto md:px-10"
        >
          {resuming ? '채용 이어서 하기' : '3분 만에 채용하기'}
        </Button>
      </div>

      {authMode && !token && (
        <AuthModal
          mode={authMode}
          resume={!!resume}
          onClose={() => {
            setAuth(null)
            // 로그인을 그만두면 기억해 둔 화면도 잊고 첫 화면으로
            if (start || resume) navigate('/', { replace: true, state: null })
          }}
          onSignedIn={(signedIn) => {
            setAuth(null)
            navigate(signedIn.onboarded ? (resume ?? '/home') : '/start', { replace: true, state: null })
          }}
        />
      )}
      {start && token && (
        <OnboardingModal
          mode="create"
          onClose={() => navigate('/')}
          onDone={() => {
            // 출근 첫날: 루돌프가 커뮤니티 게시판부터 훑어 제안 알림 생성
            api.scoutEvents().catch(() => undefined)
            navigate('/home')
          }}
        />
      )}
    </div>
  )
}

/* ── 화면에 들어오면 한 줄씩 이어지는 시연 대화 ─────────── */
function useInView<T extends Element>(threshold = 0.35) {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setSeen(true)
        observer.disconnect()
      },
      { threshold },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [threshold])
  return [ref, seen] as const
}

function LiveChatCard() {
  const [ref, seen] = useInView<HTMLDivElement>(0.4)
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? ROOM.chat.length : 0))
  const done = shown >= ROOM.chat.length
  useEffect(() => {
    if (!seen || done) return
    const id = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 300 : 1300)
    return () => window.clearTimeout(id)
  }, [seen, shown, done])
  return (
    <div ref={ref} className="flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-muted-foreground">ROOM 01</span>
          <span className="text-[18px] font-semibold">
            {ROOM.left.name} × {ROOM.right.name}
          </span>
        </div>
        <Pill tone={done ? 'pine' : 'nose'}>{done ? '성사, 보고서 작성 완료' : '대화 중'}</Pill>
      </div>
      <div className="flex min-h-[340px] flex-col gap-3" aria-live="polite">
        {ROOM.chat.slice(0, shown).map((m, i) => (
          <ChatBubble key={i} side={m.side} sprite={m.side === 'l' ? ROOM.left.sprite : ROOM.right.sprite}>
            {m.text}
          </ChatBubble>
        ))}
        {!done && seen && (
          <div className={cx('flex', ROOM.chat[shown].side === 'r' ? 'justify-end pr-11' : 'pl-11')}>
            <span className="rounded-xl bg-muted px-4 py-3">
              <TypingDots className="text-muted-foreground" />
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

function ChatBubble({ side, sprite, children }: { side: 'l' | 'r'; sprite: string; children: ReactNode }) {
  return (
    <div className={cx('bubble-in flex items-end gap-2', side === 'r' && 'flex-row-reverse')}>
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-cream">
        <span className={cx('block', side === 'r' && '-scale-x-100')}>
          <Img name={sprite} className="size-7" />
        </span>
      </div>
      <p className={cx('max-w-[82%] rounded-xl px-4 py-2.5 text-[14px] leading-relaxed', side === 'l' ? 'rounded-bl-[4px] bg-muted' : 'rounded-br-[4px] bg-brand-tint')}>
        {children}
      </p>
    </div>
  )
}

/* ── 진행 방식: 스크롤에 따라 단계가 바뀌는 고정 패널 ─────── */
function How() {
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLLIElement | null)[]>([])
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    refs.current.forEach((el) => el && observer.observe(el))
    return () => observer.disconnect()
  }, [])
  const step = STEPS[active]
  return (
    <section id="how" className="bg-background" aria-labelledby="how-title">
      <div className="mx-auto max-w-[1200px] px-4 py-24 md:px-6 md:py-32">
        <div className="flex max-w-[640px] flex-col gap-4">
          <span className="text-sm font-semibold text-brand-ink">업무 프로세스</span>
          <h2 id="how-title" className="text-[28px] font-semibold md:text-[36px]">주인님은 결재만 하시면 됩니다</h2>
        </div>
        <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16">
          <div className="hidden md:block">
            <div className="sticky top-28 grid aspect-square place-items-center overflow-hidden rounded-2xl border border-border bg-surface">
              <div key={active} className="bubble-in flex w-full flex-col items-center gap-6 px-10">
                <StepVisual index={active} />
                <Pill tone="nose" className="px-2.5 py-1 text-[13px]">
                  STEP {step.n} {step.title}
                </Pill>
              </div>
              <div className="absolute inset-x-8 bottom-8 flex gap-2" aria-hidden>
                {STEPS.map((_, i) => (
                  <span key={i} className={cx('h-1 flex-1 rounded-full transition', i <= active ? 'bg-primary' : 'bg-border')} />
                ))}
              </div>
            </div>
          </div>
          <ol className="flex flex-col">
            {STEPS.map((st, i) => (
              <li
                key={st.n}
                data-i={i}
                ref={(el) => {
                  refs.current[i] = el
                }}
                className={cx(
                  'flex min-h-[32vh] flex-col justify-center gap-3 border-l-2 py-10 pl-6 transition-colors md:min-h-[46vh]',
                  i === active ? 'border-primary' : 'border-border',
                )}
              >
                <Img name={st.icon} className="size-20 md:hidden" />
                <span className={cx('text-sm font-semibold transition-colors', i === active ? 'text-brand-ink' : 'text-muted-foreground')}>STEP {st.n}</span>
                <h3 className={cx('text-[22px] font-semibold transition-colors md:text-[24px]', i !== active && 'md:text-muted-foreground')}>{st.title}</h3>
                <p className="max-w-[440px] text-[15px] leading-relaxed text-muted-foreground">{st.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

function StepVisual({ index }: { index: number }) {
  if (index === 0)
    return (
      <div className="flex w-full max-w-[340px] flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <div className="grid size-14 place-items-center rounded-xl bg-cream">
            <Img name="r-scarf" className="size-12" />
          </div>
          <div className="flex flex-col">
            <span className="font-semibold">동헌 비서</span>
            <span className="text-[13px] text-muted-foreground">소개팅사업부 정석 비서</span>
          </div>
        </div>
        {[['직업', 'AI 스타트업 백엔드 개발자'], ['가치관', '솔직함, 유머, 자기계발'], ['첨부', '자기소개.pdf']].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 rounded-[8px] bg-muted px-3 py-2 text-[13px]">
            <span className="text-muted-foreground">{k}</span>
            <span className="font-semibold">{v}</span>
          </div>
        ))}
      </div>
    )
  if (index === 1)
    return (
      <div className="grid grid-cols-3 gap-3">
        {['r-scarf', 'r-santa', 'r-beanie', 'r-suit', 'r-glasses'].map((name, k) => (
          <div key={name} className={cx('grid size-24 place-items-center rounded-xl border bg-surface', k === 1 ? 'border-foreground' : 'border-border')}>
            <Img name={name} className="size-20" />
          </div>
        ))}
        <div className="grid size-24 place-items-center rounded-xl border border-border bg-surface text-[13px] font-semibold text-muted-foreground">코 색과 말투</div>
      </div>
    )
  if (index === 2)
    return (
      <div className="relative flex items-end justify-center">
        <Img name="r-scarf" className="idle w-28" />
        <Img name="table" className="-mx-4 w-36" />
        <span className="-scale-x-100">
          <Img name="r-beanie" className="idle w-28 [animation-delay:-1s]" />
        </span>
        <span className="absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-border bg-surface px-4 py-2 text-[13px]">
          혹시 첫 만남에서 대화를 주도하시는 편인가요?
        </span>
      </div>
    )
  return (
    <div className="flex flex-col items-center gap-4">
      <Img name="i-stamp" className="size-36" />
      <Pill tone="pine" className="px-3 py-1 text-[14px]">양쪽 수락, 연락처 공개</Pill>
    </div>
  )
}

/* ── 로그인 · 채용 시작 모달 (구글 계정 하나로) ─────── */
function AuthModal({
  mode,
  resume,
  onClose,
  onSignedIn,
}: {
  mode: 'login' | 'hire'
  /** 로그인 없이 열려던 화면이 있는지 */
  resume: boolean
  onClose: () => void
  onSignedIn: (me: Me) => void
}) {
  const hire = mode === 'hire'
  return (
    <Modal label={hire ? '루돌프 채용 시작' : '로그인'} onClose={onClose} className="sm:max-w-md">
      <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-cream">
              <Img name="r-scarf" className="idle size-14" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">{hire ? '채용 서류, 구글 계정으로 접수합니다' : '다시 오셨군요, 주인님'}</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                {resume
                  ? '로그인하시면 보시던 화면으로 바로 모셔다 드립니다.'
                  : hire
                    ? '비밀번호 없이 구글 계정 하나면 됩니다.'
                    : '채용할 때 쓴 구글 계정으로 들어오세요.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-[10px] p-1.5 text-subtle hover:bg-muted hover:text-foreground">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-6">
          <GoogleSignIn onSignedIn={onSignedIn} />
        </div>

        <ul className="mt-5 space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
          <li>· 처음 오셨다면 이 버튼으로 바로 가입되고, 이어서 채용 절차가 시작됩니다.</li>
          <li>· 구글 계정의 이메일로 소개팅 결과 보고서를 보내 드립니다.</li>
          <li>· 구글에서는 이름과 이메일만 받아 옵니다. 비밀번호는 저희에게 오지 않습니다.</li>
        </ul>
      </div>
    </Modal>
  )
}
