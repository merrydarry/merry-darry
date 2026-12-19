import { useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { ReactNode } from 'react'
import { CalendarDays, FileText, MapPin, PartyPopper, StickyNote } from 'lucide-react'
import type { Decision, Meeting, Plan, PublicRudolph, Verdict } from '../lib/api'
import ChatLine from './ChatLine'
import Rudolph from './Rudolph'
import { cx, ScoreRing, Stamp } from './ui'

export function formatDate(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, '0')}. ${String(d.getDate()).padStart(2, '0')}`
}
export function formatTime(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

type Approval = { label: string; state: Decision | 'done' }

/** 종이 질감의 "소개팅 결과 보고서" (미팅룸과 매칭 상세에서 공용) */
export default function Report({
  meeting,
  approvals,
  children,
}: {
  meeting: Meeting
  approvals?: Approval[]
  children?: ReactNode
}) {
  const matched = meeting.status === 'matched'
  const score = meeting.score ?? Math.round(meeting.similarity)
  const docNo = `MD-${new Date(meeting.created_at).getFullYear()}-R${String(meeting.room_no).padStart(3, '0')}`
  const headline = meeting.verdict_a?.headline || meeting.verdict_b?.headline || ''

  return (
    <article className="paper relative overflow-hidden rounded-2xl">
      {/* 문서 머리 */}
      <header className="flex flex-wrap items-start justify-between gap-5 border-b-2 border-foreground px-5 pb-5 pt-6 sm:px-8 sm:pt-8">
        <div className="min-w-0">
          <p className="label-mono text-primary">메리대리 소개팅사업부 · 대외비</p>
          <h2 className="mt-2 text-[26px] font-bold leading-tight text-foreground sm:text-[32px]">소개팅 결과 보고서</h2>
          <p className="mt-2 tabular-nums text-[11.5px] text-muted-foreground">
            문서번호 {docNo} · {formatDate(meeting.finished_at ?? meeting.created_at)} · ROOM {String(meeting.room_no).padStart(2, '0')}
          </p>
          {meeting.my_card && (
            <p className="mt-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 text-[12px] text-foreground">
              <FileText className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">
                들고 간 자기소개서 · <b className="font-bold">{meeting.my_card.title}</b>
              </span>
            </p>
          )}
        </div>
        {approvals && (
          <table className="shrink-0 border-collapse text-center text-[11px] text-foreground">
            <tbody>
              <tr>
                {approvals.map((a) => (
                  <th key={a.label} className="max-w-24 truncate border border-border bg-muted px-2.5 py-1 font-semibold">
                    {a.label}
                  </th>
                ))}
              </tr>
              <tr>
                {approvals.map((a) => (
                  <td key={a.label} className="h-[62px] w-[74px] border border-border align-middle">
                    {a.state === 'done' || a.state === 'accepted' ? (
                      <span className="stamp mx-auto flex size-12 items-center justify-center text-[13px]" style={{ borderWidth: 3 }}>
                        {a.state === 'done' ? '확인' : '수락'}
                      </span>
                    ) : a.state === 'declined' ? (
                      <span className="stamp stamp--gray mx-auto flex size-12 items-center justify-center text-[13px]" style={{ borderWidth: 3 }}>
                        반려
                      </span>
                    ) : (
                      <span className="text-[11px] text-subtle">대기</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        )}
      </header>

      {/* 요약 */}
      {/* 모바일: 점수·도장 한 줄, 그 아래 한 줄 평 / sm 이상: 점수 · 한 줄 평 · 도장 */}
      <section className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-4 px-5 py-6 sm:flex sm:gap-5 sm:px-8">
        <div className="order-1 sm:order-none">
          <ScoreRing value={score} size={104} label="종합 궁합" />
        </div>
        <div className="order-3 col-span-2 min-w-0 sm:order-none sm:flex-1">
          <div className="flex items-center gap-2.5">
            <Duo a={meeting.a} b={meeting.b} />
            <p className="min-w-0 truncate text-[15px] font-bold text-foreground">
              {meeting.a.nickname}님 <span className="font-normal text-muted-foreground">×</span> {meeting.b.nickname}님
            </p>
          </div>
          <p className="text-balance-ko mt-2.5 text-[19px] font-bold leading-snug text-foreground sm:text-[22px]">
            {headline ? `“${headline}”` : matched ? '두 비서 모두 긍정 의견입니다.' : '이번에는 인연이 아니었습니다.'}
          </p>
        </div>
        <div className="order-2 justify-self-end pr-1 sm:order-none sm:ml-auto sm:pr-0">
          {matched ? <Stamp text="성사" sub="MATCHED" size={104} /> : <Stamp text="보류" sub="ON HOLD" size={104} gray />}
        </div>
      </section>

      {/* 각 비서 의견 */}
      <section className="grid gap-4 px-5 pb-6 sm:grid-cols-2 sm:px-8">
        <Opinion who={meeting.a} verdict={meeting.verdict_a} />
        <Opinion who={meeting.b} verdict={meeting.verdict_b} />
      </section>

      {meeting.plan && (
        <section className="px-5 pb-6 sm:px-8">
          <PlanCard plan={meeting.plan} />
        </section>
      )}

      {children && <footer className="border-t border-dashed border-border px-5 py-5 sm:px-8">{children}</footer>}
    </article>
  )
}

function Duo({ a, b }: { a: PublicRudolph; b: PublicRudolph }) {
  return (
    <span className="flex shrink-0 -space-x-2.5">
      {[a, b].map((r) => (
        <span key={r.user_id} className="flex size-10 items-end justify-center overflow-hidden rounded-full bg-cream ring-2 ring-surface">
          <Rudolph style={r.style} size={38} glow={false} />
        </span>
      ))}
    </span>
  )
}

function Opinion({ who, verdict }: { who: PublicRudolph; verdict: Verdict | null }) {
  if (!verdict) return null
  const ok = verdict.verdict === 'match'
  return (
    <div className="rounded-2xl border border-border bg-muted p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-cream">
          <Rudolph style={who.style} size={42} glow={false} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold text-foreground">{who.rudolph_name} 의견</p>
          <p className="text-[11.5px] text-muted-foreground">{who.nickname} 주인님 입장에서</p>
        </div>
        <span
          className={cx(
            'inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-bold',
            ok ? 'bg-success text-white' : 'bg-muted text-muted-foreground',
          )}
        >
          {ok ? '추천' : '보류'} · {Math.round(verdict.score)}
        </span>
      </div>
      <p className="mt-3 text-[14px] leading-relaxed text-foreground">{verdict.report}</p>
      <ul className="mt-3 space-y-1.5">
        {verdict.good_points.map((g, i) => (
          <li key={`g${i}`} className="flex gap-2 text-[13px] leading-relaxed text-foreground">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-success" />
            {g}
          </li>
        ))}
        {verdict.concerns.map((c, i) => (
          <li key={`c${i}`} className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" />
            {c}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PlanCard({ plan, tone = 'paper' }: { plan: NonNullable<Plan>; tone?: 'paper' | 'dark' }) {
  const rows = [
    { icon: <CalendarDays className="size-4" />, label: '일시', value: [plan.date, plan.time].filter(Boolean).join(' · ') },
    { icon: <MapPin className="size-4" />, label: '장소', value: plan.place },
    { icon: <PartyPopper className="size-4" />, label: '할 일', value: plan.activity },
    { icon: <StickyNote className="size-4" />, label: '비고', value: plan.note },
  ].filter((r) => r.value)
  const dark = tone === 'dark'
  return (
    <div className={cx('overflow-hidden rounded-2xl border', dark ? 'border-border bg-muted' : 'border-success/30 bg-success-tint')}>
      <p className={cx('flex items-center gap-2 px-4 py-2.5 text-[13px] font-bold', dark ? 'bg-muted text-brand-ink' : 'bg-success text-white')}>
        🎄 두 비서가 잡아 온 약속 초안
      </p>
      <dl className="divide-y divide-dashed divide-current/10 px-4">
        {rows.map((r) => (
          <div key={r.label} className={cx('flex gap-3 py-2.5 text-[14px]', dark ? 'text-foreground' : 'text-foreground')}>
            <dt className={cx('flex w-16 shrink-0 items-center gap-1.5 text-[12.5px] font-semibold', dark ? 'text-subtle' : 'text-success-deep')}>
              {r.icon}
              {r.label}
            </dt>
            <dd className="min-w-0 flex-1 leading-relaxed">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** 이미 끝난 대화록 (타자기 효과 없음) */
export function Transcript({ meeting, tone = 'paper' }: { meeting: Meeting; tone?: 'paper' | 'dark' }) {
  return (
    <div className="space-y-3.5">
      {meeting.messages.map((m) => {
        const isA = m.speaker_id === meeting.a.user_id
        const who = isA ? meeting.a : meeting.b
        return (
          <ChatLine
            key={m.id}
            side={isA ? 'left' : 'right'}
            name={who.rudolph_name}
            style={who.style}
            text={m.content}
            sources={m.sources}
            tone={tone}
            compact
          />
        )
      })}
    </div>
  )
}

/** 성사 축하 색종이 */
export function Confetti({ count = 46 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        duration: 2.6 + Math.random() * 2.2,
        dx: `${(Math.random() - 0.5) * 30}vw`,
        color: ['#E5383B', '#F4C152', '#4FD1A5', '#5FB4FF', '#FFFDF7', '#FF8FB1'][i % 6],
        w: 6 + Math.random() * 6,
        round: i % 3 === 0,
      })),
    [count],
  )
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[80] overflow-hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={
            {
              left: `${p.left}%`,
              width: p.w,
              height: p.round ? p.w : p.w * 1.8,
              background: p.color,
              borderRadius: p.round ? '50%' : 2,
              animation: `confetti-fall ${p.duration}s ${p.delay}s cubic-bezier(.3,.6,.5,1) both`,
              '--dx': p.dx,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}
