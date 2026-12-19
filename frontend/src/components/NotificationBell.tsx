import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CalendarHeart, DoorOpen, HeartHandshake, Megaphone, UserPlus, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import type { Notification, NotificationKind, NotificationList } from '../lib/api'
import Rudolph from './Rudolph'
import { cx } from './ui'

const KIND: Record<NotificationKind, { icon: typeof Bell; tone: string; label: string }> = {
  event_suggestion: { icon: CalendarHeart, tone: 'bg-gold text-ink', label: '모임 제안' },
  event_joined: { icon: UserPlus, tone: 'bg-pine text-white', label: '참여' },
  event_cancelled: { icon: XCircle, tone: 'bg-night-500 text-snow', label: '모임 취소' },
  match_created: { icon: HeartHandshake, tone: 'bg-nose text-white', label: '성사' },
  match_connected: { icon: HeartHandshake, tone: 'bg-pine text-white', label: '연결' },
  match_declined: { icon: XCircle, tone: 'bg-night-500 text-snow', label: '종료' },
  match_ended: { icon: DoorOpen, tone: 'bg-night-500 text-snow', label: '대화방 종료' },
}

export function timeAgo(iso: string) {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime())
  const min = Math.floor(diff / 60_000)
  if (min < 1) return '방금'
  if (min < 60) return `${min}분 전`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour}시간 전`
  return `${Math.floor(hour / 24)}일 전`
}

/** 헤더의 알림 종: 루돌프가 물어 온 모임 제안, 성사·연결 소식 */
export default function NotificationBell() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  const query = useQuery({ queryKey: ['notifications'], queryFn: api.notifications, refetchInterval: 15_000 })
  const read = useMutation({
    mutationFn: (ids?: string[]) => api.readNotifications(ids),
    onSuccess: (data) => qc.setQueryData<NotificationList>(['notifications'], data),
  })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const items = query.data?.items ?? []
  const unread = query.data?.unread ?? 0

  const go = (n: Notification) => {
    if (!n.read) read.mutate([n.id])
    setOpen(false)
    if (n.link) navigate(n.link)
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `알림 ${unread}건` : '알림'}
        aria-expanded={open}
        className={cx(
          'relative flex size-10 items-center justify-center rounded-full border transition-colors',
          open ? 'border-gold/50 bg-gold/10 text-gold' : 'border-white/10 bg-white/[0.04] text-frost hover:bg-white/10 hover:text-snow',
        )}
      >
        <Bell className={cx('size-[18px]', unread > 0 && !open && 'animate-sway')} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-nose px-1 text-[10.5px] font-bold text-white ring-2 ring-night-950">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="알림"
          className="fixed inset-x-3 top-[68px] z-50 animate-pop overflow-hidden rounded-[22px] border border-white/10 shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]"
          style={{ background: 'linear-gradient(180deg,#182846,#0e192d)' }}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <p className="text-[14.5px] font-bold text-snow">
              알림 {unread > 0 && <span className="ml-1 text-[12px] font-semibold text-nose-soft">새 소식 {unread}</span>}
            </p>
            {unread > 0 && (
              <button type="button" onClick={() => read.mutate(undefined)} className="text-[12px] font-semibold text-gold hover:underline">
                모두 읽음
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <Megaphone className="size-7 text-frost-dim" />
              <p className="mt-3 text-[13.5px] font-semibold text-snow">아직 소식이 없습니다</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-frost-dim">루돌프가 어울릴 모임이나 인연을 찾으면 여기로 알려 드립니다.</p>
            </div>
          ) : (
            <ul className="max-h-[min(62dvh,460px)] divide-y divide-white/[0.06] overflow-y-auto">
              {items.map((n) => {
                const kind = KIND[n.kind] ?? KIND.event_suggestion
                const Icon = kind.icon
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(n)}
                      className={cx('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.06]', !n.read && 'bg-gold/[0.06]')}
                    >
                      <span className="relative mt-0.5 shrink-0">
                        <span className="flex size-10 items-end justify-center overflow-hidden rounded-xl bg-night-700">
                          {n.actor ? <Rudolph style={n.actor.style} size={38} glow={false} /> : <Rudolph size={38} glow={false} />}
                        </span>
                        <span className={cx('absolute -bottom-1 -right-1 flex size-[18px] items-center justify-center rounded-full ring-2 ring-night-800', kind.tone)}>
                          <Icon className="size-2.5" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-gold">{kind.label}</span>
                          <span className="text-[11px] text-frost-dim">{timeAgo(n.created_at)}</span>
                          {!n.read && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-nose" />}
                        </span>
                        <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug text-snow">{n.title}</span>
                        {n.body && <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-relaxed text-frost">{n.body}</span>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
