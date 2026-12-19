import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Moon, Plus, Sun, X } from 'lucide-react'
import {
  DAY_NOTES, MAX_SLOTS, MBTI_PAIRS, SEASON, SLOT_TIMES, WEEKDAYS, parseSlot, slotOf, sortSlots, weekdayOf,
} from '../lib/options'
import type { SlotTime } from '../lib/options'
import { CHIP_MAX_LENGTH, cx, isComposingKey } from './ui'

/* ── MBTI: 네 쌍에서 하나씩 ─────────────────────────── */

/**
 * - 네 쌍을 모두 골라야 값(예: 'ENTP')이 정해짐, 그 전까지는 빈 값
 * - 고른 글자를 다시 누르면 해제 (모르면 비워 둘 수 있음)
 */
export function MbtiPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [picked, setPicked] = useState<string[]>(() => lettersOf(value))

  // 바깥에서 값이 바뀌면(예시로 채우기 등) 따라감
  useEffect(() => {
    setPicked((prev) => {
      if (value && value.toUpperCase() !== prev.join('')) return lettersOf(value)
      if (!value && prev.every(Boolean)) return lettersOf('')
      return prev
    })
  }, [value])

  const choose = (index: number, letter: string) => {
    const next = picked.map((x, i) => (i === index ? (x === letter ? '' : letter) : x))
    setPicked(next)
    onChange(next.every(Boolean) ? next.join('') : '')
  }
  const count = picked.filter(Boolean).length

  return (
    <div>
      <p className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-foreground">
        MBTI
        <span className="text-xs font-normal text-subtle">
          {count === 4 ? (
            <span className="tabular-nums text-[13px] font-bold text-brand-ink">{picked.join('')}</span>
          ) : count === 0 ? (
            '몰라도 괜찮아요'
          ) : (
            `${4 - count}개만 더 고르면 완성`
          )}
        </span>
      </p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="MBTI 네 쌍">
        {MBTI_PAIRS.map((pair, index) => (
          <div key={pair.key} className="overflow-hidden rounded-2xl border border-border bg-muted">
            {pair.options.map((option, i) => {
              const active = picked[index] === option.letter
              return (
                <button
                  key={option.letter}
                  type="button"
                  aria-pressed={active}
                  aria-label={`${option.letter} ${option.label}`}
                  onClick={() => choose(index, option.letter)}
                  className={cx(
                    'flex w-full flex-col items-center gap-0.5 py-2.5 transition-colors',
                    i === 0 && 'border-b border-border',
                    active ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span className="tabular-nums text-[19px] font-extrabold leading-none">{option.letter}</span>
                  <span className={cx('text-[11px] font-medium', active ? 'text-foreground/70' : 'text-subtle')}>{option.label}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

function lettersOf(value: string): string[] {
  const upper = (value || '').toUpperCase()
  return MBTI_PAIRS.map((pair, i) => (pair.options.some((o) => o.letter === upper[i]) ? upper[i] : ''))
}

/* ── 자유 입력 태그 (취미 · 가치관) ─────────────────── */

/**
 * - 자유롭게 적는 것이 기본 (Enter 또는 쉼표로 추가)
 * - 예시는 무엇을 적을지 떠올리게 돕는 용도, 누르면 그대로 추가
 */
export function TagInput({
  label, value, onChange, max, placeholder, examples, hint, tone = 'dark',
}: {
  label: string
  value: string[]
  onChange: (v: string[]) => void
  max: number
  placeholder: string
  examples: string[]
  hint?: string
  tone?: 'dark' | 'paper'
}) {
  const [text, setText] = useState('')
  const full = value.length >= max
  const paper = tone === 'paper'

  const add = (raw: string) => {
    const items = raw.split(/[,\n]/).map((x) => x.trim().slice(0, CHIP_MAX_LENGTH)).filter(Boolean)
    if (!items.length) return
    const next = [...value]
    for (const item of items) if (!next.includes(item) && next.length < max) next.push(item)
    onChange(next)
    setText('')
  }
  const rest = examples.filter((e) => !value.includes(e))

  return (
    <div>
      <p className={cx('mb-2.5 flex items-baseline justify-between text-sm font-semibold', paper ? 'text-foreground' : 'text-foreground')}>
        {label}
        <span className={cx('text-xs font-normal', paper ? 'text-muted-foreground' : 'text-subtle')}>
          {value.length} / {max}
        </span>
      </p>
      <div
        className={cx(
          'flex min-h-12 flex-wrap items-center gap-1.5 rounded-2xl border px-2.5 py-2 transition-colors focus-within:ring-4',
          paper
            ? 'border-border bg-white focus-within:border-foreground focus-within:ring-ring/20'
            : 'border-border bg-muted focus-within:border-primary/40 focus-within:ring-ring/20',
        )}
      >
        {value.map((item) => (
          <span
            key={item}
            className={cx(
              'inline-flex h-8 items-center gap-1 rounded-full pl-3 pr-1 text-[13px] font-semibold',
              paper ? 'bg-foreground text-white' : 'bg-foreground text-white',
            )}
          >
            {item}
            <button
              type="button"
              aria-label={`${item} 빼기`}
              onClick={() => onChange(value.filter((x) => x !== item))}
              className="flex size-6 items-center justify-center rounded-full opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isComposingKey(e)) {
              e.preventDefault()
              add(text)
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(value.slice(0, -1))
            }
          }}
          onBlur={() => add(text)}
          disabled={full}
          placeholder={full ? `최대 ${max}개까지 적을 수 있어요` : value.length ? '더 적기' : placeholder}
          aria-label={`${label} 직접 입력`}
          maxLength={CHIP_MAX_LENGTH}
          className={cx(
            'h-8 min-w-[9rem] flex-1 bg-transparent px-1.5 text-[14.5px] focus:outline-none',
            paper ? 'text-foreground placeholder:text-subtle' : 'text-foreground placeholder:text-subtle',
          )}
        />
        {text && (
          <span className={cx('mr-1 tabular-nums text-[11px] tabular-nums', paper ? 'text-muted-foreground' : 'text-subtle')} aria-live="polite">
            {text.length}/{CHIP_MAX_LENGTH}
          </span>
        )}
      </div>
      <p className={cx('mt-2 text-[12.5px] leading-relaxed', paper ? 'text-muted-foreground' : 'text-subtle')}>
        {hint ?? '떠오르는 대로 자유롭게 적고 Enter를 눌러 주세요.'}
      </p>
      {!!rest.length && !full && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className={cx('mr-0.5 text-[12px] font-semibold', paper ? 'text-muted-foreground' : 'text-subtle')}>예시</span>
          {rest.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => add(example)}
              className={cx(
                'inline-flex h-7 items-center gap-1 rounded-full border border-dashed px-2.5 text-[12.5px] transition-colors',
                paper
                  ? 'border-border text-muted-foreground hover:border-border hover:text-foreground'
                  : 'border-border text-muted-foreground hover:border-primary/40 hover:text-brand-ink',
              )}
            >
              <Plus className="size-3" />
              {example}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── 가능한 일정: 달력 ──────────────────────────────── */

/**
 * - 12월 달력에서 날짜를 누르면 그날이 추가되고(기본 저녁), 아래에서 낮·저녁을 고름
 * - 이미 고른 날짜를 다시 누르면 해제
 * - 지난 날짜는 고를 수 없음
 */
export function AvailabilityCalendar({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const byDay = useMemo(() => {
    const map = new Map<number, Set<SlotTime>>()
    for (const slot of value) {
      const parsed = parseSlot(slot)
      if (!parsed) continue
      if (!map.has(parsed.day)) map.set(parsed.day, new Set())
      map.get(parsed.day)!.add(parsed.time)
    }
    return map
  }, [value])
  // 달력이 모르는 표기(예전 값)는 건드리지 않고 그대로 보존
  const others = useMemo(() => value.filter((slot) => !parseSlot(slot)), [value])

  const today = useMemo(() => {
    const now = new Date()
    return now.getFullYear() === SEASON.year && now.getMonth() + 1 === SEASON.month ? now.getDate() : 0
  }, [])
  const offset = new Date(SEASON.year, SEASON.month - 1, 1).getDay()
  const count = value.length - others.length

  const commit = (map: Map<number, Set<SlotTime>>) => {
    const slots: string[] = []
    for (const [day, times] of map) for (const time of times) slots.push(slotOf(day, time))
    onChange([...others, ...sortSlots(slots)])
  }
  const toggleDay = (day: number) => {
    const map = new Map(byDay)
    if (map.has(day)) map.delete(day)
    else if (count < MAX_SLOTS) map.set(day, new Set<SlotTime>(['저녁']))
    commit(map)
  }
  const toggleTime = (day: number, time: SlotTime) => {
    const map = new Map(byDay)
    const times = new Set(map.get(day))
    if (times.has(time)) times.delete(time)
    else if (count < MAX_SLOTS) times.add(time)
    if (times.size) map.set(day, times)
    else map.delete(day)
    commit(map)
  }
  const days = [...byDay.keys()].sort((a, b) => a - b)

  return (
    <div>
      <p className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-foreground">
        <span>
          가능한 일정<span className="ml-1 text-brand-ink">*</span>
        </span>
        <span className="text-xs font-normal text-subtle">달력에서 날짜를 눌러 주세요</span>
      </p>
      <div className="rounded-2xl border border-border bg-muted p-3 sm:p-4">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="flex items-center gap-2 text-[15px] font-bold text-foreground">
            <CalendarDays className="size-4 text-brand-ink" />
            {SEASON.year}년 {SEASON.month}월
          </p>
          <p className="flex items-center gap-3 text-[11.5px] text-subtle">
            <span className="flex items-center gap-1">
              <Sun className="size-3 text-brand-ink" /> 낮
            </span>
            <span className="flex items-center gap-1">
              <Moon className="size-3 text-muted-foreground" /> 저녁
            </span>
          </p>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w, i) => (
            <span key={w} className={cx('pb-1 text-[11.5px] font-semibold', i === 0 ? 'text-brand-ink' : i === 6 ? 'text-muted-foreground' : 'text-subtle')}>
              {w}
            </span>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: SEASON.days }, (_, i) => i + 1).map((day) => {
            const times = byDay.get(day)
            const past = today > 0 && day < today
            const weekday = (offset + day - 1) % 7
            const note = DAY_NOTES[day]
            return (
              <button
                key={day}
                type="button"
                disabled={past}
                aria-pressed={!!times}
                aria-label={`${SEASON.month}월 ${day}일 ${weekdayOf(day)}요일${times ? ` (${[...times].join('·')} 선택됨)` : ''}`}
                onClick={() => toggleDay(day)}
                className={cx(
                  'relative flex h-[52px] flex-col items-center justify-center rounded-xl border text-[14px] font-semibold transition-all active:scale-95',
                  times
                    ? 'border-foreground bg-foreground text-white'
                    : past
                      ? 'cursor-not-allowed border-transparent text-subtle'
                      : cx(
                          'border-transparent hover:border-border hover:bg-muted',
                          note ? 'bg-brand-tint text-foreground' : weekday === 0 ? 'text-brand-ink' : 'text-foreground',
                        ),
                  day === today && !times && 'ring-1 ring-inset ring-border',
                )}
              >
                <span className="leading-none">{day}</span>
                {times ? (
                  <span className="mt-1 flex h-3 items-center gap-0.5">
                    {times.has('낮') && <Sun className="size-3" />}
                    {times.has('저녁') && <Moon className="size-3" />}
                  </span>
                ) : (
                  <span className={cx('mt-1 h-3 text-[9.5px] font-medium leading-3', past ? 'text-subtle' : 'text-brand-ink')}>{note ?? ''}</span>
                )}
              </button>
            )
          })}
        </div>

        {days.length > 0 ? (
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
            {days.map((day) => (
              <li key={day} className="flex items-center justify-between gap-2 rounded-xl bg-muted py-1.5 pl-3.5 pr-1.5">
                <span className="text-[14px] font-semibold text-foreground">
                  {SEASON.month}월 {day}일 <span className="font-normal text-muted-foreground">({weekdayOf(day)})</span>
                  {DAY_NOTES[day] && <span className="ml-1.5 text-[11.5px] font-medium text-brand-ink">{DAY_NOTES[day]}</span>}
                </span>
                <span className="flex items-center gap-1">
                  {SLOT_TIMES.map((time) => {
                    const active = byDay.get(day)!.has(time)
                    return (
                      <button
                        key={time}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${SEASON.month}월 ${day}일 ${time}`}
                        onClick={() => toggleTime(day, time)}
                        className={cx(
                          'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[12.5px] font-semibold transition-colors',
                          active ? 'border-foreground bg-brand-tint text-brand-ink' : 'border-border text-subtle hover:border-border hover:text-foreground',
                        )}
                      >
                        {time === '낮' ? <Sun className="size-3" /> : <Moon className="size-3" />}
                        {time}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    aria-label={`${SEASON.month}월 ${day}일 빼기`}
                    onClick={() => toggleDay(day)}
                    className="flex size-8 items-center justify-center rounded-full text-subtle hover:bg-muted hover:text-brand-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 border-t border-border pt-3 text-center text-[12.5px] text-subtle">
            만날 수 있는 날을 모두 골라 주세요. 날짜를 고른 뒤 낮·저녁을 정할 수 있습니다.
          </p>
        )}
      </div>
      {others.length > 0 && <p className="mt-2 text-[12px] text-subtle">그 밖에 적어 둔 일정: {others.join(', ')}</p>}
    </div>
  )
}
