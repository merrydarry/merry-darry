import { useEffect, useMemo, useRef, useState } from 'react'
import type { MutableRefObject, ReactNode } from 'react'
import type { PublicRudolph } from '../lib/api'
import { VILLAGE_MUTTERS } from '../lib/options'
import { rudolphSprite } from './Rudolph'
import { Img, asset, cx, prefersReducedMotion } from './ui'

type Props = {
  residents: PublicRudolph[]
  selectedId?: string | null
  onSelect?: (r: PublicRudolph) => void
  /** 넓은 화면에서 마을 왼쪽 위에 겹쳐 보여 줄 인사말 */
  intro?: ReactNode
  /** 오른쪽 위 근무 현황 배지 */
  badges?: ReactNode
  /** 랜딩처럼 높이를 줄일 때 */
  compact?: boolean
  /** 최대 몇 마리까지 뛰어다니게 할지 */
  max?: number
}

// 앞줄일수록 크게 (bottom %, 크기 비율, 겹침 순서)
const LANES = [
  { bottom: 5, scale: 1, z: 40 },
  { bottom: 13, scale: 0.88, z: 30 },
  { bottom: 22, scale: 0.76, z: 20 },
]

function hash(str: string) {
  let h = 7
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 2147483647
  return h || 1
}

export default function Village({ residents, selectedId, onSelect, intro, badges, compact, max = 10 }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const paused = useRef<string | null>(null)
  const shown = useMemo(() => {
    const mine = residents.filter((r) => r.is_me)
    const others = residents.filter((r) => !r.is_me)
    return [...mine, ...others].slice(0, max)
  }, [residents, max])

  // 모바일은 가로로 밀어 보는 무대 → 처음엔 가운데(카페)부터
  useEffect(() => {
    const el = scrollRef.current
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [])

  return (
    <section aria-label="루돌프 마을" className="relative -mx-4 md:mx-0">
      <div ref={scrollRef} className="no-scrollbar overflow-x-auto overscroll-x-contain md:overflow-visible">
        <div
          className={cx(
            'relative h-[440px] min-w-[860px] overflow-hidden bg-cream [--runner:64px] md:min-w-0 md:rounded-2xl md:[--runner:clamp(64px,6.4vw,96px)]',
            compact ? 'md:h-[clamp(460px,52vh,560px)]' : 'md:h-[clamp(560px,72vh,720px)]',
          )}
        >
          <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[27%] h-[26%] w-full">
            <path d="M0 260 C 180 150 340 170 520 220 S 860 120 1200 210 L1200 400 L0 400Z" fill="#f8f4ec" />
            <path d="M0 320 C 220 240 420 280 640 300 S 1000 230 1200 280 L1200 400 L0 400Z" fill="#fcfaf6" />
          </svg>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[34%] bg-[#fcfaf6]" />

          <Img name="pine-tall" className="sway absolute bottom-[28%] left-[1%] z-[5] w-[9%]" />
          <Img name="house-red" className="absolute bottom-[27%] left-[9%] z-[6] w-[13%]" />
          <Img name="lamp" className="absolute bottom-[27%] left-[24%] z-[6] w-[4%]" />
          <Img name="bench" className="absolute bottom-[26%] left-[30%] z-[6] w-[8%]" />
          <Img name="cafe" className="absolute bottom-[27%] left-[63%] z-[6] w-[13%]" />
          <Img name="house-cream" className="absolute bottom-[27%] right-[5%] z-[5] w-[13%]" />
          <Img name="pine-small" className="sway absolute bottom-[28%] right-[0.5%] z-[4] w-[6%] [animation-delay:-2s]" />
          <Img name="snowman" className="absolute bottom-[3%] left-[3%] z-[50] w-[7%]" />
          <Img name="signpost" className="absolute bottom-[3%] left-[20%] z-[50] w-[7%]" />
          <Img name="mailbox" className="absolute bottom-[3%] right-[15%] z-[50] w-[5%]" />
          <Img name="gifts" className="absolute bottom-[3%] right-[3%] z-[50] w-[8%]" />
          <Img name="table" className="absolute bottom-[17%] left-1/2 z-[25] w-[clamp(96px,11%,150px)] -translate-x-1/2" />

          {shown.map((r, idx) => (
            <Runner
              key={r.user_id}
              resident={r}
              idx={idx}
              paused={paused}
              selected={selectedId === r.user_id}
              onSelect={onSelect}
            />
          ))}
          <Snowfall />

          {intro && <div className="absolute left-10 top-10 z-[60] hidden max-w-[600px] md:block">{intro}</div>}
          {badges && (
            <div className="absolute left-1/2 top-5 z-[60] flex -translate-x-1/2 items-center gap-2 md:left-auto md:right-10 md:top-10 md:translate-x-0 md:flex-col md:items-end">
              {badges}
            </div>
          )}
        </div>
      </div>
      <p className="mt-3 text-center text-[13px] text-muted-foreground">
        <span className="md:hidden">옆으로 밀어서 마을을 둘러보세요. </span>
        {onSelect ? '루돌프를 누르면 누구의 비서인지 보여요' : '마을 루돌프들이 오늘도 주인님 대신 일하는 중입니다'}
      </p>
    </section>
  )
}

/** 마을 오른쪽 위 배지: 근무 중인 마릿수 + 진행 중인 소개팅 */
export function VillageBadges({ working, meeting }: { working: number; meeting: number }) {
  return (
    <>
      <span className="flex items-center gap-2 rounded-[8px] bg-surface px-3 py-1.5 text-[13px] font-semibold">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-mint opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-mint" />
        </span>
        지금 {working}마리 근무 중
      </span>
      {meeting > 0 && (
        <span className="rounded-[8px] bg-primary px-3 py-1.5 text-[13px] font-semibold text-white">소개팅 {meeting}건 진행 중</span>
      )}
    </>
  )
}

/* ── 뛰어다니는 루돌프 한 마리 ────────────────────────── */
function Runner({
  resident: r,
  idx,
  paused,
  selected,
  onSelect,
}: {
  resident: PublicRudolph
  idx: number
  paused: MutableRefObject<string | null>
  selected: boolean
  onSelect?: (r: PublicRudolph) => void
}) {
  const elRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const lane = LANES[idx % LANES.length]
  const seed = hash(r.user_id)
  const state = useRef({ x: 6 + ((idx * 23) % 86), dir: idx % 2 ? -1 : 1, speed: 4 + (seed % 5), restUntil: 0, nextTurn: 0 })
  const [mutter, setMutter] = useState<string | null>(null)
  const meeting = r.status === 'meeting'
  const holdStill = selected || meeting

  // 좌우로 뛰다가 가끔 멈추거나 방향을 바꿈 (requestAnimationFrame으로 위치만 갱신)
  useEffect(() => {
    let raf = 0
    let last: number | undefined
    const still = prefersReducedMotion()
    const step = (t: number) => {
      const s = state.current
      last ??= t
      const dt = Math.min(0.05, (t - last) / 1000)
      last = t
      const resting = holdStill || paused.current === r.user_id || t < s.restUntil || still
      if (!resting) {
        s.x += s.dir * s.speed * dt
        if (s.x > 92) { s.x = 92; s.dir = -1 }
        if (s.x < 2) { s.x = 2; s.dir = 1 }
        if (t > s.nextTurn) {
          s.nextTurn = t + 4000 + Math.random() * 6000
          const roll = Math.random()
          if (roll < 0.3) s.dir *= -1
          else if (roll < 0.55) s.restUntil = t + 900 + Math.random() * 1400
        }
      }
      if (elRef.current) {
        elRef.current.style.left = `${s.x}%`
        elRef.current.style.setProperty('--flip', s.dir < 0 ? '-1' : '1')
      }
      if (imgRef.current) imgRef.current.className = resting ? 'idle block w-full' : 'hop block w-full'
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [holdStill, paused, r.user_id])

  // 주민마다 다른 지점에서 시작해 혼잣말 (여럿이 같은 말을 동시에 하지 않게)
  useEffect(() => {
    if (meeting) return
    let alive = true
    const timers: number[] = []
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => alive && fn(), ms))
    let mutterIndex = seed % VILLAGE_MUTTERS.length
    const talk = () => {
      mutterIndex = (mutterIndex + 1 + Math.floor(Math.random() * 3)) % VILLAGE_MUTTERS.length
      setMutter(VILLAGE_MUTTERS[mutterIndex])
      later(() => setMutter(null), 2800)
      later(talk, 9000 + Math.random() * 12000)
    }
    later(talk, 1500 + Math.random() * 9000)
    return () => {
      alive = false
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [meeting, seed])

  const label = r.is_me ? `내 비서 ${r.rudolph_name}` : meeting ? `${r.rudolph_name} · 소개팅 중` : mutter ?? r.rudolph_name
  const showLabel = r.is_me || selected || meeting || !!mutter

  return (
    <div
      ref={elRef}
      className="absolute"
      style={{ bottom: `${lane.bottom}%`, zIndex: lane.z + (r.is_me ? 5 : 0), width: `calc(var(--runner) * ${r.is_me ? 1.08 : lane.scale})` }}
      onMouseEnter={() => (paused.current = r.user_id)}
      onMouseLeave={() => paused.current === r.user_id && (paused.current = null)}
    >
      <button
        type="button"
        onClick={onSelect ? () => onSelect(r) : undefined}
        tabIndex={onSelect ? 0 : -1}
        aria-label={`${r.rudolph_name}, ${r.nickname} 주인님의 비서`}
        className={cx(
          'group relative block w-full rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
          onSelect ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        <span
          className={cx(
            'absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[12px] font-semibold transition',
            r.is_me || meeting ? 'bg-primary text-white' : 'bg-surface',
            !showLabel && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
          )}
        >
          {showLabel ? label : r.rudolph_name}
        </span>
        <span className="block" style={{ transform: 'scaleX(var(--flip))' }}>
          <img ref={imgRef} src={asset(rudolphSprite(r.style))} alt="" draggable={false} className="hop block w-full" />
        </span>
        <span
          className={cx(
            'absolute -bottom-1 left-1/2 h-3 w-3/4 -translate-x-1/2 rounded-[50%] blur-[3px]',
            selected ? 'bg-primary/40' : 'bg-navy/15',
          )}
        />
      </button>
    </div>
  )
}

function Snowfall() {
  const flakes = useMemo(
    () =>
      Array.from({ length: 32 }, (_, i) => ({
        left: `${(i * 29) % 100}%`,
        size: 2 + ((i * 7) % 4) * 2,
        dur: 8 + ((i * 13) % 9),
        delay: -((i * 3) % 12),
        opacity: 0.5 + ((i * 11) % 5) / 10,
      })),
    [],
  )
  return (
    <div aria-hidden className="snowfall pointer-events-none absolute inset-0 z-[45] overflow-hidden">
      {flakes.map((f, i) => (
        <span
          key={i}
          style={{ left: f.left, width: f.size, height: f.size, opacity: f.opacity, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s` }}
        />
      ))}
    </div>
  )
}
