import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, Crown, FileText, Lock, MapPin, Megaphone, MessagesSquare, Plus, Repeat2, Send, Sparkles, Users, X } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import type { CommunityEvent, EventInput, EventPerson, PublicRudolph } from '../lib/api'
import { useAuth } from '../lib/auth'
import { cardLabel, CardPicker } from '../components/IntroCards'
import Modal from '../components/Modal'
import Portrait from '../components/Portrait'
import Rudolph from '../components/Rudolph'
import { Button, Chip, ChipInput, cx, ErrorNote, Field, Input, Pill, submitOnEnter, Textarea } from '../components/ui'
import { formatTime } from '../components/Report'
import { formatEventDate } from './Home'

const CATEGORIES = ['파티', '맛집', '영화', '음악', '전시', '운동', '게임', '요리', '스터디', '기타']
const TAG_SUGGESTIONS = ['크리스마스', '솔로 환영', '소규모', '처음 오는 분 환영', '술 없이', '재즈', '힙합', '카공', '러닝', '와인', '사진', '독서']

type Filter = 'all' | 'suggested' | 'mine'

/** 커뮤니티: 누구든 모임을 개최하면, 루돌프들이 주인님 관심사에 맞는 모임을 찾아 알림으로 제안 */
export default function Community() {
  const { me } = useAuth()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<{ title: string; invited: PublicRudolph[]; notified: number; joined: number } | null>(null)

  const events = useQuery({ queryKey: ['events'], queryFn: api.events, refetchInterval: 20_000 })

  // 들어올 때 내 루돌프가 게시판을 한 번 탐색 (이미 본 모임은 다시 제안하지 않음)
  const scout = useMutation({
    mutationFn: api.scoutEvents,
    onSuccess: (res) => {
      if (res.created > 0) {
        qc.invalidateQueries({ queryKey: ['events'] })
        qc.invalidateQueries({ queryKey: ['notifications'] })
      }
    },
  })
  const scouted = useRef(false)
  useEffect(() => {
    if (scouted.current) return // 개발 모드의 이중 실행에도 한 번만
    scouted.current = true
    scout.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openId = params.get('event')
  const close = () => {
    params.delete('event')
    setParams(params, { replace: true })
  }
  const open = (id: string) => setParams({ event: id }, { replace: true })

  const all = events.data ?? []
  const live = useMemo(() => all.filter((e) => e.status !== 'cancelled'), [all])
  const suggested = live.filter((e) => e.suggestion && !e.is_host)
  const mine = live.filter((e) => e.joined || e.is_host)
  const shown = filter === 'suggested' ? suggested : filter === 'mine' ? mine : live
  const selected = openId ? all.find((e) => e.id === openId) : undefined

  if (!me) return null

  return (
    <div className="space-y-8">
      <header className="glass relative overflow-clip rounded-[28px] p-6 sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-pine/30 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl">
            <p className="label-mono text-gold">Community · 마을 게시판</p>
            <h1 className="text-balance-ko mt-2.5 text-[28px] font-bold leading-tight tracking-tight text-snow sm:text-[36px]">
              모임을 열면, 루돌프들이 <br className="hidden sm:block" />
              어울릴 주인님을 찾아갑니다
            </h1>
            <p className="mt-3 text-[14.5px] leading-relaxed text-frost">
              호스트가 모임을 개최하면 마을의 루돌프들이 게시판을 훑어보고, 평소 주인님이 관심 있어 하던 것과 맞으면 알림으로 제안합니다.
            </p>
          </div>
          <Button size="lg" icon={<Plus className="size-5" />} onClick={() => setCreating(true)}>
            모임 개최하기
          </Button>
        </div>
      </header>

      {notice && (
        <div className="flex animate-rise flex-wrap items-center gap-4 rounded-2xl border border-pine-soft/30 bg-pine/15 px-4 py-3.5">
          <Megaphone className="size-5 shrink-0 text-pine-soft" />
          <p className="min-w-0 flex-1 text-[13.5px] leading-relaxed text-snow">
            <b className="font-semibold">‘{notice.title}’</b> 모임을 게시했습니다.{' '}
            {notice.invited.length > 0 ? (
              <>
                루돌프들이 어울릴 주민 {notice.invited.length}명을 찾아갔습니다.
                {notice.notified > 0 && <> {notice.notified}분께 알림으로 제안했고,</>}{' '}
                {notice.joined > 0 ? <>벌써 {notice.joined}명이 참여했습니다.</> : <>답을 기다리는 중입니다.</>}
              </>
            ) : (
              <>관심사가 맞는 주민이 나타나면 루돌프가 알림으로 제안합니다.</>
            )}
          </p>
          {!!notice.invited.length && <AvatarStack people={notice.invited} size={34} />}
          <button type="button" onClick={() => setNotice(null)} aria-label="닫기" className="rounded-full p-1.5 text-frost hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
          전체 {live.length}
        </Chip>
        <Chip active={filter === 'suggested'} onClick={() => setFilter('suggested')}>
          루돌프 추천 {suggested.length}
        </Chip>
        <Chip active={filter === 'mine'} onClick={() => setFilter('mine')}>
          참여 · 개최 {mine.length}
        </Chip>
        {scout.isPending && <span className="ml-1 text-[12px] text-frost-dim">{me.rudolph.name}가 게시판을 훑어보는 중…</span>}
      </div>

      {events.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="skeleton h-[236px] rounded-[24px]" />
          ))}
        </div>
      ) : events.isError ? (
        <ErrorNote>{events.error instanceof ApiError ? events.error.message : '게시판을 불러오지 못했습니다.'}</ErrorNote>
      ) : shown.length === 0 ? (
        <div className="glass flex flex-col items-center rounded-[28px] px-6 py-14 text-center">
          <Rudolph style={me.rudolph.style} size={112} />
          <p className="mt-5 text-lg font-bold text-snow">
            {filter === 'suggested' ? '아직 루돌프가 물어 온 모임이 없습니다' : filter === 'mine' ? '참여 중인 모임이 없습니다' : '게시판이 비어 있습니다'}
          </p>
          <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-frost">
            {filter === 'suggested' ? '취미와 가치관을 더 알려 주면 루돌프가 더 잘 찾아옵니다.' : '첫 모임을 열어 보세요. 루돌프들이 어울릴 주인님께 소문을 냅니다.'}
          </p>
          <Button className="mt-6" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            모임 개최하기
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((e) => (
            <li key={e.id} className="min-w-0">
              <EventCard event={e} onOpen={() => open(e.id)} />
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CreateEventModal
          onClose={() => setCreating(false)}
          onCreated={(res) => {
            setCreating(false)
            setNotice({ title: res.event.title, invited: res.invited, notified: res.notified, joined: Math.max(0, res.event.joined_count - 1) })
            qc.invalidateQueries({ queryKey: ['events'] })
            setFilter('all')
          }}
        />
      )}
      {openId && <EventModal id={openId} initial={selected} onClose={close} />}
    </div>
  )
}

function statusPill(e: CommunityEvent) {
  if (e.status === 'cancelled') return <Pill tone="frost">취소됨</Pill>
  if (e.status === 'ended') return <Pill tone="frost">종료</Pill>
  if (e.status === 'full') return <Pill tone="nose">마감</Pill>
  return (
    <Pill tone="pine" dot>
      모집 중
    </Pill>
  )
}

function EventCard({ event: e, onOpen }: { event: CommunityEvent; onOpen: () => void }) {
  const recommended = !!e.suggestion && !e.is_host
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'group relative flex h-full w-full flex-col overflow-hidden rounded-[24px] border p-5 text-left transition-transform duration-200 hover:-translate-y-1',
        recommended ? 'border-gold/45 bg-gradient-to-b from-gold/[0.13] to-white/[0.03]' : 'border-white/10 bg-white/[0.045]',
      )}
    >
      <span className="flex flex-wrap items-center gap-2">
        <Pill tone="gold">{e.category}</Pill>
        {statusPill(e)}
        {e.is_host && (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-gold">
            <Crown className="size-3" /> 내가 호스트
          </span>
        )}
        {!e.is_host && e.joined && (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-pine-soft">
            <Check className="size-3" /> 참여 중
          </span>
        )}
      </span>

      <span className="mt-3 line-clamp-2 text-[18px] font-bold leading-snug tracking-tight text-snow">{e.title}</span>
      <span className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-frost">{e.description}</span>

      {recommended && (
        <span className="mt-3 flex items-start gap-2 rounded-xl bg-night-950/45 px-3 py-2 text-[12.5px] leading-relaxed text-snow">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-gold" />
          <span className="line-clamp-2">{e.suggestion?.reason}</span>
        </span>
      )}

      <span className="mt-auto block pt-4">
        <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12.5px] text-frost">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5 text-frost-dim" /> {formatEventDate(e.date)} {e.time}
          </span>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0 text-frost-dim" /> <span className="truncate">{e.place}</span>
          </span>
        </span>
        <span className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <AvatarStack people={e.participants} size={30} max={5} />
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-frost">
            <Users className="size-3.5" /> {e.joined_count} / {e.capacity}
          </span>
        </span>
      </span>
    </button>
  )
}

