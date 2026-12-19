import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import Layout from './components/Layout'
import Rudolph from './components/Rudolph'
import { Button, Spinner } from './components/ui'
import { useAuth } from './lib/auth'
import Community from './pages/Community'
import Home from './pages/Home'
import Landing from './pages/Landing'
import LegacyMailLink from './pages/LinkLanding'
import MatchDetail from './pages/MatchDetail'
import Matches from './pages/Matches'
import MeetingRoom from './pages/MeetingRoom'
import MyRudolph from './pages/MyRudolph'

/** 로그인 + 온보딩을 마친 주인님만 들어올 수 있는 구역 */
function Guard({ children }: { children: ReactNode }) {
  const { token, me, loading, error, retry, leftOnPurpose } = useAuth()
  const location = useLocation()
  // 로그인 없이 들어온 주소(메일 링크 등)는 기억해 두었다가 로그인 뒤 그 화면으로 이동
  if (!token) {
    const from = leftOnPurpose ? undefined : { from: location.pathname + location.search }
    return <Navigate to="/" replace state={from} />
  }
  if (error && !me) return <Offline message={error} onRetry={retry} />
  if (loading || !me) return <Spinner label="루돌프를 부르는 중…" />
  if (!me.onboarded) return <Navigate to="/start" replace />
  return <>{children}</>
}

function Offline({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <Rudolph size={120} style={{ acc: 'earmuffs', scarf: 'red' }} />
      <p className="text-lg font-bold text-foreground">루돌프가 눈길에 발이 묶였습니다</p>
      <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{message}</p>
      <Button variant="ghost" onClick={onRetry}>
        다시 시도
      </Button>
    </div>
  )
}

/** 화면이 바뀌면 맨 위에서 시작 */
function ScrollToTop() {
  const { pathname } = useLocation()
  const prev = useRef(pathname)
  useEffect(() => {
    // 채용 모달은 첫 화면 위에 뜨므로(/ ↔ /start) 뒤 화면은 고정
    const overlay = ['/', '/start']
    const keep = overlay.includes(prev.current) && overlay.includes(pathname)
    prev.current = pathname
    if (!keep) window.scrollTo({ top: 0 })
  }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
      <Route path="/" element={<Landing />} />
      {/* 채용 절차는 첫 화면 위에 모달로 표시 */}
      <Route path="/start" element={<Landing start />} />
      {/* 구글 로그인 도입 전에 보낸 메일 속 링크 */}
      <Route path="/decide" element={<LegacyMailLink />} />
      <Route path="/open" element={<LegacyMailLink />} />
      <Route path="/magic" element={<LegacyMailLink />} />
      <Route
        element={
          <Guard>
            <Layout />
          </Guard>
        }
      >
        <Route path="/home" element={<Home />} />
        <Route path="/meetings/:id" element={<MeetingRoom />} />
        <Route path="/matches" element={<Matches />} />
        <Route path="/matches/:id" element={<MatchDetail />} />
        <Route path="/community" element={<Community />} />
        <Route path="/me" element={<MyRudolph />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
