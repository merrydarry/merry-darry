import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { api } from '../lib/api'
import type { Match } from '../lib/api'
import { useAuth } from '../lib/auth'
import Rudolph from '../components/Rudolph'
import { Button, cx, SectionTitle } from '../components/ui'
import { MatchRow, MeetingRow } from './Home'

type Tab = 'active' | 'closed'

/** 종료된 매칭: 한쪽이 거절했거나(declined), 연결된 뒤 누군가 대화방을 나간 것(ended) */
const isClosed = (m: Match) => m.status === 'declined' || m.status === 'ended'

/** 매칭 보관함: 진행 중인 매칭과 종료된 매칭을 나눠서 표시 */
export default function Matches() {
  const { me } = useAuth()
  const matches = useQuery({ queryKey: ['matches'], queryFn: api.matches, refetchInterval: 10_000 })
  const meetings = useQuery({ queryKey: ['meetings'], queryFn: api.meetings })
  const [tab, setTab] = useState<Tab>('active')
  if (!me) return null

  const all = matches.data ?? []
  const active = all.filter((m) => !isClosed(m))
  const closed = all.filter(isClosed)
  const waiting = active.filter((m) => m.status === 'pending' && m.my_decision === 'pending')
  const waitingPartner = active.filter((m) => m.status === 'pending' && m.my_decision !== 'pending')
  const connected = active.filter((m) => m.status === 'connected')
  const passed = meetings.data?.filter((m) => m.status === 'passed') ?? []

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'active', label: '진행 중', count: active.length },
    { key: 'closed', label: '종료', count: closed.length + passed.length },
  ]

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="label-mono text-gold">Inbox</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">매칭함</h1>
        <p className="mt-2 text-sm text-frost">
          루돌프가 올린 보고서를 확인하고 결재해 주세요. 두 분이 모두 수락하면 사진과 연락처가 열립니다.
        </p>
      </header>

      {matches.isPending ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[84px] rounded-2xl" />
          ))}
        </div>
      ) : !all.length && !passed.length ? (
        <div className="glass flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
          <Rudolph style={me.rudolph.style} size={120} />
          <p className="mt-5 text-lg font-bold text-snow">아직 올라온 보고서가 없습니다</p>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-frost">
            {me.rudolph.name}를 마을로 보내 보세요. 두 비서가 모두 “잘 맞겠다”고 판단하면 여기에 서류가 올라옵니다.
          </p>
          <Link to="/home" className="mt-6">
            <Button>
              마을로 가기 <ArrowRight className="size-4" />
            </Button>
          </Link>
        </div>
      ) : (
        <>
          <div role="tablist" aria-label="매칭 분류" className="flex gap-1 rounded-2xl border border-white/10 bg-white/[0.04] p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                id={`matches-tab-${t.key}`}
                aria-selected={tab === t.key}
                aria-controls="matches-panel"
                onClick={() => setTab(t.key)}
                className={cx(
                  'flex h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors',
                  tab === t.key ? 'bg-gold text-ink shadow-[0_8px_22px_-12px_rgba(244,193,82,.9)]' : 'text-frost hover:bg-white/[0.06] hover:text-snow',
                )}
              >
                {t.label}
                <span
                  className={cx(
                    'min-w-6 rounded-full px-1.5 py-0.5 text-center font-mono text-[11.5px] font-bold',
                    tab === t.key ? 'bg-ink/15 text-ink' : 'bg-white/10 text-frost',
                  )}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          <div id="matches-panel" role="tabpanel" aria-labelledby={`matches-tab-${tab}`} className="space-y-10">
            {tab === 'active' ? (
              active.length ? (
                <>
                  <Group eyebrow="Action required" title={`결재 대기 ${waiting.length}건`} matches={waiting} />
                  <Group eyebrow="Connected" title="대화 중" hint="사진과 연락처가 열린 매칭입니다." matches={connected} />
                  <Group eyebrow="Waiting" title="상대 결재 대기" hint="상대가 수락하면 사진과 연락처가 열립니다." matches={waitingPartner} />
                </>
              ) : (
                <EmptyTab title="진행 중인 매칭이 없습니다" body="루돌프를 다시 출근시키면 새 보고서가 올라옵니다." />
              )
            ) : closed.length || passed.length ? (
              <>
                <Group eyebrow="Closed" title="종료된 매칭" hint="거절했거나 대화방을 나간 매칭입니다. 대화록과 보고서는 계속 볼 수 있습니다." matches={closed} />
                {!!passed.length && (
                  <section>
                    <SectionTitle eyebrow="On hold" title="보류된 소개팅" />
                    <ul className="space-y-2.5">
                      {passed.map((m) => (
                        <MeetingRow key={m.id} meeting={m} myId={me.id} />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <EmptyTab title="종료된 매칭이 없습니다" body="거절했거나 대화방을 나간 매칭이 이곳에 모입니다." />
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Group({ eyebrow, title, hint, matches }: { eyebrow: string; title: string; hint?: string; matches: Match[] }) {
  if (!matches.length) return null
  return (
    <section>
      <SectionTitle eyebrow={eyebrow} title={title} />
      {hint && <p className="-mt-2 mb-3 text-[12.5px] text-frost-dim">{hint}</p>}
      <ul className="space-y-2.5">
        {matches.map((m) => (
          <MatchRow key={m.id} match={m} />
        ))}
      </ul>
    </section>
  )
}

function EmptyTab({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 px-5 py-12 text-center">
      <p className="text-[15px] font-semibold text-snow">{title}</p>
      <p className="mx-auto mt-1.5 max-w-xs text-[13px] leading-relaxed text-frost-dim">{body}</p>
    </div>
  )
}