function AvatarStack({ people, size = 32, max = 6 }: { people: PublicRudolph[]; size?: number; max?: number }) {
  const shown = people.slice(0, max)
  return (
    <span className="flex items-center">
      <span className="flex -space-x-2">
        {shown.map((p) => (
          <span
            key={p.user_id}
            title={`${p.rudolph_name} · ${p.nickname}님`}
            className="flex shrink-0 items-end justify-center overflow-hidden rounded-full bg-night-700 ring-2 ring-night-800"
            style={{ width: size, height: size }}
          >
            <Rudolph style={p.style} size={size - 2} glow={false} />
          </span>
        ))}
      </span>
      {people.length > max && <span className="ml-1.5 text-[11.5px] font-semibold text-frost-dim">+{people.length - max}</span>}
    </span>
  )
}

/* ── 모임 상세 ─────────────────────────────────────── */
function EventModal({ id, initial, onClose }: { id: string; initial?: CommunityEvent; onClose: () => void }) {
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  /** 들고 갈 자기소개서를 고르는 창 (join: 새로 참여 / change: 이미 참여한 모임의 소개서 바꾸기) */
  const [picking, setPicking] = useState<'join' | 'change' | null>(null)
  const query = useQuery({ queryKey: ['event', id], queryFn: () => api.event(id), initialData: initial })
  const e = query.data

  const sync = (event: CommunityEvent) => {
    qc.setQueryData(['event', id], event)
    qc.invalidateQueries({ queryKey: ['events'] })
    qc.invalidateQueries({ queryKey: ['notifications'] })
    qc.invalidateQueries({ queryKey: ['assistant'] })
  }
  const onError = (err: unknown) => setError(err instanceof ApiError ? err.message : '처리하지 못했습니다.')
  const [pickError, setPickError] = useState('')
  const join = useMutation({
    mutationFn: (cardId?: string) => api.joinEvent(id, cardId),
    onMutate: () => (setError(''), setPickError('')),
    onSuccess: (event) => {
      setPicking(null)
      sync(event)
    },
    onError: (err) => {
      const message = err instanceof ApiError ? err.message : '처리하지 못했습니다.'
      setPickError(message)
      setError(message)
    },
  })
  const { me } = useAuth()
  /** 소개서가 한 장도 없으면(예전 계정) 고르는 창 없이 기본값으로 참여 */
  const startJoin = () => (me?.cards.length ? (setPickError(''), setPicking('join')) : join.mutate(undefined))
  const leave = useMutation({ mutationFn: () => api.leaveEvent(id), onMutate: () => setError(''), onSuccess: sync, onError })
  const cancel = useMutation({
    mutationFn: () => api.cancelEvent(id),
    onMutate: () => setError(''),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['events'] })
      qc.invalidateQueries({ queryKey: ['notifications'] })
      onClose()
    },
    onError,
  })

  return (
    <Modal label="모임 상세" onClose={onClose} className="max-h-[92dvh] overflow-y-auto sm:max-w-[620px]">
      {!e ? (
        <div className="p-10 text-center text-sm text-frost">
          {query.isError ? (
            <>
              <ErrorNote>{query.error instanceof ApiError ? query.error.message : '모임을 찾지 못했습니다.'}</ErrorNote>
              <Button variant="ghost" className="mt-4" onClick={onClose}>
                닫기
              </Button>
            </>
          ) : (
            '모임 공고를 꺼내 오는 중…'
          )}
        </div>
      ) : (
        <div>
          <div
            className="relative px-5 pb-6 pt-6 sm:px-7"
            style={{ background: 'radial-gradient(420px 220px at 85% 0%, rgba(31,122,92,.5), transparent 70%), radial-gradient(360px 200px at 0% 0%, rgba(229,56,59,.28), transparent 70%)' }}
          >
            <button type="button" onClick={onClose} aria-label="닫기" className="absolute right-4 top-4 rounded-full p-2 text-frost hover:bg-white/10 hover:text-snow">
              <X className="size-4" />
            </button>
            <div className="flex flex-wrap items-center gap-2 pr-10">
              <Pill tone="gold">{e.category}</Pill>
              {statusPill(e)}
            </div>
            <h2 className="text-balance-ko mt-3 text-[24px] font-bold leading-snug tracking-tight text-snow sm:text-[28px]">{e.title}</h2>
            <dl className="mt-4 grid gap-2 text-[13.5px] text-frost sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-xl bg-night-950/40 px-3 py-2">
                <CalendarDays className="size-4 shrink-0 text-gold" />
                <dd className="font-semibold text-snow">
                  {formatEventDate(e.date)} {e.time}
                </dd>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-xl bg-night-950/40 px-3 py-2">
                <MapPin className="size-4 shrink-0 text-gold" />
                <dd className="truncate font-semibold text-snow">{e.place}</dd>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-night-950/40 px-3 py-2">
                <Users className="size-4 shrink-0 text-gold" />
                <dd className="font-semibold text-snow">
                  {e.joined_count} / {e.capacity}명
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-5 px-5 pb-6 pt-5 sm:px-7">
            {e.suggestion && !e.is_host && (
              <div className="flex items-start gap-3 rounded-2xl border border-gold/35 bg-gold/10 p-3.5">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-gold" />
                <div className="min-w-0">
                  <p className="text-[12px] font-bold text-gold">내 루돌프의 제안 · 관심사 일치 {Math.round(e.suggestion.score)}점</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-snow">{e.suggestion.reason}</p>
                </div>
              </div>
            )}

            <p className="whitespace-pre-wrap text-[14.5px] leading-[1.75] text-snow/90">{e.description}</p>

            {!!e.tags.length && (
              <div className="flex flex-wrap gap-1.5">
                {e.tags.map((t) => (
                  <span key={t} className="rounded-full bg-white/[0.07] px-2.5 py-1 text-[12px] font-medium text-frost">
                    #{t}
                  </span>
                ))}
              </div>
            )}

            {/* 내가 들고 온 소개서 (참여한 모임에서만) */}
            {e.joined && e.my_card && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pine-soft/30 bg-pine/15 px-3.5 py-3">
                <p className="flex min-w-0 items-center gap-2.5 text-[13.5px] text-snow">
                  <FileText className="size-4 shrink-0 text-pine-soft" />
                  <span className="min-w-0">
                    이 모임에는 <b className="font-bold">‘{cardLabel(e.my_card.title)}’</b>를 들고 왔습니다
                    <span className="block text-[12px] text-frost">참가자에게는 이 소개서의 사진과 소개만 보입니다.</span>
                  </span>
                </p>
                {e.status !== 'cancelled' && e.status !== 'ended' && (
                  <Button variant="ghost" size="sm" icon={<Repeat2 className="size-3.5" />} onClick={() => (setPickError(''), setPicking('change'))}>
                    소개서 바꾸기
                  </Button>
                )}
              </div>
            )}

            <div>
              <p className="mb-2.5 flex items-baseline justify-between gap-3 text-[13px] font-semibold text-snow">
                <span>
                  참여자 <span className="font-normal text-frost-dim">· {e.joined_count}명</span>
                </span>
                {e.joined && <span className="text-[11.5px] font-normal text-pine-soft">참여가 확정되어 사진과 소개가 공개되었습니다</span>}
              </p>
              {e.joined ? (
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {e.participants.map((p) => (
                    <PersonCard key={p.user_id} person={p} host={p.user_id === e.host.user_id} />
                  ))}
                </ul>
              ) : (
                <>
                  <ul className="flex flex-wrap gap-2">
                    {e.participants.map((p) => (
                      <li key={p.user_id} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3">
                        <span className="flex size-7 items-end justify-center overflow-hidden rounded-full bg-night-700">
                          <Rudolph style={p.style} size={26} glow={false} />
                        </span>
                        <span className="text-[12.5px] font-semibold text-snow">
                          {p.nickname}
                          {p.user_id === e.host.user_id && <span className="ml-1 font-normal text-gold">호스트</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-frost-dim">
                    <Lock className="mt-0.5 size-3.5 shrink-0 text-gold" />
                    참가자들의 사진과 소개는 참여가 확정된 뒤에 공개됩니다. 지금은 루돌프만 보입니다.
                  </p>
                </>
              )}
            </div>

            {/* 참여 전: 루돌프가 먼저 권하는 소개서 */}
            {!e.joined && e.status === 'open' && e.card_pick?.reason && (
              <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                <FileText className="mt-0.5 size-4 shrink-0 text-gold" />
                <div className="min-w-0">
                  <p className="text-[12px] font-bold text-gold">들고 갈 자기소개서 추천 · {cardLabel(e.card_pick.title)}</p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-snow">{e.card_pick.reason}</p>
                </div>
              </div>
            )}

            <ErrorNote>{error}</ErrorNote>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              {e.is_host ? (
                confirmCancel ? (
                  <>
                    <p className="text-[13px] text-frost">모임을 취소하면 참여자에게 알림이 갑니다.</p>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setConfirmCancel(false)}>
                        돌아가기
                      </Button>
                      <Button size="sm" loading={cancel.isPending} onClick={() => cancel.mutate()}>
                        취소 확정
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 text-[13px] font-semibold text-gold">
                      <Crown className="size-4" /> 내가 연 모임입니다
                    </p>
                    {e.status !== 'cancelled' && e.status !== 'ended' && (
                      <Button variant="ghost" size="sm" onClick={() => setConfirmCancel(true)}>
                        모임 취소
                      </Button>
                    )}
                  </>
                )
              ) : e.joined ? (
                <>
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-pine-soft">
                    <Check className="size-4" /> 참여 신청 완료
                  </p>
                  <Button variant="ghost" size="sm" loading={leave.isPending} onClick={() => leave.mutate()}>
                    참여 취소
                  </Button>
                </>
              ) : e.status === 'open' ? (
                <>
                  <p className="text-[13px] text-frost">들고 갈 자기소개서를 고른 뒤 참여합니다. 호스트에게 알림이 갑니다.</p>
                  <Button size="lg" loading={join.isPending} onClick={startJoin} icon={<Check className="size-5" />}>
                    참여하기
                  </Button>
                </>
              ) : (
                <p className="text-[13px] text-frost">
                  {e.status === 'full' ? '정원이 찼습니다.' : e.status === 'cancelled' ? '취소된 모임입니다.' : '종료된 모임입니다.'}
                </p>
              )}
            </div>

            {e.joined && <EventChatRoom eventId={e.id} />}
          </div>
        </div>
      )}

      {picking && e && (
        <CardPicker
          label={picking === 'join' ? '모임 참여' : '소개서 바꾸기'}
          title="어떤 자기소개서를 들고 갈까요?"
          description="이 모임 참가자에게는 고르신 소개서의 사진과 소개만 보입니다. 다른 소개서의 내용은 공개되지 않습니다."
          confirmLabel={picking === 'join' ? '이 소개서로 참여하기' : '이 소개서로 바꾸기'}
          initialId={picking === 'change' ? e.my_card?.id : undefined}
          recommended={e.card_pick}
          busy={join.isPending}
          error={pickError}
          onClose={() => setPicking(null)}
          onConfirm={(cardId) => join.mutate(cardId)}
        />
      )}
    </Modal>
  )
}

/** 참가자 한 명: 그 사람이 이 모임에 들고 온 소개서의 사진과 소개 (참여한 사람에게만 내려옴) */
function PersonCard({ person: p, host }: { person: EventPerson; host: boolean }) {
  const card = p.card
  const points = card ? [...card.hobbies, ...card.values] : []
  return (
    <li className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5">
      <span className="relative h-[84px] w-[66px] shrink-0 overflow-hidden rounded-xl bg-night-700 ring-1 ring-white/10">
        <Portrait url={card?.photo_url} seed={p.user_id} name={p.nickname} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[14px] font-bold text-snow">{p.nickname}님</span>
          {host && <Crown className="size-3.5 shrink-0 text-gold" aria-label="호스트" />}
          {p.is_me && <span className="shrink-0 text-[11.5px] font-semibold text-gold">나</span>}
        </span>
        {(p.job || p.region) && <span className="block truncate text-[11.5px] text-frost-dim">{[p.job, p.region].filter(Boolean).join(' · ')}</span>}
        <span className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-frost">{card?.intro || p.one_liner || '소개를 아직 적지 않았습니다.'}</span>
        {points.length > 0 && <span className="mt-1 block truncate text-[11.5px] text-frost-dim">{points.slice(0, 3).map((x) => `#${x}`).join(' ')}</span>}
      </span>
    </li>
  )
}

/* ── 모임 채팅방: 참가자끼리 만날 때까지 연락·공지 ─────────── */
function EventChatRoom({ eventId }: { eventId: string }) {
  const { me } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const chat = useQuery({ queryKey: ['event-chat', eventId], queryFn: () => api.eventChat(eventId), refetchInterval: 4000 })
  const messages = chat.data?.messages ?? []
  const readOnly = chat.data?.read_only ?? false

  // 최근 200건만 내려오므로 개수 대신 마지막 메시지 기준
  const lastId = messages[messages.length - 1]?.id
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [lastId])

  const send = async (ev: FormEvent) => {
    ev.preventDefault()
    const content = text.trim()
    if (!content) return
    setText('')
    setError('')
    try {
      qc.setQueryData(['event-chat', eventId], await api.sendEventChat(eventId, content))
    } catch (err) {
      setText(content)
      setError(err instanceof ApiError ? err.message : '메시지를 보내지 못했습니다.')
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <MessagesSquare className="size-4 text-gold" />
        <p className="text-[14px] font-bold text-snow">참가자 채팅방</p>
        <span className="text-[12px] text-frost-dim">· 참여한 분들만 볼 수 있어요</span>
      </header>
      <div ref={scroller} className="max-h-72 min-h-32 space-y-2.5 overflow-y-auto px-4 py-3.5">
        {chat.isError && <ErrorNote>{chat.error instanceof ApiError ? chat.error.message : '채팅방을 불러오지 못했습니다.'}</ErrorNote>}
        {!chat.isError && messages.length === 0 && (
          <p className="py-6 text-center text-[12.5px] text-frost-dim">아직 대화가 없습니다. 만나기 전 인사나 공지를 남겨 보세요.</p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === me?.id
          return (
            <div key={m.id} className={cx('flex items-end gap-2', mine && 'flex-row-reverse')}>
              {!mine && (
                <span className="flex size-8 shrink-0 items-end justify-center overflow-hidden rounded-xl bg-night-700">
                  {m.style && <Rudolph style={m.style} size={30} glow={false} />}
                </span>
              )}
              <div className={cx('max-w-[78%]', mine && 'text-right')}>
                {!mine && (
                  <p className="mb-0.5 text-[11.5px] font-semibold text-frost">
                    {m.nickname}
                    {m.is_host && <span className="ml-1 text-gold">호스트</span>}
                  </p>
                )}
                <p
                  className={cx(
                    'inline-block whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-left text-[14px] leading-relaxed',
                    mine ? 'rounded-br-md bg-gold text-ink' : 'rounded-bl-md border border-white/10 bg-night-600/80 text-snow',
                  )}
                >
                  {m.content}
                </p>
              </div>
              <span className="pb-0.5 font-mono text-[10px] text-frost-dim">{formatTime(m.created_at)}</span>
            </div>
          )
        })}
      </div>
      {readOnly ? (
        <p className="border-t border-white/10 px-4 py-3 text-center text-[12.5px] text-frost-dim">취소된 모임이라 지난 대화만 읽을 수 있습니다.</p>
      ) : (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-white/10 p-3">
          <textarea
            rows={1}
            value={text}
            onChange={(ev) => setText(ev.target.value)}
            onKeyDown={submitOnEnter}
            placeholder="참가자들에게 메시지 보내기"
            maxLength={500}
            aria-label="모임 채팅 메시지"
            className="field-sizing-content max-h-28 min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-white/10 bg-night-900/70 px-3.5 py-2 text-[14px] leading-6 text-snow placeholder:text-frost-dim/70 focus:border-gold/70 focus:outline-none"
          />
          <Button type="submit" disabled={!text.trim()} aria-label="보내기" className="h-10 w-10 shrink-0 px-0">
            <Send className="size-4" />
          </Button>
        </form>
      )}
      {error && (
        <div className="px-3 pb-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </section>
  )
}

/* ── 모임 개최 ─────────────────────────────────────── */
const SAMPLE_EVENT: EventInput = {
  title: '이브에 혼자인 사람들끼리, 성수 재즈바 번개',
  description:
    '크리스마스이브 저녁에 약속 없는 분들끼리 가볍게 모여요. 라이브 재즈 들으면서 각자 올해 제일 좋았던 영화 한 편씩 소개하기!\n처음 오시는 분도 어색하지 않게 제가 진행할게요.',
  category: '파티',
  tags: ['크리스마스', '솔로 환영', '재즈', '소규모'],
  date: '2026-12-24',
  time: '19:30',
  place: '서울 성수 재즈바',
  capacity: 6,
}

function CreateEventModal({
  onClose, onCreated,
}: {
  onClose: () => void
  onCreated: (res: { event: CommunityEvent; notified: number; invited: PublicRudolph[] }) => void
}) {
  const { me } = useAuth()
  const [form, setForm] = useState<EventInput>({
    title: '', description: '', category: '파티', tags: [], date: '2026-12-24', time: '19:00', place: '', capacity: 6,
  })
  const [tagText, setTagText] = useState('')
  const [error, setError] = useState('')
  const set = <K extends keyof EventInput>(key: K, value: EventInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  const create = useMutation({
    mutationFn: async () => {
      // 루돌프들이 소문을 내는 시간을 잠깐 표시
      const [res] = await Promise.all([api.createEvent(form), new Promise((r) => setTimeout(r, 1600))])
      return res
    },
    onSuccess: onCreated,
    onError: (e) => setError(e instanceof ApiError ? e.message : '모임을 게시하지 못했습니다.'),
  })

  const toggleTag = (t: string) =>
    set('tags', form.tags.includes(t) ? form.tags.filter((x) => x !== t) : form.tags.length < 6 ? [...form.tags, t] : form.tags)
  const addTag = () => {
    const t = tagText.trim().replace(/^#/, '')
    if (t && !form.tags.includes(t) && form.tags.length < 6) set('tags', [...form.tags, t])
    setTagText('')
  }

  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (form.title.trim().length < 4) return setError('모임 이름을 4자 이상 적어 주세요.')
    if (form.description.trim().length < 10) return setError('어떤 모임인지 조금만 더 소개해 주세요.')
    if (!form.place.trim()) return setError('장소를 적어 주세요.')
    if (!form.date || !form.time) return setError('날짜와 시간을 정해 주세요.')
    setError('')
    create.mutate()
  }

  const tags = [...TAG_SUGGESTIONS, ...form.tags.filter((t) => !TAG_SUGGESTIONS.includes(t))]

  return (
    <Modal label="모임 개최하기" onClose={onClose} dismissable={!create.isPending} align="full" className="flex h-dvh flex-col sm:h-auto sm:max-h-[92dvh] sm:max-w-[640px]">
      <header className="flex items-start gap-3 px-5 pb-4 pt-5 sm:px-7 sm:pt-6">
        <span className="flex size-12 shrink-0 items-end justify-center overflow-hidden rounded-2xl bg-night-700 ring-1 ring-white/10">
          <Rudolph style={me?.rudolph.style} size={46} glow={false} talking={create.isPending} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="label-mono text-gold">Host · 모임 공고</p>
          <h2 className="mt-1 text-[21px] font-bold tracking-tight text-snow sm:text-[24px]">모임 개최하기</h2>
          <p className="mt-0.5 text-[13px] text-frost">게시하면 루돌프들이 관심 있을 주인님께 알림으로 제안합니다.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => (setForm((f) => ({ ...SAMPLE_EVENT, card_id: f.card_id })), setError(''))} className="shrink-0">
          예시
        </Button>
        <button type="button" onClick={onClose} disabled={create.isPending} aria-label="닫기" className="flex size-9 shrink-0 items-center justify-center rounded-xl text-frost-dim hover:bg-white/10 hover:text-snow disabled:opacity-40">
          <X className="size-4" />
        </button>
      </header>

      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain border-t border-white/[0.07] px-5 py-5 sm:px-7">
          <Field label="모임 이름" required>
            <Input value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="이브에 혼자인 사람들끼리, 성수 재즈바 번개" maxLength={60} autoFocus />
          </Field>
          <Field label="소개" required hint="어떤 분이 오면 좋을지도 적어 주세요">
            <Textarea value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="무엇을 하는 모임인지, 분위기는 어떤지 알려 주세요." maxLength={800} className="min-h-24" />
          </Field>

          <div>
            <p className="mb-2.5 text-sm font-semibold text-snow">종류</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <Chip key={c} active={form.category === c} onClick={() => set('category', c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_130px_110px]">
            <Field label="날짜" required>
              <Input type="date" value={form.date} min="2026-12-01" max="2027-01-31" onChange={(e) => set('date', e.target.value)} className="[color-scheme:dark]" />
            </Field>
            <Field label="시간" required>
              <Input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} className="[color-scheme:dark]" />
            </Field>
            <Field label="정원">
              <Input
                type="number"
                inputMode="numeric"
                min={2}
                max={30}
                value={form.capacity}
                onChange={(e) => set('capacity', Math.max(2, Math.min(30, Number(e.target.value) || 2)))}
              />
            </Field>
          </div>
          <Field label="장소" required>
            <Input value={form.place} onChange={(e) => set('place', e.target.value)} placeholder="서울 성수 재즈바" maxLength={60} />
          </Field>

          {(me?.cards.length ?? 0) > 1 && (
            <div>
              <p className="mb-1 text-sm font-semibold text-snow">호스트로 들고 갈 자기소개서</p>
              <p className="mb-2.5 text-[12.5px] text-frost-dim">참가자에게는 고른 소개서의 사진과 소개만 보입니다.</p>
              <div className="flex flex-wrap gap-2">
                {me?.cards.map((card) => (
                  <Chip key={card.id} active={(form.card_id ?? me.cards[0].id) === card.id} onClick={() => set('card_id', card.id)}>
                    {card.title}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-snow">
              키워드 <span className="text-xs font-normal text-frost-dim">루돌프가 관심사와 맞춰 보는 단서 · {form.tags.length} / 6</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {tags.map((t) => (
                <Chip key={t} active={form.tags.includes(t)} onClick={() => toggleTag(t)}>
                  {t}
                </Chip>
              ))}
              <ChipInput value={tagText} onChange={setTagText} onAdd={addTag} label="키워드 직접 입력" />
            </div>
          </div>
        </div>

        <footer className="space-y-3 border-t border-white/[0.07] bg-night-950/50 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-7">
          <ErrorNote>{error}</ErrorNote>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12px] leading-relaxed text-frost-dim">{create.isPending ? '루돌프들이 마을에 소문을 내는 중…' : '호스트는 자동으로 참여자가 됩니다.'}</p>
            <Button type="submit" size="lg" loading={create.isPending} icon={<Megaphone className="size-5" />}>
              게시하기
            </Button>
          </div>
        </footer>
      </form>
    </Modal>
  )
}
