import type { RudolphStyle } from '../lib/api'
import { DEFAULT_STYLE, NOSE } from '../lib/options'
import { asset, cx } from './ui'

type Props = {
  style?: Partial<RudolphStyle> | null
  size?: number
  /** bust: 상반신 초상 · walker: 마을을 걸어다니는 전신 */
  variant?: 'bust' | 'walker'
  /** walker 전용: 걷는 중이면 뛰는 동작 */
  walking?: boolean
  /** 말하는 중 (3D 일러스트라 입 모양 대신 동작 없음) */
  talking?: boolean
  /** 코 색 점 표시 */
  glow?: boolean
  className?: string
  title?: string
}

// - 3D 일러스트는 차림 5종뿐 → 저장된 스타일에서 가장 눈에 띄는 항목으로 고름
// - 털 색은 일러스트로 표현하지 않음, 코 색은 점으로 표시
export function rudolphSprite(style?: Partial<RudolphStyle> | null) {
  const s = { ...DEFAULT_STYLE, ...(style ?? {}) }
  if (s.acc === 'glasses' || s.acc === 'shades') return 'r-glasses'
  if (s.hat === 'santa' || s.hat === 'crown') return 'r-santa'
  if (s.hat === 'beanie' || s.hat === 'headset' || s.acc === 'earmuffs') return 'r-beanie'
  if (s.scarf === 'tie' || s.scarf === 'bow') return 'r-suit'
  return 'r-scarf'
}

export default function Rudolph({
  style,
  size = 120,
  variant = 'bust',
  walking = false,
  glow = true,
  className,
  title,
}: Props) {
  const nose = NOSE[{ ...DEFAULT_STYLE, ...(style ?? {}) }.nose] ?? NOSE.red
  const height = variant === 'walker' ? size * 1.2 : size
  return (
    <span
      role="img"
      aria-label={title ?? '루돌프'}
      className={cx('relative inline-block shrink-0', className)}
      style={{ width: size, height }}
    >
      <img
        src={asset(rudolphSprite(style))}
        alt=""
        draggable={false}
        className={cx('pointer-events-none size-full select-none object-contain', walking ? 'hop' : 'idle')}
      />
      {glow && size >= 64 && (
        <span
          aria-hidden
          className="absolute bottom-[8%] right-[8%] size-[14%] min-h-2.5 min-w-2.5 rounded-full ring-2 ring-surface"
          style={{ background: nose.color }}
        />
      )}
    </span>
  )
}
