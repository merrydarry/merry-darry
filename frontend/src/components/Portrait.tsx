import { useId, useState } from 'react'
import { cx } from './ui'

/**
 * 주인님 사진. 실제 사진이 있으면 그대로, 없으면(데모 주민) 사람을 흉내 내지 않는
 * 평면 일러스트를 그린다. seed가 같으면 항상 같은 그림이 나온다.
 */
export default function Portrait({
  url,
  seed,
  gender = 'other',
  name,
  className,
}: {
  url?: string | null
  seed: string
  gender?: 'male' | 'female' | 'other'
  name?: string
  className?: string
}) {
  const [broken, setBroken] = useState(false)
  if (url && !broken) {
    return (
      <img
        src={url}
        alt={name ? `${name}님의 사진` : '프로필 사진'}
        onError={() => setBroken(true)}
        className={cx('size-full object-cover', className)}
        draggable={false}
      />
    )
  }
  return <Illustration seed={seed} gender={gender} name={name} className={className} />
}

function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const SKIN = ['#f8dcc4', '#f2cba9', '#eab991', '#fbe6d4']
const HAIR = ['#2a211e', '#3c2a21', '#5b3d2b', '#20242f', '#77502f']
const TOP = ['#e5383b', '#1f7a5c', '#f4c152', '#2f4f86', '#f3ead8', '#7b5bbd', '#d9743a']
const BACKDROP: Array<[string, string]> = [
  ['#fdf1d6', '#f3d9a4'],
  ['#e0f0e7', '#b3d6c3'],
  ['#e4eaf8', '#bccbee'],
  ['#fde5e2', '#f2bcb8'],
  ['#efe6fa', '#cfbdec'],
]

function Illustration({ seed, gender, name, className }: { seed: string; gender: 'male' | 'female' | 'other'; name?: string; className?: string }) {
  const id = useId().replace(/:/g, '')
  const h = hash(seed)
  const pick = <T,>(list: T[], shift: number) => list[(h >>> shift) % list.length]
  const skin = pick(SKIN, 0)
  const hair = pick(HAIR, 3)
  const top = pick(TOP, 6)
  const [bgA, bgB] = pick(BACKDROP, 9)
  const longHair = gender === 'female' ? true : gender === 'male' ? false : (h >>> 12) % 2 === 0
  const variant = (h >>> 14) % 3
  const glasses = (h >>> 17) % 4 === 0

  return (
    <svg viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" className={cx('size-full', className)} role="img" aria-label={name ? `${name}님 일러스트` : '프로필 일러스트'}>
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={bgA} />
          <stop offset="1" stopColor={bgB} />
        </linearGradient>
      </defs>
      <rect width="200" height="240" fill={`url(#bg-${id})`} />
      <circle cx="160" cy="44" r="26" fill="#ffffff" opacity=".35" />
      <circle cx="34" cy="70" r="5" fill="#ffffff" opacity=".7" />
      <circle cx="176" cy="118" r="3.5" fill="#ffffff" opacity=".7" />
      <circle cx="22" cy="150" r="3" fill="#ffffff" opacity=".6" />

      {/* 뒷머리 */}
      {longHair && variant !== 2 && (
        <path
          d={
            variant === 0
              ? 'M46 112 C40 50 80 30 100 30 C122 30 160 50 154 112 L158 204 C150 214 134 212 130 200 L130 122 L70 122 L70 200 C66 212 50 214 42 204 Z'
              : 'M46 110 C40 50 80 30 100 30 C122 30 160 50 154 110 L154 156 C148 168 134 166 130 154 L130 120 L70 120 L70 154 C66 166 52 168 46 156 Z'
          }
          fill={hair}
        />
      )}
      {longHair && variant === 2 && <circle cx="100" cy="36" r="19" fill={hair} />}

      {/* 어깨 · 목 */}
      <path d="M22 240 C22 194 66 176 100 176 C134 176 178 194 178 240 Z" fill={top} />
      <path d="M78 180 C86 196 114 196 122 180 L122 176 L78 176 Z" fill="#000" opacity=".1" />
      <rect x="85" y="140" width="30" height="46" rx="12" fill={skin} />
      <rect x="85" y="150" width="30" height="16" fill="#000" opacity=".07" />

      {/* 얼굴 */}
      <circle cx="57" cy="114" r="8.5" fill={skin} />
      <circle cx="143" cy="114" r="8.5" fill={skin} />
      <ellipse cx="100" cy="108" rx="43" ry="49" fill={skin} />

      {/* 앞머리 */}
      {longHair ? (
        <path
          d={
            variant === 1
              ? 'M56 104 C58 64 82 52 100 52 C120 52 142 64 144 104 C130 92 70 92 56 104 Z'
              : 'M56 108 C54 66 82 50 102 52 C126 52 146 68 144 108 C134 88 120 78 100 80 C84 80 68 90 56 108 Z'
          }
          fill={hair}
        />
      ) : (
        <path
          d={
            variant === 0
              ? 'M55 106 C50 60 80 42 104 44 C136 46 152 70 145 108 C140 88 130 76 112 73 C92 70 70 80 55 106 Z'
              : variant === 1
                ? 'M54 110 C48 60 78 40 106 44 C138 48 152 72 146 110 C141 94 134 84 124 78 C108 88 84 88 66 80 C60 90 56 100 54 110 Z'
                : 'M56 100 C54 62 80 46 102 46 C126 46 148 62 144 100 C136 82 122 74 100 74 C80 74 64 82 56 100 Z'
          }
          fill={hair}
        />
      )}

      {/* 표정 */}
      <path d="M79 114 q7 -7 14 0" fill="none" stroke="#2a2422" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M107 114 q7 -7 14 0" fill="none" stroke="#2a2422" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M88 133 q12 10 24 0" fill="none" stroke="#b4553f" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="74" cy="127" r="7" fill="#ff8f8f" opacity=".35" />
      <circle cx="126" cy="127" r="7" fill="#ff8f8f" opacity=".35" />
      {glasses && (
        <g fill="none" stroke="#2a2422" strokeWidth="2.6">
          <circle cx="86" cy="113" r="12" />
          <circle cx="114" cy="113" r="12" />
          <path d="M98 113 h4" />
        </g>
      )}
    </svg>
  )
}
