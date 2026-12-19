import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import Rudolph from '../components/Rudolph'
import { Button, SectionTitle } from '../components/ui'
import { MatchRow, MeetingRow } from './Home'

export default function Matches() {
  const { me } = useAuth()
  const matches = useQuery({ queryKey: ['matches'], queryFn: api.matches, refetchInterval: 10_000 })
  const meetings = useQuery({ queryKey: ['meetings'], queryFn: api.meetings })
  if (!me) return null

  const waiting = matches.data?.filter((m) => m.status === 'pending' && m.my_decision === 'pending') ?? []
  const rest = matches.data?.filter((m) => !(m.status === 'pending' && m.my_decision === 'pending')) ?? []
  const passed = meetings.data?.filter((m) => m.status === 'passed') ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <header>
        <p className="label-mono text-gold">Inbox</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-tight text-snow sm:text-4xl">매칭함</h1>
        <p className="mt-2 text-sm text-frost">루돌프가 올린 보고서를 확인하고 결재해 주세요. 양쪽이 수락하면 연락처가 열립니다.</p>
      </header>

      {matches.isPending ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[84px] rounded-2xl" />
          ))}
        </div>
      ) : !matches.data?.length ? (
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
          {!!waiting.length && (
            <section>
              <SectionTitle eyebrow="Action required" title={`결재 대기 ${waiting.length}건`} />
              <ul className="space-y-2.5">
                {waiting.map((m) => (
                  <MatchRow key={m.id} match={m} />
                ))}
              </ul>
            </section>
          )}
          {!!rest.length && (
            <section>
              <SectionTitle eyebrow="Archive" title="처리된 서류" />
              <ul className="space-y-2.5">
                {rest.map((m) => (
                  <MatchRow key={m.id} match={m} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}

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
    </div>
  )
}
