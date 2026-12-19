import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CalendarHeart, DoorOpen, HeartHandshake, Megaphone, UserPlus, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import type { Notification, NotificationKind, NotificationList } from '../lib/api'
import Rudolph from './Rudolph'
import { cx } from './ui'

const KIND: Record<NotificationKind, { icon: typeof Bell; tone: string; label: string }> = {
  event_suggestion: { icon: CalendarHeart, tone: 'bg-foreground text-white', label: '모임 제안' },
  event_joined: { icon: UserPlus, tone: 'bg-success text-white', label: '참여' },
  event_cancelled: { icon: XCircle, tone: 'bg-muted text-foreground', label: '모임 취소' },
  match_created: { icon: HeartHandshake, tone: 'bg-primary text-white', label: '성사' },
  match_connected: { icon: HeartHandshake, tone: 'bg-success text-white', label: '연결' },
  match_declined: { icon: XCircle, tone: 'bg-muted text-foreground', label: '종료' },
  match_ended: { icon: DoorOpen, tone: 'bg-muted text-foreground', label: '대화방 종료' },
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
          'press relative flex size-10 items-center justify-center rounded-[10px] text-foreground transition-colors hover:bg-muted',
          open && 'bg-muted',
        )}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="알림"
          className="pop-in fixed inset-x-3 top-[68px] z-50 overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_12px_32px_rgba(25,31,40,0.12)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-[14.5px] font-bold text-foreground">
              알림 {unread > 0 && <span className="ml-1 text-[12px] font-semibold text-brand-ink">새 소식 {unread}</span>}
            </p>
            {unread > 0 && (
              <button type="button" onClick={() => read.mutate(undefined)} className="text-[12px] font-semibold text-brand-ink hover:underline">
                모두 읽음
              </button>
            )}
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <Megaphone className="size-7 text-subtle" />
              <p className="mt-3 text-[13.5px] font-semibold text-foreground">아직 소식이 없습니다</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-subtle">루돌프가 어울릴 모임이나 인연을 찾으면 여기로 알려 드립니다.</p>
            </div>
          ) : (
            <ul className="max-h-[min(62dvh,460px)] divide-y divide-border overflow-y-auto">
              {items.map((n) => {
                const kind = KIND[n.kind] ?? KIND.event_suggestion
                const Icon = kind.icon
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(n)}
                      className={cx('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted', !n.read && 'bg-brand-tint/50')}
                    >
                      <span className="relative mt-0.5 shrink-0">
                        <span className="flex size-10 items-end justify-center overflow-hidden rounded-xl bg-cream">
                          {n.actor ? <Rudolph style={n.actor.style} size={38} glow={false} /> : <Rudolph size={38} glow={false} />}
                        </span>
                        <span className={cx('absolute -bottom-1 -right-1 flex size-[18px] items-center justify-center rounded-full ring-2 ring-surface', kind.tone)}>
                          <Icon className="size-2.5" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-brand-ink">{kind.label}</span>
                          <span className="text-[11px] text-subtle">{timeAgo(n.created_at)}</span>
                          {!n.read && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" />}
                        </span>
                        <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug text-foreground">{n.title}</span>
                        {n.body && <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-relaxed text-muted-foreground">{n.body}</span>}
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
