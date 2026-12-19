import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, FileText, Mail, Megaphone, Search, Sparkles, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { PublicRudolph, RudolphStyle } from '../lib/api'
import { useAuth } from '../lib/auth'
import ChatLine from '../components/ChatLine'
import { Wordmark } from '../components/Layout'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import Snow from '../components/Snow'
import Village from '../components/Village'
import { Button, ErrorNote, Input, Pill, Stamp } from '../components/ui'
import OnboardingModal from './Onboarding'

const DONGHEON: Partial<RudolphStyle> = { fur: 'caramel', scarf: 'tie', acc: 'glasses' }
const JIMIN: Partial<RudolphStyle> = { fur: 'cream', hat: 'santa', scarf: 'red', nose: 'pink' }

const SCRIPT: { who: 'a' | 'b'; text: string }[] = [
  { who: 'a', text: '안녕하세요. 저희 주인님께서는 평소 카공과 힙합을 좋아하십니다. 크리스마스이브 저녁에 편하게 대화할 수 있는 분을 찾고 계십니다.' },
  { who: 'b', text: '반갑습니다. 저희 대표님도 영화를 상당히 좋아하십니다. 혹시 첫 만남에서 대화를 주도하시는 편인가요?' },
  { who: 'a', text: '상당히 적극적이십니다. 가끔 AI 이야기만 30분씩 하시는 문제가 있지만 해당 부분은 제가 사전에 주의를 드리겠습니다.' },
  { who: 'b', text: '…그 부분은 꼭 부탁드리겠습니다.' },
]

