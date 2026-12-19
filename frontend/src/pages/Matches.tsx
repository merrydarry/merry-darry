import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { api } from '../lib/api'
import type { Match } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Button, EmptyState, Img, PageHeader, UnderlineTabs } from '../components/ui'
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
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="결재함"
        title="매칭함"
        desc="루돌프가 올린 보고서를 확인하고 결재해 주세요. 두 분이 모두 수락하면 사진과 연락처가 열립니다."
      />

      <UnderlineTabs<Tab>
        label="매칭 분류"
        value={tab}
        onChange={setTab}
        tabs={tabs.map((t) => ({ key: t.key, label: `${t.label} ${t.count}` }))}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div role="tabpanel" aria-label={tab === 'active' ? '진행 중' : '종료'} className="flex min-w-0 flex-col gap-10">
          {matches.isPending ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-[76px] rounded-xl" />
              ))}
            </div>
          ) : !all.length && !passed.length ? (
            <EmptyState
              icon="i-letter"
              title="아직 올라온 보고서가 없습니다"
              desc={`${me.rudolph.name}를 마을로 보내 보세요. 두 비서가 모두 “잘 맞겠다”고 판단하면 여기에 서류가 올라옵니다.`}
              action={
                <Link to="/home">
                  <Button>
                    마을로 가기 <ArrowRight className="size-4" />
                  </Button>
                </Link>
              }
            />
          ) : tab === 'active' ? (
            active.length ? (
              <>
                <Group title={`결재 대기 ${waiting.length}건`} matches={waiting} />
                <Group title="대화 중" hint="사진과 연락처가 열린 매칭입니다." matches={connected} />
                <Group title="상대 결재 대기" hint="상대가 수락하면 사진과 연락처가 열립니다." matches={waitingPartner} />
              </>
            ) : (
              <EmptyState icon="i-letter" title="진행 중인 매칭이 없습니다" desc="루돌프를 다시 출근시키면 새 보고서가 올라옵니다." />
            )
          ) : closed.length || passed.length ? (
            <>
              <Group title="종료된 매칭" hint="거절했거나 대화방을 나간 매칭입니다. 대화록과 보고서는 계속 볼 수 있습니다." matches={closed} />
              {!!passed.length && (
                <section>
                  <h2 className="mb-3 text-[18px] font-semibold">보류된 소개팅</h2>
                  <ul className="space-y-2">
                    {passed.map((m) => (
                      <MeetingRow key={m.id} meeting={m} myId={me.id} />
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <EmptyState icon="i-letter" title="종료된 매칭이 없습니다" desc="거절했거나 대화방을 나간 매칭이 이곳에 모입니다." />
          )}
        </div>

        <aside className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6 lg:sticky lg:top-24">
          <span className="text-[16px] font-semibold">결재하면 이렇게 진행됩니다</span>
          <ol className="flex flex-col gap-4">
            {GUIDE.map(([icon, title, body], i) => (
              <li key={title} className="flex gap-3">
                <Img name={icon} className="size-10 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-[14px] font-semibold">
                    {i + 1}. {title}
                  </span>
                  <span className="text-[13px] leading-relaxed text-muted-foreground">{body}</span>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  )
}

const GUIDE = [
  ['i-letter', '보고서 확인', '두 비서의 대화록과 일정 제안을 읽어 보세요. 대화록은 메일로도 보내 드립니다.'],
  ['i-stamp', '결재 또는 반려', '결재하면 상대 주인님께 수락 요청이 갑니다. 반려하면 대화가 정중히 마무리됩니다.'],
  ['i-heart-gift', '연락처 공개', '두 분이 모두 수락하면 상대 사진과 연락처가 열립니다.'],
] as const

function Group({ title, hint, matches }: { title: string; hint?: string; matches: Match[] }) {
  if (!matches.length) return null
  return (
    <section>
      <h2 className="text-[18px] font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-[13px] text-muted-foreground">{hint}</p>}
      <ul className="mt-3 space-y-2">
        {matches.map((m) => (
          <MatchRow key={m.id} match={m} />
        ))}
      </ul>
    </section>
  )
}
