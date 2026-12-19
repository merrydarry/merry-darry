import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { LogOut, UserRound } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import NotificationBell from './NotificationBell'
import Rudolph from './Rudolph'
import { Img, cx } from './ui'

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <img
      src="/logo.png"
      alt="Merry Darry"
      width={110}
      height={28}
      draggable={false}
      className={cx('w-auto', size === 'lg' ? 'h-9' : 'h-7')}
    />
  )
}

const NAV = [
  { to: '/home', label: '마을', icon: 'i-cottage' },
  { to: '/community', label: '커뮤니티', icon: 'i-tent' },
  { to: '/matches', label: '매칭함', icon: 'i-mailbox' },
  { to: '/me', label: '내 루돌프', icon: 'i-idcard' },
]

const DAY_MS = 86_400_000

/** 크리스마스(12/25)까지 남은 날 (지났으면 다음 해 기준) */
export function daysToChristmas(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let christmas = new Date(now.getFullYear(), 11, 25)
  if (today > christmas) christmas = new Date(now.getFullYear() + 1, 11, 25)
  return Math.round((christmas.getTime() - today.getTime()) / DAY_MS)
}

function PendingBadge({ count, className }: { count?: number; className?: string }) {
  if (!count) return null
  return (
    <span className={cx('grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-white', className)}>
      {count}
    </span>
  )
}

function AccountMenu() {
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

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

  if (!me) return null
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[14px] font-semibold transition-colors hover:bg-muted [&_svg]:size-4'
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="계정 메뉴"
        aria-expanded={open}
        className="press flex h-10 items-center gap-2 rounded-[10px] pl-1.5 pr-2 hover:bg-muted"
      >
        <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-cream">
          <Rudolph style={me.rudolph.style} size={28} glow={false} />
        </span>
        <span className="hidden max-w-24 truncate text-[14px] font-semibold sm:inline">{me.nickname}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="pop-in absolute right-0 top-12 z-50 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-[0_12px_32px_rgba(25,31,40,0.12)]"
        >
          <div className="px-3 pb-2 pt-1.5">
            <div className="text-[14px] font-semibold">{me.nickname} 주인님</div>
            <div className="truncate text-[12px] text-muted-foreground">{me.rudolph.name} 담당</div>
          </div>
          <div className="my-1 h-px bg-border" />
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); navigate('/me') }}>
            <UserRound />내 루돌프
          </button>
          <button
            type="button"
            role="menuitem"
            className={cx(item, 'text-destructive hover:bg-destructive-tint')}
            onClick={() => {
              signOut()
              navigate('/')
            }}
          >
            <LogOut />로그아웃
          </button>
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const pending = useQuery({
    queryKey: ['matches'],
    queryFn: api.matches,
    refetchInterval: 15_000,
    select: (list) => list.filter((m) => m.status === 'pending' && m.my_decision === 'pending').length,
  })
  const dDay = daysToChristmas()

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-[10px] focus:bg-surface focus:px-4 focus:py-2"
      >
        본문으로 건너뛰기
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-4 md:px-6">
          <Link to="/home" className="press flex shrink-0 items-center" aria-label="메리대리 홈">
            <Wordmark />
          </Link>
          <nav className="hidden h-full items-stretch gap-6 md:flex" aria-label="주요 메뉴">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx(
                    'flex items-center gap-2 border-b-2 text-[15px] font-semibold outline-none transition-colors focus-visible:text-foreground',
                    isActive ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Img name={n.icon} className={cx('size-6 transition', !isActive && 'opacity-60 grayscale-[40%]')} />
                    {n.label}
                    {n.to === '/matches' && <PendingBadge count={pending.data} />}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {dDay > 0 && (
              <span className="mr-2 hidden text-[13px] font-semibold text-brand-ink lg:inline">크리스마스까지 D-{dDay}</span>
            )}
            <NotificationBell />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-[1200px] px-4 pb-28 pt-8 md:px-6 md:pb-24 md:pt-12">
        <Outlet />
      </main>

      {/* 모바일 하단 탭 */}
      <nav
        aria-label="주요 메뉴"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-4">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cx(
                  'press flex min-h-14 flex-col items-center justify-center gap-1 text-[12px] font-semibold',
                  isActive ? 'text-foreground' : 'text-muted-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <Img name={n.icon} className={cx('size-7 transition', !isActive && 'opacity-55 grayscale-[50%]')} />
                    {n.to === '/matches' && <PendingBadge count={pending.data} className="absolute -right-2 -top-1" />}
                  </span>
                  {n.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
