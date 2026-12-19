import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PublicRudolph } from '../lib/api'
import { VILLAGE_MUTTERS } from '../lib/options'
import Rudolph from './Rudolph'
import { cx } from './ui'

type Props = {
  residents: PublicRudolph[]
  selectedId?: string | null
  onSelect?: (r: PublicRudolph) => void
  className?: string
  /** 최대 몇 마리까지 걸어다니게 할지 */
  max?: number
  interactive?: boolean
}

// 시드 고정 난수 — 렌더마다 별 위치가 바뀌지 않게
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
function hash(str: string) {
  let h = 7
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 2147483647
  return h || 1
}

const BULB_COLORS = ['#E5383B', '#F4C152', '#4FD1A5', '#5FB4FF', '#FF8FB1']

export default function Village({ residents, selectedId, onSelect, className, max = 14, interactive = true }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1100)

  // 좁은 화면에서는 마릿수를 줄여 이름표가 겹치지 않게 한다
  useEffect(() => {
    const el = box.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const capacity = Math.max(4, Math.min(max, Math.floor(width / 84)))
  const shown = useMemo(() => {
    const mine = residents.filter((r) => r.is_me)
    const others = residents.filter((r) => !r.is_me)
    return [...mine, ...others].slice(0, capacity)
  }, [residents, capacity])

  return (
    <div
      ref={box}
      className={cx(
        'relative isolate h-[340px] w-full overflow-hidden rounded-[28px] border border-white/10 sm:h-[380px]',
        className,
      )}
      style={{ background: 'linear-gradient(180deg,#070d1b 0%,#0f1d38 38%,#1d3560 72%,#35568a 100%)' }}
    >
      <Scenery />
      {shown.map((r, i) => (
        <Walker
          // 보이는 인원이 바뀌면(화면 폭 변화 등) 자리를 다시 고르게 나눈다
          key={`${r.user_id}:${shown.length}`}
          resident={r}
          index={i}
          total={shown.length}
          selected={selectedId === r.user_id}
          onSelect={interactive ? onSelect : undefined}
        />
      ))}
      {/* 전경 눈 언덕 */}
      <svg
        aria-hidden
        viewBox="0 0 1200 60"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[60] h-5 w-full"
      >
        <path d="M0 60 L0 30 C150 6 300 44 480 26 C680 6 820 46 1000 24 C1090 14 1150 22 1200 30 L1200 60 Z" fill="#ffffff" />
      </svg>
    </div>
  )
}

/* ── 배경 ─────────────────────────────────────────────── */
const Scenery = memo(function Scenery() {
  const stars = useMemo(() => {
    const rnd = seeded(20261225)
    return Array.from({ length: 46 }, () => ({
      x: rnd() * 100,
      y: rnd() * 48,
      r: 1 + rnd() * 1.6,
      d: rnd() * 3.2,
    }))
  }, [])
  const bulbs = useMemo(() => Array.from({ length: 21 }, (_, i) => i), [])

  return (
    <>
      {/* 오로라 */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-20 top-2 h-40 opacity-60 blur-2xl"
        style={{
          background:
            'linear-gradient(100deg, transparent 10%, rgba(79,209,165,.35) 35%, rgba(95,180,255,.28) 55%, rgba(167,139,250,.25) 72%, transparent 90%)',
          animation: 'aurora 14s ease-in-out infinite',
        }}
      />
      {/* 별 */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {stars.map((s, i) => (
          <span
            key={i}
            className="absolute animate-twinkle rounded-full bg-white"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r, height: s.r, animationDelay: `${s.d}s` }}
          />
        ))}
      </div>
      {/* 달 */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[9%] top-[13%] size-14 rounded-full sm:size-16"
        style={{
          background: 'radial-gradient(circle at 35% 35%, #fffdf2, #f6e7b4 60%, #e9d28c)',
          boxShadow: '0 0 0 10px rgba(246,231,180,.06), 0 0 60px 18px rgba(246,231,180,.28)',
        }}
      />

      {/* 산 · 마을 · 눈밭 */}
      <svg
        aria-hidden
        viewBox="0 0 1200 400"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <defs>
          <linearGradient id="v-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f3f7fd" />
            <stop offset="1" stopColor="#c8d7ee" />
          </linearGradient>
          <linearGradient id="v-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a9bfe0" />
            <stop offset="1" stopColor="#7f9bc7" />
          </linearGradient>
          <radialGradient id="v-window" cx="50%" cy="50%" r="60%">
            <stop offset="0" stopColor="#fff1b8" />
            <stop offset="1" stopColor="#f4c152" />
          </radialGradient>
        </defs>

        {/* 먼 산 */}
        <path d="M0 262 L120 190 L210 236 L330 150 L470 250 L560 204 L690 262 L800 176 L930 250 L1040 196 L1200 268 L1200 400 L0 400 Z" fill="#1b2f55" />
        <path d="M330 150 L362 174 L346 172 L330 186 L316 172 L300 176 Z M800 176 L828 198 L812 196 L800 208 L786 196 L772 200 Z M120 190 L142 208 L128 207 L118 216 L104 206 Z" fill="#dfe8f6" opacity="0.8" />

        {/* 중간 언덕 */}
        <path d="M0 290 C140 236 300 250 440 276 C600 306 720 240 900 250 C1040 258 1130 276 1200 262 L1200 400 L0 400 Z" fill="url(#v-hill)" />

        {/* 나무들 */}
        {[
          [70, 268, 1.1], [150, 254, 0.8], [300, 262, 0.9], [520, 286, 0.75], [640, 272, 1], [860, 250, 0.85],
          [1010, 256, 1.15], [1130, 268, 0.9],
        ].map(([x, y, k], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
            <rect x="-4" y="-6" width="8" height="18" fill="#3a2a20" />
            <path d="M0 -76 L26 -36 L12 -36 L32 -8 L-32 -8 L-12 -36 L-26 -36 Z" fill="#124a39" />
            <path d="M0 -76 L14 -54 L4 -56 L-6 -50 L-14 -54 Z M-12 -36 L12 -36 L20 -24 L6 -28 L-8 -22 L-20 -24 Z" fill="#eef4fb" />
          </g>
        ))}

        {/* 오두막(미팅룸) 3채 */}
        {[
          [214, 292, 'ROOM 01'],
          [600, 300, 'ROOM 02'],
          [948, 286, 'ROOM 03'],
        ].map(([x, y, label], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <rect x="20" y="-74" width="12" height="26" fill="#5a3b2a" />
            <circle cx="26" cy="-86" r="7" fill="#fff" opacity="0.22">
              <animate attributeName="cy" values="-86;-112" dur="4s" repeatCount="indefinite" begin={`${i * 1.2}s`} />
              <animate attributeName="opacity" values="0.3;0" dur="4s" repeatCount="indefinite" begin={`${i * 1.2}s`} />
            </circle>
            <rect x="-52" y="-44" width="104" height="60" rx="4" fill="#6b4630" />
            <path d="M-52 -30 h104 M-52 -14 h104 M-52 2 h104" stroke="#573726" strokeWidth="2" />
            <path d="M-64 -42 L0 -86 L64 -42 Z" fill="#8b2f2f" />
            <path d="M-64 -42 L0 -86 L64 -42 L52 -44 L0 -78 L-52 -44 Z" fill="#f4f8fd" />
            <rect x="-38" y="-30" width="24" height="24" rx="3" fill="url(#v-window)" />
            <path d="M-26 -30 v24 M-38 -18 h24" stroke="#6b4630" strokeWidth="2.5" />
            <rect x="14" y="-30" width="24" height="24" rx="3" fill="url(#v-window)" />
            <path d="M26 -30 v24 M14 -18 h24" stroke="#6b4630" strokeWidth="2.5" />
            <rect x="-10" y="-22" width="20" height="38" rx="3" fill="#3f2a1e" />
            <circle cx="5" cy="-2" r="1.8" fill="#f4c152" />
            <circle cx="0" cy="-34" r="7" fill="#1f7a5c" />
            <circle cx="0" cy="-34" r="2.4" fill="#e5383b" />
            <g transform="translate(0 -98)">
              <rect x="-34" y="-11" width="68" height="20" rx="5" fill="#0c1628" opacity="0.82" />
              <text x="0" y="3.5" textAnchor="middle" fontFamily="DM Mono, monospace" fontSize="10" letterSpacing="1.5" fill="#f4c152">
                {label}
              </text>
            </g>
          </g>
        ))}

        {/* 눈밭 */}
        <path d="M0 316 C180 292 340 312 520 306 C720 298 860 318 1040 304 C1110 298 1160 300 1200 304 L1200 400 L0 400 Z" fill="url(#v-ground)" />
        <path d="M120 344 q40 -8 80 0 M520 366 q50 -9 100 0 M860 340 q36 -7 72 0" stroke="#b5c8e6" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.7" />
      </svg>

      {/* 꼬마전구 */}
      <svg aria-hidden viewBox="0 0 1200 70" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12 w-full">
        <path d="M0 6 Q150 54 300 12 T600 12 T900 12 T1200 6" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12">
        {bulbs.map((i) => {
          const t = (i + 0.5) / bulbs.length
          const seg = (t * 4) % 1
          const y = 6 + Math.sin(seg * Math.PI) * 24
          const color = BULB_COLORS[i % BULB_COLORS.length]
          return (
            <span
              key={i}
              className="absolute size-2 animate-bulb rounded-full"
              style={{
                left: `${t * 100}%`,
                top: y,
                background: color,
                boxShadow: `0 0 10px 2px ${color}`,
                animationDelay: `${(i % 5) * 0.4}s`,
              }}
            />
          )
        })}
      </div>
    </>
  )
})

/* ── 걸어다니는 루돌프 한 마리 ────────────────────────── */
function Walker({
  resident,
  index,
  total,
  selected,
  onSelect,
}: {
  resident: PublicRudolph
  index: number
  total: number
  selected: boolean
  onSelect?: (r: PublicRudolph) => void
}) {
  const rnd = useRef(seeded(hash(resident.user_id))).current
  const lane = useMemo(() => index % 3, [index])
  const [x, setX] = useState(() => {
    const slot = (index + 0.5) / Math.max(total, 1)
    return 6 + slot * 84 + (rnd() - 0.5) * 6
  })
  const [duration, setDuration] = useState(0)
  const [walking, setWalking] = useState(false)
  const [flip, setFlip] = useState(() => rnd() > 0.5)
  const [mutter, setMutter] = useState<string | null>(null)
  const xRef = useRef(x)

  useEffect(() => {
    let alive = true
    let timers: number[] = []
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => alive && fn(), ms)
      timers.push(id)
    }

    const wander = () => {
      const target = Math.max(4, Math.min(90, xRef.current + (Math.random() - 0.5) * 44))
      const dist = Math.abs(target - xRef.current)
      const ms = 900 + dist * 190
      setFlip(target < xRef.current)
      setDuration(ms)
      setWalking(true)
      setX(target)
      xRef.current = target
      later(() => setWalking(false), ms)
      later(wander, ms + 1800 + Math.random() * 5200)
    }
    // 주민마다 다른 지점에서 시작해 차례로 돌려 말한다 (여럿이 같은 말을 동시에 하지 않게)
    let mutterIndex = hash(resident.user_id) % VILLAGE_MUTTERS.length
    const talk = () => {
      mutterIndex = (mutterIndex + 1 + Math.floor(Math.random() * 3)) % VILLAGE_MUTTERS.length
      setMutter(VILLAGE_MUTTERS[mutterIndex])
      later(() => setMutter(null), 2800)
      later(talk, 9000 + Math.random() * 12000)
    }

    later(wander, 600 + Math.random() * 4000)
    later(talk, 1500 + Math.random() * 9000)
    return () => {
      alive = false
      timers.forEach((id) => window.clearTimeout(id))
      timers = []
    }
  }, [])

  const bottom = [74, 50, 28][lane]
  const scale = [0.74, 0.88, 1][lane]
  const size = resident.is_me ? 86 : 74
  const meeting = resident.status === 'meeting'

  return (
    <div
      className="absolute"
      style={{
        left: `${x}%`,
        bottom,
        zIndex: 20 + lane * 10 + (resident.is_me ? 5 : 0),
        transition: `left ${duration}ms linear`,
        transform: `translateX(-50%) scale(${scale})`,
        transformOrigin: 'bottom center',
      }}
    >
      {/* 말풍선 */}
      {(mutter || meeting) && (
        <div className="pointer-events-none absolute -top-7 left-1/2 z-10 -translate-x-1/2 animate-pop whitespace-nowrap">
          <span
            className={cx(
              'relative inline-block rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg',
              meeting ? 'bg-nose text-white' : 'bg-white text-ink',
            )}
          >
            {meeting ? '소개팅 중 💬' : mutter}
            <span
              className={cx(
                'absolute left-1/2 top-full size-2 -translate-x-1/2 -translate-y-1 rotate-45',
                meeting ? 'bg-nose' : 'bg-white',
              )}
            />
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={onSelect ? () => onSelect(resident) : undefined}
        tabIndex={onSelect ? 0 : -1}
        aria-label={`${resident.rudolph_name} (${resident.nickname}님의 루돌프)`}
        className={cx(
          'group relative block bg-transparent p-0 outline-none',
          onSelect ? 'cursor-pointer' : 'cursor-default',
        )}
      >
        {(resident.is_me || selected) && (
          <span
            aria-hidden
            className={cx(
              'absolute bottom-0 left-1/2 h-4 w-16 -translate-x-1/2 rounded-[50%] blur-[2px]',
              resident.is_me ? 'bg-gold/80' : 'bg-white/70',
            )}
          />
        )}
        <div className={cx(walking && 'animate-hop')}>
          <div style={{ transform: flip ? 'scaleX(-1)' : undefined }} className="transition-transform duration-200 group-hover:-translate-y-1">
            <Rudolph style={resident.style} size={size} variant="walker" walking={walking} glow={false} />
          </div>
        </div>
        <span
          className={cx(
            'absolute left-1/2 top-full mt-0.5 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold tracking-tight shadow',
            resident.is_me ? 'bg-gold text-ink' : selected ? 'bg-white text-ink' : 'bg-night-900/80 text-snow',
          )}
        >
          {resident.is_me ? `★ ${resident.rudolph_name}` : resident.rudolph_name}
        </span>
      </button>
    </div>
  )
}