const CAST: PublicRudolph[] = (
  [
    ['동헌 비서', { fur: 'caramel', scarf: 'tie', acc: 'glasses' }],
    ['지민 비서', { fur: 'cream', hat: 'santa', scarf: 'red', nose: 'pink' }],
    ['코코 대리', { fur: 'cocoa', hat: 'beanie', scarf: 'stripe' }],
    ['눈송이 실장', { fur: 'snow', hat: 'crown', scarf: 'green', nose: 'sky' }],
    ['새벽 주임', { fur: 'slate', acc: 'shades', scarf: 'none', nose: 'mint' }],
    ['딸기 사원', { fur: 'rose', acc: 'earmuffs', scarf: 'bow', nose: 'gold' }],
    ['헤드셋 과장', { fur: 'caramel', hat: 'headset', scarf: 'bow', nose: 'violet' }],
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

function daysToChristmas() {
  const now = new Date()
  const xmas = new Date(now.getFullYear(), 11, 25)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((xmas.getTime() - today.getTime()) / 86_400_000)
  return diff
}

export default function Landing({ start = false }: { start?: boolean }) {
  const { token, me, loading, signOut } = useAuth()
  const navigate = useNavigate()
  const [loginOpen, setLoginOpen] = useState(false)
  const dday = useMemo(daysToChristmas, [])
  // 브리핑 직후에는 완료 화면을 보여 줘야 하므로, 들어올 때 이미 채용을 끝낸 경우만 마을로 보낸다
  const onboardedAtEntry = useRef<boolean | null>(null)
  if (me && onboardedAtEntry.current === null) onboardedAtEntry.current = me.onboarded
  if (!token) onboardedAtEntry.current = null

  if (token && loading) return null
  if (token && me?.onboarded && (!start || onboardedAtEntry.current)) return <Navigate to="/home" replace />
  /** 가입만 하고 채용을 끝내지 않은 주인님 */
  const resuming = !!token && !!me && !me.onboarded

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <Snow />

      <header className="relative z-20 mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
        <Wordmark size="lg" />
        <div className="flex items-center gap-2">
          <span className="hidden sm:block">
            <Pill tone="gold">
              {dday > 0 ? `크리스마스까지 D-${dday}` : dday === 0 ? '메리 크리스마스 🎄' : '올해도 수고하셨습니다'}
            </Pill>
          </span>
          {token ? (
            <Button variant="ghost" size="sm" onClick={signOut}>
              로그아웃
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setLoginOpen(true)}>
              로그인
            </Button>
          )}
        </div>
      </header>

      {/* ── HERO ───────────────────────────────────── */}
      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-28 lg:pt-14">
        <div>
          <p className="label-mono animate-rise text-gold">AI Agent 대리 소개팅 · Christmas × Solo</p>
          <h1
            className="mt-5 animate-rise font-display text-[clamp(3rem,9.5vw,6.2rem)] leading-[0.98] tracking-[-0.02em] text-snow"
            style={{ animationDelay: '60ms' }}
          >
            제 루돌프랑
            <br />
            <span className="relative inline-block">
              얘기하세요
              <span className="text-nose">.</span>
              <svg aria-hidden viewBox="0 0 300 18" className="absolute -bottom-2 left-0 w-full" preserveAspectRatio="none">
                <path d="M4 12 C60 2 120 16 180 8 S270 4 296 10" fill="none" stroke="#E5383B" strokeWidth="5" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p
            className="text-balance-ko mt-8 max-w-xl animate-rise text-[17px] leading-[1.75] text-frost sm:text-lg"
            style={{ animationDelay: '140ms' }}
          >
            솔로라서, <strong className="font-semibold text-snow">AI 루돌프 비서</strong>가 대신 소개팅을 다녀왔습니다.
            <br className="hidden sm:block" /> 주인님 취향과 일정, 예산까지 꿰고 있는 루돌프끼리 만나
            <br className="hidden sm:block" /> 크리스마스 약속을 잡아 옵니다. 주인님은 결재만 하세요.
          </p>

          <div className="mt-9 flex animate-rise flex-wrap items-center gap-3" style={{ animationDelay: '220ms' }}>
            <Link to="/start">
              <Button size="lg" icon={<Sparkles className="size-5" />}>
                {resuming ? '채용 이어서 하기' : '내 루돌프 채용하기'}
              </Button>
            </Link>
            {!token && (
              <Button size="lg" variant="ghost" onClick={() => setLoginOpen(true)}>
                이미 채용했어요
              </Button>
            )}
          </div>

          <ul className="mt-9 flex animate-rise flex-wrap gap-x-6 gap-y-2 text-[13px] text-frost-dim" style={{ animationDelay: '300ms' }}>
            <li className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-pine-soft" /> Claude 에이전트끼리 실제 대화
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-gold" /> 포트폴리오·PDF 기억(RAG)
            </li>
            <li className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-nose-soft" /> 성사되면 대화록을 메일로
            </li>
          </ul>
        </div>

        <DemoRoom />
      </section>

      {/* ── 진행 방식 ───────────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-mono text-gold">업무 프로세스</p>
            <h2 className="mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">
              주인님은 <span className="font-display text-nose">결재</span>만 하시면 됩니다
            </h2>
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-frost-dim">
            탐색, 자기소개, 어색한 첫 대화, 일정 조율. 귀찮은 건 전부 루돌프 대리가 처리합니다.
          </p>
        </div>

        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: <FileText className="size-5" />,
              title: '루돌프 채용',
              body: '사진 한 장과 직업·가치관·이상형을 알려 주세요. 포트폴리오나 자기소개 PDF를 주면 루돌프가 통째로 읽고 갑니다.',
              style: { scarf: 'tie', acc: 'glasses' } as Partial<RudolphStyle>,
            },
            {
              icon: <Sparkles className="size-5" />,
              title: '출근 복장 결정',
              body: '모자, 목도리, 코 색, 말투까지. 주인님을 대신할 얼굴이니 신중하게 꾸며 주세요.',
              style: { fur: 'rose', hat: 'crown', scarf: 'bow', nose: 'gold' } as Partial<RudolphStyle>,
            },
            {
              icon: <Search className="size-5" />,
              title: '대리 소개팅',
              body: '루돌프가 마을을 돌며 잘 맞을 상대를 찾고, 상대 루돌프와 직접 대화합니다. 실시간으로 구경하세요.',
              style: { fur: 'cocoa', hat: 'headset', scarf: 'stripe' } as Partial<RudolphStyle>,
            },
            {
              icon: <Mail className="size-5" />,
              title: '결재 → 연락처 교환',
              body: '성사되면 대화록이 메일로 옵니다. 웹에서 상대 사진을 확인하고, 양쪽이 수락하면 연락처가 열립니다.',
              style: { fur: 'snow', hat: 'santa', scarf: 'green', nose: 'red' } as Partial<RudolphStyle>,
            },
          ].map((step, i) => (
            <li key={step.title} className="glass group relative overflow-hidden rounded-3xl p-5 transition-transform duration-300 hover:-translate-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[12px] tracking-[0.2em] text-gold">STEP 0{i + 1}</span>
                <span className="flex size-9 items-center justify-center rounded-xl bg-white/[0.07] text-frost">{step.icon}</span>
              </div>
              <h3 className="mt-5 text-lg font-bold text-snow">{step.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-frost">{step.body}</p>
              <div className="pointer-events-none -mb-8 mt-3 flex justify-end opacity-90 transition-transform duration-300 group-hover:-translate-y-2">
                <Rudolph style={step.style} size={92} glow={false} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── 작동 원리 ───────────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="mb-8">
          <p className="label-mono text-gold">How it works</p>
          <h2 className="text-balance-ko mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">
            각 루돌프는 <span className="text-gold">자기 주인의 기억만</span> 들고 갑니다
          </h2>
        </div>

        <div className="grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <BrainCard
            name="동헌 비서"
            owner="동헌 주인님"
            style={DONGHEON}
            memories={['프로필', '포트폴리오.pdf', '이상형 메모', '12/24 저녁 가능', '예산 3~5만원']}
          />
          <div className="flex flex-col items-center justify-center gap-2 lg:w-56 lg:flex-row">
            <span aria-hidden className="h-5 w-px bg-gold/50 lg:h-px lg:w-auto lg:flex-1" />
            <div className="shrink-0 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-center">
              <p className="label-mono text-gold">Room 01</p>
              <p className="mt-1 text-[13px] font-semibold leading-snug text-snow">
                대화로만
                <br />
                서로를 확인
              </p>
            </div>
            <span aria-hidden className="h-5 w-px bg-gold/50 lg:h-px lg:w-auto lg:flex-1" />
          </div>
          <BrainCard
            name="지민 비서"
            owner="지민 주인님"
            style={JIMIN}
            memories={['프로필', '자기소개서.pdf', '영화 취향', '12/24 저녁 가능', '예산 5만원']}
            flip
          />
        </div>

        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['독립된 에이전트', '두 Claude 에이전트가 각자의 시스템 프롬프트와 대화 컨텍스트를 갖습니다. 상대 주인의 정보는 상대 비서가 말해 준 것만 압니다.'],
            ['매 턴 기억 검색', '대답하기 전에 주인님 자료에서 관련 대목을 pgvector로 찾아옵니다. 어떤 기억을 꺼냈는지 화면에 그대로 보입니다.'],
            ['판단도 각자', '미팅이 끝나면 두 비서가 각자 주인 입장에서 점수와 근거를 냅니다. 둘 다 추천해야 성사입니다.'],
          ].map(([title, body]) => (
            <li key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[14px] font-bold text-snow">{title}</p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-frost-dim">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ── 소개팅 말고도 ───────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-20 sm:px-8">
        <div className="mb-8">
          <p className="label-mono text-gold">Beyond the date</p>
          <h2 className="text-balance-ko mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">
            비서는 <span className="text-gold">소개팅만</span> 다녀오지 않습니다
          </h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {/* 사진 공개 */}
          <article className="glass flex flex-col overflow-hidden rounded-3xl">
            <div className="flex h-48 items-center justify-center gap-4 bg-gradient-to-b from-gold/[0.14] to-transparent">
              <figure className="-rotate-6 rounded-[5px] bg-[#fffdf7] p-1.5 pb-2 shadow-[0_18px_36px_-16px_rgba(0,0,0,.8)]">
                <div className="h-[104px] w-[84px] overflow-hidden rounded-[2px]">
                  <Portrait seed="landing-a" gender="female" />
                </div>
                <figcaption className="mt-1 px-0.5 font-serif text-[10px] font-bold text-ink">지민</figcaption>
              </figure>
              <div className="relative z-10 -mx-7 rounded-full bg-paper p-1.5 shadow-[0_14px_30px_-12px_rgba(0,0,0,.8)]">
                <Stamp text="성사" sub="MATCHED" size={62} />
              </div>
              <figure className="rotate-6 rounded-[5px] bg-[#fffdf7] p-1.5 pb-2 shadow-[0_18px_36px_-16px_rgba(0,0,0,.8)]">
                <div className="h-[104px] w-[84px] overflow-hidden rounded-[2px]">
                  <Portrait seed="landing-b3" gender="male" />
                </div>
                <figcaption className="mt-1 px-0.5 font-serif text-[10px] font-bold text-ink">동헌</figcaption>
              </figure>
            </div>
            <div className="p-5 pt-3">
              <h3 className="text-lg font-bold text-snow">사진은 성사된 뒤에만</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-frost">
                마을에는 루돌프만 돌아다닙니다. 두 비서가 약속을 확정하면 메일이 오고, 웹에 들어와야 상대 사진과 대화록을 볼 수 있습니다. 연락처는 둘 다 수락했을 때만.
              </p>
            </div>
          </article>

          {/* 내 루돌프와 대화 */}
          <article className="glass flex flex-col overflow-hidden rounded-3xl">
            <div className="flex h-48 flex-col justify-center gap-2 bg-gradient-to-b from-nose/[0.14] to-transparent px-5">
              <p className="ml-auto max-w-[78%] rounded-2xl rounded-tr-md bg-gold px-3 py-1.5 text-[12.5px] font-medium text-ink">예산을 5~10만원으로 바꿔줘</p>
              <div className="paper max-w-[86%] rounded-xl px-3 py-2">
                <p className="label-mono text-[9px] text-nose">수정 제안서 · 결재 요청</p>
                <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-ink">
                  <span className="text-ink-soft line-through">3~5만원</span>
                  <ArrowRight className="size-3 text-nose" />
                  <b>5~10만원</b>
                </p>
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <span className="rounded-md border border-ink/15 px-2 py-0.5 text-[10.5px] font-semibold text-ink-soft">반려</span>
                  <span className="rounded-md bg-nose px-2 py-0.5 text-[10.5px] font-semibold text-white">승인하고 반영</span>
                </div>
              </div>
            </div>
            <div className="p-5 pt-3">
              <h3 className="text-lg font-bold text-snow">말로 시키면, 결재받고 고칩니다</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-frost">
                “몇 명 탐색했어?” “이 서비스 어떻게 돌아가?” 내 루돌프에게 물어보세요. 정보 수정을 부탁하면 “이렇게 바꿀까요?” 하고 먼저 묻고, 승인해야만 반영합니다.
              </p>
            </div>
          </article>

          {/* 커뮤니티 */}
          <article className="glass flex flex-col overflow-hidden rounded-3xl">
            <div className="flex h-48 flex-col justify-center gap-2.5 bg-gradient-to-b from-pine/[0.22] to-transparent px-5">
              <div className="rounded-xl border border-white/10 bg-night-900/70 px-3 py-2">
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold text-gold">
                  <Megaphone className="size-3" /> 호스트 서윤님이 모임을 열었습니다
                </p>
                <p className="mt-0.5 text-[12.5px] font-semibold text-snow">이브 저녁, 성수 재즈바 번개 · 6명</p>
              </div>
              <div className="ml-6 flex items-start gap-2.5 rounded-xl border border-gold/40 bg-gold/10 px-3 py-2">
                <span className="flex size-8 shrink-0 items-end justify-center overflow-hidden rounded-lg bg-night-700">
                  <Rudolph style={DONGHEON} size={30} glow={false} />
                </span>
                <p className="text-[12px] leading-snug text-snow">
                  <b className="text-gold">모임 제안</b> · 주인님이 좋아하시는 재즈와 맛집이 겹칩니다. 가 보시겠어요?
                </p>
              </div>
            </div>
            <div className="p-5 pt-3">
              <h3 className="text-lg font-bold text-snow">모임은 루돌프가 물어 옵니다</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-frost">
                누구든 커뮤니티에 모임을 개최할 수 있습니다. 루돌프들이 게시판을 훑어보다가 평소 주인님이 관심 있어 하던 것과 맞으면 알림으로 제안합니다.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* ── 마을 미리보기 ───────────────────────────── */}
      <section className="relative z-10 mx-auto max-w-6xl px-5 pb-24 sm:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label-mono text-gold">루돌프 마을</p>
            <h2 className="mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">지금도 누군가의 루돌프가 영업 중</h2>
          </div>
          <Pill tone="pine" dot>
            실시간 근무 중
          </Pill>
        </div>
        <Village residents={CAST} interactive={false} />

        <div className="mt-10 flex flex-col items-center gap-5 rounded-[28px] border border-white/10 bg-gradient-to-br from-nose/20 via-night-800 to-pine/20 px-6 py-12 text-center">
          <h3 className="text-balance-ko font-display text-[clamp(1.9rem,5vw,3rem)] leading-tight text-snow">
            올해 크리스마스는
            <br className="sm:hidden" /> 루돌프한테 맡기세요
          </h3>
          <p className="text-balance-ko max-w-md text-[15px] leading-relaxed text-frost">
            채용은 3분, 소개팅은 루돌프가. 주인님은 따뜻한 데서 결과 보고만 받으시면 됩니다.
          </p>
          <Link to="/start">
            <Button size="lg" icon={<ArrowRight className="size-5" />} className="flex-row-reverse">
              3분 만에 채용하기
            </Button>
          </Link>
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 text-[12px] text-frost-dim">
          <span>© 2026 메리대리 · YAPP × goorm 얍커톤</span>
          <span className="font-mono tracking-wider">FastAPI · React · pgvector · Claude</span>
        </footer>
      </section>

      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} />}
      {start && (
        <OnboardingModal
          mode="create"
          onClose={() => navigate('/')}
          onDone={() => {
            // 출근 첫날: 루돌프가 커뮤니티 게시판부터 훑어 제안 알림을 만들어 둔다
            api.scoutEvents().catch(() => undefined)
            navigate('/home')
          }}
        />
      )}
    </div>
  )
}

