import { useEffect, useRef, useState } from 'react'
import { Paperclip } from 'lucide-react'
import type { RudolphStyle, Source } from '../lib/api'
import Rudolph from './Rudolph'
import { cx, TypingDots } from './ui'

/** 글자를 한 자씩 풀어내는 타자기. done이 되면 onDone을 한 번 부른다. */
export function useTypewriter(text: string, enabled: boolean, speed = 26, onDone?: () => void) {
  const [count, setCount] = useState(enabled ? 0 : text.length)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    if (!enabled) {
      setCount(text.length)
      return
    }
    setCount(0)
    let i = 0
    const id = window.setInterval(() => {
      i += 1
      setCount(i)
      if (i >= text.length) {
        window.clearInterval(id)
        doneRef.current?.()
      }
    }, speed)
    return () => window.clearInterval(id)
  }, [text, enabled, speed])

  return { shown: text.slice(0, count), done: count >= text.length }
}

type Props = {
  side: 'left' | 'right'
  name: string
  style?: Partial<RudolphStyle> | null
  text?: string
  /** true면 타자기 효과로 등장 */
  typeIn?: boolean
  onTyped?: () => void
  /** 아직 내용이 없고 고민 중일 때 */
  thinking?: boolean
  thinkingLabel?: string
  sources?: Source[]
  compact?: boolean
  tone?: 'dark' | 'paper'
}

export default function ChatLine({
  side,
  name,
  style,
  text = '',
  typeIn = false,
  onTyped,
  thinking = false,
  thinkingLabel,
  sources,
  compact = false,
  tone = 'dark',
}: Props) {
  const { shown, done } = useTypewriter(text, typeIn && !thinking, 24, onTyped)
  const right = side === 'right'
  const avatar = compact ? 40 : 48

  const bubble =
    tone === 'paper'
      ? right
        ? 'bg-ink text-paper rounded-tr-md'
        : 'bg-white text-ink border border-ink/10 rounded-tl-md'
      : right
        ? 'bg-nose text-white rounded-tr-md shadow-[0_10px_24px_-14px_rgba(229,56,59,.9)]'
        : 'bg-night-600/80 text-snow border border-white/10 rounded-tl-md'

  return (
    <div className={cx('flex animate-rise items-start gap-2.5', right && 'flex-row-reverse')}>
      <div
        className={cx(
          'flex shrink-0 items-end justify-center overflow-hidden rounded-2xl',
          tone === 'paper' ? 'bg-[#efe6d3]' : 'bg-night-700 ring-1 ring-white/10',
        )}
        style={{ width: avatar, height: avatar }}
      >
        <Rudolph style={style} size={avatar - 2} glow={false} talking={thinking ? false : typeIn && !done} />
      </div>
      <div className={cx('flex min-w-0 max-w-[82%] flex-col gap-1', right && 'items-end')}>
        <span className={cx('px-1 text-[11px] font-semibold', tone === 'paper' ? 'text-ink-soft' : 'text-frost')}>{name}</span>
        <div className={cx('whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-[1.6]', compact && 'text-[13.5px]', bubble)}>
          {thinking ? (
            <span className="flex items-center gap-2 opacity-90">
              <TypingDots />
              {thinkingLabel && <span className="text-[12px] opacity-80">{thinkingLabel}</span>}
            </span>
          ) : (
            <>
              {shown}
              {typeIn && !done && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-current" />}
            </>
          )}
        </div>
        {!thinking && done && !!sources?.length && (
          <div className={cx('flex flex-wrap gap-1 px-0.5', right && 'justify-end')}>
            {dedupe(sources).map((s) => (
              <span
                key={s.label}
                title={s.snippet}
                className={cx(
                  'inline-flex h-5 max-w-44 items-center gap-1 rounded-md px-1.5 text-[10.5px] font-medium',
                  tone === 'paper' ? 'bg-ink/[0.06] text-ink-soft' : 'bg-white/[0.07] text-frost-dim',
                )}
              >
                <Paperclip className="size-2.5 shrink-0" />
                <span className="truncate">{s.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function dedupe(sources: Source[]) {
  const seen = new Set<string>()
  return sources.filter((s) => (seen.has(s.label) ? false : (seen.add(s.label), true))).slice(0, 3)
}
