import { useId } from 'react'
import type { RudolphStyle } from '../lib/api'
import { DEFAULT_STYLE, FUR, NOSE } from '../lib/options'

type Props = {
  style?: Partial<RudolphStyle> | null
  size?: number
  /** bust: 상반신 초상 · walker: 마을을 걸어다니는 전신 */
  variant?: 'bust' | 'walker'
  /** walker 전용: 걷는 중이면 다리가 움직인다 */
  walking?: boolean
  /** 말하는 중이면 입이 벌어진다 */
  talking?: boolean
  glow?: boolean
  className?: string
  title?: string
}

const INK = '#1B2233'

export default function Rudolph({
  style,
  size = 120,
  variant = 'bust',
  walking = false,
  talking = false,
  glow = true,
  className,
  title,
}: Props) {
  const s = { ...DEFAULT_STYLE, ...(style ?? {}) }
  const fur = FUR[s.fur] ?? FUR.caramel
  const nose = NOSE[s.nose] ?? NOSE.red
  const uid = useId().replace(/:/g, '')

  const head = <Head s={s} fur={fur} nose={nose} uid={uid} talking={talking} glow={glow} />

  if (variant === 'walker') {
    return (
      <svg
        width={size}
        height={size * 1.2}
        viewBox="0 0 200 240"
        className={`${walking ? '' : 'is-idle'} ${className ?? ''}`}
        role="img"
        aria-label={title ?? '루돌프'}
      >
        <Defs uid={uid} nose={nose} />
        {/* 그림자 */}
        <ellipse cx="100" cy="232" rx="52" ry="7" fill="#0A1222" opacity="0.22" />
        {/* 꼬리 */}
        <ellipse cx="146" cy="176" rx="9" ry="7" fill={fur.light} />
        {/* 뒷다리 */}
        <g className="leg-b">
          <rect x="70" y="190" width="15" height="34" rx="7" fill={fur.shade} />
          <rect x="70" y="214" width="15" height="12" rx="5" fill={INK} />
          <rect x="116" y="190" width="15" height="34" rx="7" fill={fur.shade} />
          <rect x="116" y="214" width="15" height="12" rx="5" fill={INK} />
        </g>
        {/* 몸통 */}
        <ellipse cx="100" cy="180" rx="46" ry="30" fill={fur.base} />
        <ellipse cx="100" cy="188" rx="26" ry="18" fill={fur.light} opacity="0.9" />
        {/* 앞다리 */}
        <g className="leg-a">
          <rect x="84" y="194" width="15" height="34" rx="7" fill={fur.base} />
          <rect x="84" y="218" width="15" height="12" rx="5" fill={INK} />
          <rect x="102" y="194" width="15" height="34" rx="7" fill={fur.base} />
          <rect x="102" y="218" width="15" height="12" rx="5" fill={INK} />
        </g>
        {/* 머리 (상반신 좌표계를 축소해서 얹는다) */}
        <g transform="translate(12 -10) scale(0.88)">
          <Neckwear s={s} uid={uid} y={-2} />
          {head}
        </g>
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={className}
      role="img"
      aria-label={title ?? '루돌프'}
    >
      <Defs uid={uid} nose={nose} />
      {/* 어깨 */}
      <path d="M52 204 C52 170 74 150 100 150 C126 150 148 170 148 204 Z" fill={fur.base} />
      <path d="M78 204 C78 182 88 168 100 168 C112 168 122 182 122 204 Z" fill={fur.light} opacity="0.85" />
      <Neckwear s={s} uid={uid} y={0} />
      {head}
    </svg>
  )
}

function Defs({ uid, nose }: { uid: string; nose: { color: string; deep: string } }) {
  return (
    <defs>
      <radialGradient id={`nose-${uid}`} cx="38%" cy="32%" r="75%">
        <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
        <stop offset="22%" stopColor={nose.color} />
        <stop offset="100%" stopColor={nose.deep} />
      </radialGradient>
      <radialGradient id={`glow-${uid}`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor={nose.color} stopOpacity="0.75" />
        <stop offset="100%" stopColor={nose.color} stopOpacity="0" />
      </radialGradient>
      <clipPath id={`scarf-${uid}`}>
        <path d="M60 156 C78 170 122 170 140 156 L146 174 C124 190 76 190 54 174 Z" />
        <path d="M110 176 L130 172 L134 204 L114 204 Z" />
      </clipPath>
    </defs>
  )
}

type HeadProps = {
  s: RudolphStyle
  fur: (typeof FUR)[keyof typeof FUR]
  nose: (typeof NOSE)[keyof typeof NOSE]
  uid: string
  talking: boolean
  glow: boolean
}

function Head({ s, fur, nose, uid, talking, glow }: HeadProps) {
  const eyesHidden = s.acc === 'shades'
  return (
    <g>
      {/* 뿔 */}
      <g fill="none" stroke={fur.antler} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M72 66 C64 50 54 40 50 20" />
        <path d="M59 44 C50 43 42 37 37 28" />
        <path d="M54 32 C58 27 62 22 63 14" />
        <path d="M128 66 C136 50 146 40 150 20" />
        <path d="M141 44 C150 43 158 37 163 28" />
        <path d="M146 32 C142 27 138 22 137 14" />
      </g>

      {/* 귀 */}
      <g>
        <ellipse cx="44" cy="88" rx="17" ry="11" transform="rotate(-24 44 88)" fill={fur.base} />
        <ellipse cx="45" cy="89" rx="10" ry="6" transform="rotate(-24 45 89)" fill="#F4B8B0" opacity="0.85" />
        <ellipse cx="156" cy="88" rx="17" ry="11" transform="rotate(24 156 88)" fill={fur.base} />
        <ellipse cx="155" cy="89" rx="10" ry="6" transform="rotate(24 155 89)" fill="#F4B8B0" opacity="0.85" />
      </g>

      {/* 얼굴 */}
      <path
        d="M100 54 C136 54 154 78 154 106 C154 140 131 156 100 156 C69 156 46 140 46 106 C46 78 64 54 100 54 Z"
        fill={fur.base}
      />
      {/* 이마 음영 + 앞머리 */}
      <path d="M100 54 C118 54 131 60 140 70 C126 64 112 62 100 62 C88 62 74 64 60 70 C69 60 82 54 100 54 Z" fill={fur.shade} opacity="0.55" />
      <path d="M90 56 C92 46 98 42 102 42 C101 47 104 50 110 56 Z" fill={fur.shade} />

      {/* 주둥이 */}
      <ellipse cx="100" cy="128" rx="33" ry="24" fill={fur.light} />

      {/* 볼터치 */}
      <ellipse cx="64" cy="118" rx="9" ry="5.5" fill="#FF8FA3" opacity={s.acc === 'blush' ? 0.85 : 0.38} />
      <ellipse cx="136" cy="118" rx="9" ry="5.5" fill="#FF8FA3" opacity={s.acc === 'blush' ? 0.85 : 0.38} />
      {s.acc === 'blush' && (
        <g stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
          <path d="M60 116 l3 3 M65 115 l3 3 M132 116 l3 3 M137 115 l3 3" />
        </g>
      )}

      {/* 눈 */}
      {!eyesHidden && (
        <g style={{ transformOrigin: '100px 100px' }} className="animate-blink">
          <ellipse cx="78" cy="100" rx="6" ry="7.5" fill={INK} />
          <ellipse cx="122" cy="100" rx="6" ry="7.5" fill={INK} />
          <circle cx="80.2" cy="97" r="2.3" fill="#fff" />
          <circle cx="124.2" cy="97" r="2.3" fill="#fff" />
        </g>
      )}

      {/* 코 */}
      {glow && (
        <circle
          cx="100"
          cy="118"
          r="30"
          fill={`url(#glow-${uid})`}
          className="animate-nose"
          style={{ transformOrigin: '100px 118px' }}
        />
      )}
      <circle cx="100" cy="118" r="14" fill={`url(#nose-${uid})`} />
      <ellipse cx="95" cy="112.5" rx="4.2" ry="2.8" fill="#fff" opacity="0.85" transform="rotate(-24 95 112.5)" />

      {/* 입 */}
      {talking ? (
        <ellipse cx="100" cy="141" rx="6.5" ry="5" fill="#7A2E2E" />
      ) : (
        <path d="M90 137 Q100 146 110 137" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      )}

      {/* 모자 */}
      <Hat s={s} />
      {/* 액세서리 */}
      <Accessory s={s} />
    </g>
  )
}

function Hat({ s }: { s: RudolphStyle }) {
  switch (s.hat) {
    case 'santa':
      return (
        <g>
          <path
            d="M54 70 C56 34 92 14 124 24 C146 31 160 50 164 76 C156 62 146 54 134 52 C138 56 141 60 142 64 C116 58 84 60 54 70 Z"
            fill="#E5383B"
          />
          <path d="M124 24 C146 31 160 50 164 76 C156 62 146 54 134 52 C132 40 130 30 124 24 Z" fill="#C2272A" />
          <rect x="48" y="58" width="102" height="19" rx="9.5" fill="#FFFDF7" transform="rotate(-5 99 67)" />
          <circle cx="165" cy="82" r="11" fill="#FFFDF7" />
        </g>
      )
    case 'beanie':
      return (
        <g>
          <path d="M54 72 C54 30 146 30 146 72 Z" fill="#1F7A5C" />
          <path d="M72 44 L72 70 M88 38 L88 70 M100 36 L100 70 M112 38 L112 70 M128 44 L128 70" stroke="#124A39" strokeWidth="3" opacity="0.55" />
          <rect x="50" y="62" width="100" height="16" rx="8" fill="#2A9A75" />
          <circle cx="100" cy="32" r="10" fill="#FFFDF7" />
        </g>
      )
    case 'headset':
      return (
        <g>
          <path d="M44 100 C40 36 160 36 156 100" fill="none" stroke="#1B2233" strokeWidth="7" strokeLinecap="round" />
          <rect x="34" y="88" width="16" height="30" rx="8" fill="#1B2233" />
          <rect x="150" y="88" width="16" height="30" rx="8" fill="#1B2233" />
          <rect x="37" y="93" width="6" height="20" rx="3" fill="#E5383B" />
          <path d="M42 118 C44 138 60 146 78 144" fill="none" stroke="#1B2233" strokeWidth="4" strokeLinecap="round" />
          <circle cx="80" cy="144" r="5" fill="#1B2233" />
        </g>
      )
    case 'crown':
      return (
        <g>
          <path d="M70 62 L72 32 L86 48 L100 26 L114 48 L128 32 L130 62 Z" fill="#F4C152" stroke="#D99A1C" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="68" y="56" width="64" height="9" rx="4" fill="#D99A1C" />
          <circle cx="100" cy="46" r="4" fill="#E5383B" />
          <circle cx="82" cy="52" r="2.8" fill="#5FB4FF" />
          <circle cx="118" cy="52" r="2.8" fill="#4FD1A5" />
        </g>
      )
    default:
      return null
  }
}

function Accessory({ s }: { s: RudolphStyle }) {
  switch (s.acc) {
    case 'glasses':
      return (
        <g fill="rgba(255,255,255,0.18)" stroke={INK} strokeWidth="3.2">
          <circle cx="78" cy="100" r="14" />
          <circle cx="122" cy="100" r="14" />
          <path d="M92 99 Q100 94 108 99" fill="none" />
          <path d="M64 97 L50 92 M136 97 L150 92" fill="none" strokeLinecap="round" />
        </g>
      )
    case 'shades':
      return (
        <g>
          <rect x="60" y="89" width="36" height="24" rx="10" fill={INK} />
          <rect x="104" y="89" width="36" height="24" rx="10" fill={INK} />
          <path d="M94 97 Q100 93 106 97" fill="none" stroke={INK} strokeWidth="4" />
          <path d="M62 96 L48 92 M138 96 L152 92" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          <path d="M66 95 l10 0 M110 95 l10 0" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.55" />
        </g>
      )
    case 'earmuffs':
      return (
        <g>
          <path d="M42 86 C42 34 158 34 158 86" fill="none" stroke="#FF8FB1" strokeWidth="6" strokeLinecap="round" />
          <circle cx="42" cy="92" r="16" fill="#FFB7CC" />
          <circle cx="42" cy="92" r="9" fill="#FFD9E3" />
          <circle cx="158" cy="92" r="16" fill="#FFB7CC" />
          <circle cx="158" cy="92" r="9" fill="#FFD9E3" />
        </g>
      )
    default:
      return null
  }
}

function Neckwear({ s, uid, y }: { s: RudolphStyle; uid: string; y: number }) {
  const t = `translate(0 ${y})`
  switch (s.scarf) {
    case 'tie':
      return (
        <g transform={t}>
          <path d="M72 156 L100 174 L80 190 Z" fill="#FFFDF7" />
          <path d="M128 156 L100 174 L120 190 Z" fill="#FFFDF7" />
          <path d="M93 172 L107 172 L104.5 183 L95.5 183 Z" fill="#E5383B" />
          <path d="M95.5 183 L104.5 183 L110 204 L90 204 Z" fill="#C2272A" />
        </g>
      )
    case 'bow':
      return (
        <g transform={t}>
          <path d="M72 156 L100 174 L80 190 Z" fill="#FFFDF7" />
          <path d="M128 156 L100 174 L120 190 Z" fill="#FFFDF7" />
          <path d="M100 175 L78 164 L78 188 Z" fill="#E5383B" />
          <path d="M100 175 L122 164 L122 188 Z" fill="#E5383B" />
          <rect x="94" y="169" width="12" height="13" rx="4" fill="#C2272A" />
        </g>
      )
    case 'red':
    case 'green':
    case 'stripe': {
      const main = s.scarf === 'green' ? '#1F7A5C' : '#E5383B'
      const deep = s.scarf === 'green' ? '#124A39' : '#C2272A'
      return (
        <g transform={t}>
          <path d="M110 176 L130 172 L134 204 L114 204 Z" fill={deep} />
          <path d="M60 156 C78 170 122 170 140 156 L146 174 C124 190 76 190 54 174 Z" fill={main} />
          {s.scarf === 'stripe' && (
            <g clipPath={`url(#scarf-${uid})`} fill="#FFFDF7" opacity="0.92">
              <rect x="66" y="146" width="9" height="60" transform="rotate(-18 70 176)" />
              <rect x="86" y="146" width="9" height="60" transform="rotate(-8 90 176)" />
              <rect x="106" y="146" width="9" height="60" transform="rotate(6 110 176)" />
              <rect x="126" y="146" width="9" height="60" transform="rotate(16 130 176)" />
            </g>
          )}
          <path d="M116 198 L116 204 M122 197 L122 204 M128 196 L128 204" stroke="#FFFDF7" strokeWidth="2" opacity="0.6" />
        </g>
      )
    }
    default:
      return null
  }
}
