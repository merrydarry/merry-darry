import { forwardRef, useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, KeyboardEvent, ReactNode, TextareaHTMLAttributes } from 'react'
import { Loader2, Plus } from 'lucide-react'

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ')

/* ── 3D 일러스트 (public/assets/*.webp) ─────────────────── */
export const asset = (name: string) => `/assets/${name}.webp`

export function Img({ name, className, alt = '' }: { name: string; className?: string; alt?: string }) {
  return (
    <img
      src={asset(name)}
      alt={alt}
      draggable={false}
      className={cx('pointer-events-none select-none object-contain', className)}
    />
  )
}

/* 빈 상태: 무엇인지 + 왜 비었는지 + 어떻게 시작하는지 */
export function EmptyState({
  icon, title, desc, action, className,
}: {
  icon?: string
  title: ReactNode
  desc?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cx('flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-surface px-6 py-14 text-center', className)}>
      {icon && <Img name={icon} className="idle mb-1 size-20" />}
      <p className="text-[16px] font-semibold">{title}</p>
      {desc && <p className="max-w-[420px] text-[14px] leading-relaxed text-muted-foreground">{desc}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

/* 화면 머리말: 작은 제목 + 큰 제목 + 설명 + 오른쪽 버튼 */
export function PageHeader({
  eyebrow, title, desc, action,
}: {
  eyebrow?: string
  title: ReactNode
  desc?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 pt-2 md:flex-row md:items-end md:justify-between md:pt-4">
      <div className="flex max-w-[680px] flex-col gap-2">
        {eyebrow && <span className="text-[13px] font-semibold text-brand-ink">{eyebrow}</span>}
        <h1 className="text-[28px] font-semibold leading-snug md:text-[32px]">{title}</h1>
        {desc && <p className="text-[15px] leading-relaxed text-muted-foreground md:text-base">{desc}</p>}
      </div>
      {action}
    </div>
  )
}

/* ── 버튼 ─────────────────────────────────────────────── */
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'gold' | 'ghost' | 'paper' | 'danger' | 'pine'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: ReactNode
}

const BUTTON_VARIANT: Record<NonNullable<ButtonProps['variant']>, string> = {
  // 시안 버튼: default·outline·tint·destructive 대응
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
  gold: 'bg-foreground text-white hover:bg-[#333d4b]',
  pine: 'bg-success text-white hover:bg-[#0e6a4c]',
  ghost: 'border border-input bg-surface text-foreground hover:bg-muted',
  paper: 'border border-input bg-surface text-foreground hover:bg-muted',
  danger: 'border border-input bg-surface text-muted-foreground hover:border-destructive hover:text-destructive',
}
const BUTTON_SIZE: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'h-11 px-4 text-[15px] gap-2',
  lg: 'h-12 px-5 text-base gap-2',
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
        'press inline-flex select-none items-center justify-center whitespace-nowrap rounded-[10px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-45',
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
        ? 'border-foreground bg-foreground text-white'
        : 'border-input bg-surface text-foreground hover:bg-muted'
      : active
        ? 'border-foreground bg-foreground text-white'
        : 'border-input bg-surface text-foreground hover:bg-muted'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'press h-10 rounded-[10px] border px-3.5 text-[14px] font-semibold transition-colors',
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
    <span className="inline-flex h-10 items-center rounded-[10px] border border-dashed border-input bg-surface pl-3 pr-1">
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
        className="w-20 bg-transparent text-[13px] text-foreground transition-[width] placeholder:text-subtle focus:w-[12.5em] focus:outline-none [&:not(:placeholder-shown)]:w-[12.5em]"
      />
      {value && (
        <span className="ml-1 tabular-nums text-[10.5px] tabular-nums text-subtle" aria-live="polite">
          {value.length}/{CHIP_MAX_LENGTH}
        </span>
      )}
      <button type="button" onClick={onAdd} aria-label={`${label} 추가`} className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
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
  'w-full rounded-[10px] border border-input bg-surface px-4 text-base text-foreground placeholder:text-muted-foreground/70 transition-[border-color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/15 aria-invalid:border-destructive'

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
        <span className="text-sm font-semibold text-foreground">
          {label}
          {required && <span className="ml-0.5 text-primary">*</span>}
        </span>
        {hint && <span className="text-[13px] text-muted-foreground">{hint}</span>}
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
  // 시안 배지: neutral·brand·warning·success
  const tones = {
    frost: 'bg-muted text-muted-foreground',
    nose: 'bg-brand-tint text-brand-ink',
    gold: 'bg-warning-tint text-warning-ink',
    pine: 'bg-success-tint text-success',
    ink: 'bg-muted text-muted-foreground',
  }
  const dots = { frost: 'bg-muted-foreground', nose: 'bg-primary', gold: 'bg-warning-ink', pine: 'bg-success', ink: 'bg-muted-foreground' }
  return (
    <span
      className={cx(
        'inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[12px] font-semibold leading-5',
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
  const color = v >= 75 ? '#D93033' : v >= 55 ? '#F4C152' : '#8B95A1'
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
        <span className={cx('text-[1.7em] font-semibold', tone === 'paper' ? 'text-foreground' : 'text-foreground')} style={{ fontSize: size * 0.3 }}>
          {v}
        </span>
        <span className={cx('mt-1 text-[10px] font-semibold', tone === 'paper' ? 'text-muted-foreground' : 'text-subtle')}>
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
        <span className="mt-1 tabular-nums" style={{ fontSize: size * 0.085 }}>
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
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-[10px] bg-destructive-tint px-3.5 py-2.5 text-[13px] leading-relaxed text-destructive">
      {children}
    </p>
  )
}

export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-1.5 text-[13px] font-semibold text-brand-ink">{eyebrow}</p>}
        <h2 className="text-[20px] font-semibold text-foreground sm:text-[24px]">{title}</h2>
      </div>
      {action}
    </div>
  )
}

/* ── 화면에 들어오면 0부터 세어 올라가는 숫자 ─────────── */
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function CountUp({ to, duration = 1100 }: { to: number; duration?: number }) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? to : 0))
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (prefersReducedMotion() || !ref.current) {
      setValue(to)
      return
    }
    let raf = 0
    let start: number | undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const tick = (t: number) => {
        start ??= t
        const p = Math.min(1, (t - start) / duration)
        setValue(Math.round(to * (1 - Math.pow(1 - p, 4))))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    observer.observe(ref.current)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [to, duration])
  return <span ref={ref} className="tabular-nums">{value}</span>
}

/* ── 밑줄형 탭: 알약형 대신 위치와 굵기로 현재 탭을 표시 ─── */
export function UnderlineTabs<T extends string>({
  tabs, value, onChange, label, trailing,
}: {
  tabs: { key: T; label: ReactNode }[]
  value: T
  onChange: (key: T) => void
  label: string
  trailing?: ReactNode
}) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex w-full items-end gap-6 overflow-x-auto border-b border-border">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={cx(
            '-mb-px flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[15px] font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/30',
            value === t.key ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </button>
      ))}
      {trailing && <span className="mb-3 ml-auto shrink-0 text-[12px] text-subtle">{trailing}</span>}
    </div>
  )
}
