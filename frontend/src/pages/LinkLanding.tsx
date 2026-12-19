import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Wordmark } from '../components/Layout'
import Rudolph from '../components/Rudolph'
import Snow from '../components/Snow'
import { Button, ErrorNote } from '../components/ui'

/**
 * 메일 속 링크가 도착하는 곳.
 *  - /open?token=…    : 매칭 메일의 ‘상대 사진 · 대화록 보러 가기’ (로그인 없이 바로 열람)
 *  - /decide?token=…  : 수락/거절을 반영하고 매칭 상세로 이동
 *  - /magic?token=…   : 로그인 링크
 */
export default function LinkLanding({ kind }: { kind: 'decide' | 'open' | 'magic' }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return // StrictMode 이중 실행 방지 (결재는 한 번만)
    started.current = true
    const token = params.get('token')
    if (!token) {
      setError('링크가 올바르지 않습니다.')
      return
    }
    ;(async () => {
      try {
        if (kind === 'decide') {
          const res = await api.decideByToken(token)
          signIn(res.token)
          navigate(`/matches/${res.match_id}?from=mail`, { replace: true })
        } else if (kind === 'open') {
          const res = await api.openByToken(token)
          signIn(res.token)
          navigate(`/matches/${res.match_id}?from=open`, { replace: true })
        } else {
          const res = await api.magic(token)
          signIn(res.token, res.me)
          navigate(res.me.onboarded ? '/home' : '/start', { replace: true })
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : '링크를 처리하지 못했습니다.')
      }
    })()
  }, [kind, navigate, params, signIn])

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-5 text-center">
      <Snow density={0.6} />
      <div className="relative z-10 flex flex-col items-center">
        <Wordmark size="lg" />
        <div className="mt-10 animate-float">
          <Rudolph size={150} style={{ hat: 'santa', scarf: 'red' }} talking={!error} />
        </div>
        {error ? (
          <div className="mt-6 max-w-sm space-y-4">
            <ErrorNote>{error}</ErrorNote>
            <Link to="/">
              <Button variant="ghost">처음으로</Button>
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-6 text-lg font-bold text-snow">
              {kind === 'decide' ? '결재 서류를 접수하는 중입니다' : kind === 'open' ? '소개팅 보고서를 꺼내 오는 중입니다' : '루돌프가 문을 열어 드리는 중입니다'}
            </p>
            <p className="mt-1.5 text-sm text-frost">잠시만 기다려 주세요…</p>
          </>
        )}
      </div>
    </div>
  )
}
