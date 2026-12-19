import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, KeyboardEvent, ReactNode, TextareaHTMLAttributes } from 'react'
import { Loader2, Plus } from 'lucide-react'

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')

/* ── 버튼 ─────────────────────────────────────────────── */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'gold' | 'ghost' | 'paper' | 'danger' | 'pine'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: ReactNode
}

const BUTTON_VARIANT: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-nose text-white shadow-[0_1px_0_rgba(255,255,255,.35)_inset,0_10px_26px_-10px_rgba(229,56,59,.9)] hover:bg-nose-deep active:translate-y-px',
  gold: 'bg-gold text-ink shadow-[0_1px_0_rgba(255,255,255,.6)_inset,0_10px_26px_-12px_rgba(244,193,82,.9)] hover:bg-[#f7cd6f] active:translate-y-px',
  pine: 'bg-pine text-white shadow-[0_1px_0_rgba(255,255,255,.25)_inset,0_10px_26px_-12px_rgba(31,122,92,.9)] hover:bg-pine-deep active:translate-y-px',
  ghost: 'bg-white/[0.06] text-snow border border-white/10 hover:bg-white/[0.12] active:translate-y-px',
  paper: 'bg-ink/[0.06] text-ink border border-ink/10 hover:bg-ink/[0.1] active:translate-y-px',
  danger: 'bg-transparent text-ink-soft border border-ink/15 hover:border-nose hover:text-nose active:translate-y-px',
}
const BUTTON_SIZE: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3.5 text-[13px] rounded-xl gap-1.5',
  md: 'h-11 px-5 text-sm rounded-2xl gap-2',
  lg: 'h-14 px-7 text-base rounded-2xl gap-2.5',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-semibold tracking-[-0.01em] transition-all duration-150 disabled:opacity-50 disabled:shadow-none',
        BUTTON_VARIANT[variant],
        BUTTON_SIZE[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
})

/* ── 칩 ───────────────────────────────────────────────── */
export function Chip({
  active,
  onClick,
  children,
  tone = 'dark',
}: {
  active?: boolean
  onClick?: () => void
  children: ReactNode
  tone?: 'dark' | 'paper'
}) {
  const base =
    tone === 'dark'
      ? active
        ? 'bg-gold text-ink border-gold shadow-[0_6px_18px_-8px_rgba(244,193,82,.9)]'
        : 'bg-white/[0.05] text-frost border-white/10 hover:border-white/25 hover:text-snow'
      : active
        ? 'bg-ink text-paper border-ink'
        : 'bg-white text-ink-soft border-ink/15 hover:border-ink/40 hover:text-ink'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'h-9 rounded-full border px-3.5 text-[13px] font-medium transition-all duration-150 active:scale-[0.97]',
        base,
      )}
    >
      {children}
    </button>
  )
}

// 칩·태그 직접 입력 최대 글자 수 (서버 모임 태그 제한 backend/app/routers/events.py MAX_TAG_LENGTH와 같은 값)
export const CHIP_MAX_LENGTH = 12

// 칩 목록 끝의 '직접 입력' 칸: 남은 글자 수를 보여 주고, 쓰는 동안 최대 글자 수만큼 넓어짐
export function ChipInput({
  value, onChange, onAdd, label,
}: {
  value: string
  onChange: (value: string) => void
  onAdd: () => void
  label: string
}) {
  return (
    <span className="inline-flex h-9 items-center rounded-full border border-dashed border-white/20 pl-3 pr-1">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          // 한글 조합 중 Enter는 조합 확정만 (다음 Enter에서 추가)
          if (!isComposingKey(e)) onAdd()
        }}
        placeholder="직접 입력"
        maxLength={CHIP_MAX_LENGTH}
        aria-label={label}
        className="w-20 bg-transparent text-[13px] text-snow transition-[width] placeholder:text-frost-dim focus:w-[12.5em] focus:outline-none [&:not(:placeholder-shown)]:w-[12.5em]"
      />
      {value && (
        <span className="ml-1 font-mono text-[10.5px] tabular-nums text-frost-dim" aria-live="polite">
          {value.length}/{CHIP_MAX_LENGTH}
        </span>
      )}
      <button type="button" onClick={onAdd} aria-label={`${label} 추가`} className="flex size-7 items-center justify-center rounded-full text-frost hover:bg-white/10">
        <Plus className="size-3.5" />
      </button>
    </span>
  )
}

/* ── 입력 ─────────────────────────────────────────────── */
// 한글 조합 확정용 키 입력 여부 (Safari는 조합 확정 Enter에서 isComposing이 이미 false이고 keyCode만 229)
export const isComposingKey = (e: KeyboardEvent) => e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229

// 한글 조합 중 Enter는 조합 확정용이라 건너뜀 (맥 Chrome·Safari는 조합 중 Enter가 keydown으로 한 번 더 들어옴)
export const isPlainEnter = (e: KeyboardEvent) => e.key === 'Enter' && !e.shiftKey && !isComposingKey(e)

