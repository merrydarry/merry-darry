import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Home, Inbox, LogOut, MessageCircleHeart, Tent } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import NotificationBell from './NotificationBell'
import Rudolph from './Rudolph'
import Snow from './Snow'
import { cx } from './ui'

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <span
        className={cx(
          'relative inline-flex items-center justify-center rounded-xl bg-night-700 ring-1 ring-white/10',
          size === 'lg' ? 'size-11' : 'size-9',
        )}
      >
        <Rudolph size={size === 'lg' ? 40 : 32} glow={false} />
      </span>
      <span className={cx('font-display leading-none tracking-tight text-snow', size === 'lg' ? 'text-[28px]' : 'text-[22px]')}>
        메리<span className="text-nose">대리</span>
      </span>
    </span>
  )
}

const NAV = [
  { to: '/home', label: '마을', icon: Home },
  { to: '/community', label: '커뮤니티', icon: Tent },
  { to: '/matches', label: '매칭함', icon: Inbox },
  { to: '/me', label: '내 루돌프', icon: MessageCircleHeart },
]

export default function Layout() {
  const { me, signOut } = useAuth()
  const navigate = useNavigate()
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, staleTime: 60_000 })
  const pending = useQuery({
    queryKey: ['matches'],
    queryFn: api.matches,
    refetchInterval: 15_000,
    select: (list) => list.filter((m) => m.status === 'pending' && m.my_decision === 'pending').length,
  })

  return (
    <div className="relative min-h-dvh">
      <Snow density={0.7} />

      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-night-950/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/home" aria-label="메리대리 홈">
            <Wordmark />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cx(
                    'relative inline-flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors',
                    isActive ? 'bg-white/10 text-snow' : 'text-frost hover:bg-white/5 hover:text-snow',
                  )
                }
              >
                <Icon className="size-4" />
                {label}
                {to === '/matches' && !!pending.data && (
                  <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-nose px-1.5 text-[11px] font-bold text-white">
                    {pending.data}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {health.data && (
              <span
                title={health.data.llm === 'claude' ? `Claude 연결됨 · ${health.data.model}` : 'API 키가 없어 대본 모드로 동작 중'}
                className={cx(
                  'hidden h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold lg:inline-flex',
                  health.data.llm === 'claude'
                    ? 'border-pine-soft/30 bg-pine/15 text-pine-soft'
                    : 'border-gold/30 bg-gold/10 text-gold',
                )}
              >
                <span className={cx('size-1.5 rounded-full', health.data.llm === 'claude' ? 'bg-pine-soft' : 'bg-gold')} />
                {health.data.llm === 'claude' ? 'Claude 연결됨' : '대본 모드'}
              </span>
            )}
            <NotificationBell />
            {me && (
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-1.5">
                <span className="flex size-8 items-center justify-center overflow-hidden rounded-full bg-night-700">
                  <Rudolph style={me.rudolph.style} size={30} glow={false} />
                </span>
                <span className="hidden max-w-28 truncate text-[13px] font-semibold text-snow sm:block">{me.nickname}</span>
                <button
                  type="button"
                  onClick={() => {
                    signOut()
                    navigate('/')
                  }}
                  aria-label="로그아웃"
                  title="로그아웃"
                  className="flex size-7 items-center justify-center rounded-full text-frost-dim transition-colors hover:bg-white/10 hover:text-snow"
                >
                  <LogOut className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 md:pb-16">
        <Outlet />
      </main>

      {/* 모바일 하단 탭 */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-night-950/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cx(
                  'relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                  isActive ? 'text-gold' : 'text-frost-dim',
                )
              }
            >
              <span className="relative">
                <Icon className="size-5" />
                {to === '/matches' && !!pending.data && (
                  <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-nose px-1 text-[10px] font-bold text-white">
                    {pending.data}
                  </span>
                )}
              </span>
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