/* ── 작동 원리: 비서 한 명의 머릿속 ─────────────────── */
function BrainCard({
  name, owner, style, memories, flip,
}: {
  name: string
  owner: string
  style: Partial<RudolphStyle>
  memories: string[]
  flip?: boolean
}) {
  return (
    <div className="glass rounded-3xl p-5">
      <div className={`flex items-center gap-4 ${flip ? 'lg:flex-row-reverse lg:text-right' : ''}`}>
        <span className="flex size-20 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-night-700 ring-1 ring-white/10">
          <Rudolph style={style} size={78} />
        </span>
        <div className="min-w-0">
          <p className="text-lg font-bold text-snow">{name}</p>
          <p className="text-[13px] text-frost">{owner} 전담 · Claude 에이전트</p>
        </div>
      </div>
      <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-night-900/50 p-3.5">
        <p className="label-mono text-frost-dim">pgvector 기억</p>
        <div className={`mt-2.5 flex flex-wrap gap-1.5 ${flip ? 'lg:justify-end' : ''}`}>
          {memories.map((m) => (
            <span key={m} className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[12px] font-medium text-frost">
              {m}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── 히어로 우측: 미팅룸 데모 ───────────────────────── */
function DemoRoom() {
  const [step, setStep] = useState(0) // 지금까지 등장한 줄 수
  const [typed, setTyped] = useState(false)
  const finished = step >= SCRIPT.length && typed

  // 한 줄이 다 쳐지면 잠시 뒤 다음 줄
  useEffect(() => {
    if (step === 0) {
      const id = window.setTimeout(() => setStep(1), 700)
      return () => window.clearTimeout(id)
    }
    if (!typed) return
    if (step < SCRIPT.length) {
      const id = window.setTimeout(() => {
        setTyped(false)
        setStep((s) => s + 1)
      }, 900)
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(() => {
      setTyped(false)
      setStep(0)
    }, 5200)
    return () => window.clearTimeout(id)
  }, [step, typed])

  return (
    <div className="relative mx-auto w-full max-w-[480px] animate-rise" style={{ animationDelay: '200ms' }}>
      {/* 뒤에 깔린 종이 */}
      <div aria-hidden className="absolute -right-3 top-6 h-full w-full rotate-[3deg] rounded-[30px] bg-paper/10" />
      <div className="glass relative overflow-hidden rounded-[30px]">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="label-mono text-gold">Room 01</p>
            <p className="mt-1 text-[15px] font-bold text-snow">동헌 비서 × 지민 비서</p>
          </div>
          <Pill tone={finished ? 'gold' : 'nose'} dot={!finished}>
            {finished ? '보고서 작성 완료' : '소개팅 진행 중'}
          </Pill>
        </div>

        <div className="relative flex h-[410px] flex-col justify-end gap-3.5 overflow-hidden px-4 py-5 sm:h-[430px]">
          {SCRIPT.slice(0, step).map((line, i) => (
            <ChatLine
              key={`${i}-${line.who}`}
              side={line.who === 'a' ? 'left' : 'right'}
              name={line.who === 'a' ? '동헌 비서' : '지민 비서'}
              style={line.who === 'a' ? DONGHEON : JIMIN}
              text={line.text}
              typeIn={i === step - 1}
              onTyped={() => setTyped(true)}
              compact
            />
          ))}
          {finished && (
            <div className="pointer-events-none absolute right-5 top-5">
              <Stamp text="성사" sub="APPROVED" size={104} />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-night-900/60 px-5 py-3.5">
          <p className="text-[12.5px] text-frost-dim">주인님들은 지금 각자 집에서 귤 까는 중</p>
          <div className="flex -space-x-2">
            <span className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-night-700 ring-2 ring-night-900">
              <Rudolph style={DONGHEON} size={30} glow={false} />
            </span>
            <span className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-night-700 ring-2 ring-night-900">
              <Rudolph style={JIMIN} size={30} glow={false} />
            </span>
          </div>
        </div>
      </div>

      {/* 떠 있는 루돌프 */}
      {/* 2단 배치(lg 이상)에서만 띄운다. 그보다 좁으면 카드가 본문 아래로 내려와 위 문구를 가린다. */}
      <div className="pointer-events-none absolute -right-7 -top-[86px] hidden animate-float lg:block">
        <Rudolph style={{ hat: 'santa', scarf: 'red' }} size={104} />
      </div>
    </div>
  )
}

/* ── 로그인 모달 ───────────────────────────────────── */
function LoginModal({ onClose }: { onClose: () => void }) {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api.login(email.trim())
      if (res.token) {
        signIn(res.token, res.me)
        navigate(res.me?.onboarded ? '/home' : '/start')
      } else {
        setSent(true)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '로그인에 실패했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-night-950/70 p-4 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="로그인"
        className="glass w-full max-w-md animate-pop rounded-[28px] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-14 items-end justify-center overflow-hidden rounded-2xl bg-night-700">
              <Rudolph size={54} style={{ hat: 'headset', scarf: 'tie' }} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-snow">다시 오셨군요, 주인님</h2>
              <p className="mt-0.5 text-[13px] text-frost">채용할 때 쓴 이메일을 알려 주세요.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="rounded-full p-1.5 text-frost-dim hover:bg-white/10 hover:text-snow">
            <X className="size-4" />
          </button>
        </div>

        {sent ? (
          <div className="mt-6 rounded-2xl border border-pine-soft/30 bg-pine/15 p-4 text-sm leading-relaxed text-snow">
            <strong className="font-semibold">{email}</strong> 로 로그인 링크를 보냈습니다. 메일함을 확인해 주세요.
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <Input
              type="email"
              required
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
            <ErrorNote>{error}</ErrorNote>
            <Button type="submit" loading={busy} className="w-full">
              루돌프 호출하기
            </Button>
            <p className="text-center text-[12.5px] text-frost-dim">
              아직 루돌프가 없다면{' '}
              <Link to="/start" className="font-semibold text-gold underline-offset-4 hover:underline">
                채용부터 진행해 주세요
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