// 채팅 입력: Enter는 전송, Shift+Enter는 줄바꿈
export function submitOnEnter(e: KeyboardEvent<HTMLTextAreaElement>) {
  if (!isPlainEnter(e)) return
  e.preventDefault()
  e.currentTarget.form?.requestSubmit()
}

const fieldBase =
  'w-full rounded-2xl border border-white/10 bg-night-900/70 px-4 text-[15px] text-snow placeholder:text-frost-dim/70 transition-colors focus:border-gold/70 focus:outline-none focus:ring-4 focus:ring-gold/10'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(fieldBase, 'h-12', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(fieldBase, 'min-h-28 resize-y py-3 leading-relaxed', className)} {...rest} />
  },
)

export function Field({
  label,
  hint,
  children,
  required,
}: {
  label: string
  hint?: string
  children: ReactNode
  required?: boolean
}) {
  return (
    <label className="block">
      <span className="mb-2 flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-snow">
          {label}
          {required && <span className="ml-1 text-nose-soft">*</span>}
        </span>
        {hint && <span className="text-xs text-frost-dim">{hint}</span>}
      </span>
      {children}
    </label>
  )
}

/* ── 상태 알약 ────────────────────────────────────────── */
export function Pill({
  children,
  tone = 'frost',
  dot,
  className,
}: {
  children: ReactNode
  tone?: 'frost' | 'nose' | 'gold' | 'pine' | 'ink'
  dot?: boolean
  className?: string
}) {
  const tones = {
    frost: 'bg-white/[0.07] text-frost border-white/10',
    nose: 'bg-nose/15 text-nose-soft border-nose/30',
    gold: 'bg-gold/15 text-gold border-gold/30',
    pine: 'bg-pine/20 text-pine-soft border-pine-soft/30',
    ink: 'bg-ink/[0.06] text-ink-soft border-ink/10',
  }
  const dots = { frost: 'bg-frost', nose: 'bg-nose-soft', gold: 'bg-gold', pine: 'bg-pine-soft', ink: 'bg-ink-soft' }
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold tracking-wide',
        tones[tone],
        className,
      )}
    >
      {dot && (
        <span className="relative flex size-1.5">
          <span className={cx('absolute inline-flex size-full animate-ping rounded-full opacity-70', dots[tone])} />
          <span className={cx('relative inline-flex size-1.5 rounded-full', dots[tone])} />
        </span>
      )}
      {children}
    </span>
  )
}

/* ── 점수 링 ──────────────────────────────────────────── */
export function ScoreRing({
  value,
  size = 96,
  label = '궁합',
  tone = 'paper',
}: {
  value: number
  size?: number
  label?: string
  tone?: 'paper' | 'dark'
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  const r = 42
  const c = 2 * Math.PI * r
  const color = v >= 75 ? '#E5383B' : v >= 55 ? '#F4C152' : '#7A8194'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={tone === 'paper' ? 'rgba(27,34,51,.1)' : 'rgba(255,255,255,.1)'}
          strokeWidth="9"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={cx('font-display text-[1.7em]', tone === 'paper' ? 'text-ink' : 'text-snow')} style={{ fontSize: size * 0.3 }}>
          {v}
        </span>
        <span className={cx('mt-1 text-[10px] font-semibold tracking-widest', tone === 'paper' ? 'text-ink-soft' : 'text-frost-dim')}>
          {label}
        </span>
      </div>
    </div>
  )
}

/* ── 도장 ─────────────────────────────────────────────── */
export function Stamp({ text, sub, gray, size = 112 }: { text: string; sub?: string; gray?: boolean; size?: number }) {
  return (
    <div
      className={cx('stamp animate-stamp flex select-none flex-col items-center justify-center', gray && 'stamp--gray')}
      style={{ width: size, height: size }}
      aria-label={`${text} 도장`}
    >
      <span style={{ fontSize: size * 0.27, lineHeight: 1 }}>{text}</span>
      {sub && (
        <span className="mt-1 font-mono tracking-widest" style={{ fontSize: size * 0.085 }}>
          {sub}
        </span>
      )}
    </div>
  )
}

/* ── 말줄임 타이핑 표시 ───────────────────────────────── */
export function TypingDots({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1', className)} aria-label="입력 중">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-dot rounded-full bg-current" style={{ animationDelay: `${i * 0.16}s` }} />
      ))}
    </span>
  )
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-frost">
      <Loader2 className="size-6 animate-spin" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-xl border border-nose/30 bg-nose/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-nose-soft">
      {children}
    </p>
  )
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="label-mono mb-1.5 text-gold/90">{eyebrow}</p>}
        <h2 className="text-xl font-bold tracking-tight text-snow sm:text-[22px]">{title}</h2>
      </div>
      {action}
    </div>
  )
}
