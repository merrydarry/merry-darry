import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, ApiError } from '../lib/api'
import type { Me } from '../lib/api'
import { useAuth } from '../lib/auth'
import { inAppBrowser, mountGoogleButton } from '../lib/google'
import { Button, ErrorNote } from './ui'

/**
 * 구글 로그인 버튼 한 개
 * - 가입과 로그인이 같은 버튼: 처음 온 구글 계정이면 그 자리에서 계정 생성
 * - 로그인에 성공하면 세션을 저장하고 `onSignedIn` 호출
 */
export default function GoogleSignIn({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const { signIn } = useAuth()
  const config = useQuery({ queryKey: ['auth-config'], queryFn: api.authConfig, staleTime: Infinity, retry: 1 })
  const clientId = config.data?.google_client_id ?? ''
  const box = useRef<HTMLDivElement>(null)
  const [button, setButton] = useState<'loading' | 'ready' | 'blocked'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const done = useRef(onSignedIn)
  done.current = onSignedIn

  useEffect(() => {
    const parent = box.current
    if (!clientId || !parent) return
    let alive = true
    let release = () => {}
    setButton('loading')

    const onCredential = async (credential: string) => {
      if (!alive) return
      setError('')
      setBusy(true)
      try {
        const res = await api.googleLogin(credential)
        if (!alive) return
        signIn(res.token, res.me)
        done.current(res.me)
      } catch (e) {
        if (alive) setError(e instanceof ApiError ? e.message : '로그인에 실패했습니다. 다시 시도해 주세요.')
      } finally {
        if (alive) setBusy(false)
      }
    }

    mountGoogleButton(parent, { clientId, onCredential }).then(
      (cleanup) => {
        release = cleanup
        if (alive) setButton('ready')
        else cleanup()
      },
      () => alive && setButton('blocked'),
    )
    return () => {
      alive = false
      release()
    }
  }, [clientId, signIn, attempt])

  if (config.isPending) return <div className="skeleton h-11 w-full rounded-full" aria-label="로그인 준비 중" />

  if (config.isError) {
    return (
      <div className="space-y-3">
        <ErrorNote>서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNote>
        <Button variant="ghost" className="w-full" onClick={() => void config.refetch()}>
          다시 시도
        </Button>
      </div>
    )
  }

  if (!clientId) {
    return (
      <p className="rounded-2xl border border-primary/40 bg-brand-tint px-4 py-3 text-[13px] leading-relaxed text-foreground">
        구글 로그인이 아직 설정되지 않았습니다. 서버 환경 변수 <code className="tabular-nums text-brand-ink">GOOGLE_CLIENT_ID</code>에 OAuth
        클라이언트 ID를 등록해 주세요.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative flex min-h-11 items-center justify-center">
        {/* 구글이 그리는 버튼 자리: 다크 테마에서 iframe 배경이 하얗게 뜨지 않도록 color-scheme 고정 */}
        <div
          ref={box}
          style={{ colorScheme: 'light' }}
          className={`flex w-full justify-center transition-opacity ${button === 'ready' && !busy ? '' : 'pointer-events-none opacity-0'}`}
        />
        {button === 'loading' && <div className="skeleton absolute inset-0 rounded-full" aria-hidden />}
        {busy && (
          <p className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-semibold text-foreground" role="status">
            <span className="size-4 animate-spin rounded-full border-2 border-border border-t-gold" aria-hidden />
            루돌프가 문을 열어 드리는 중…
          </p>
        )}
      </div>

      {button === 'blocked' && (
        <div className="space-y-3">
          <ErrorNote>구글 로그인 버튼을 불러오지 못했습니다. 광고 차단 프로그램이나 네트워크 연결을 확인해 주세요.</ErrorNote>
          <Button variant="ghost" className="w-full" onClick={() => setAttempt((n) => n + 1)}>
            다시 시도
          </Button>
        </div>
      )}
      <ErrorNote>{error}</ErrorNote>
      {inAppBrowser() && (
        <p className="rounded-xl border border-border bg-muted px-3 py-2 text-[12.5px] leading-relaxed text-muted-foreground">
          카카오톡·인스타그램 안의 브라우저에서는 구글 로그인이 막힐 수 있습니다. 오른쪽 위 메뉴에서 <strong className="font-semibold text-foreground">다른 브라우저로 열기</strong>를
          눌러 Chrome이나 Safari에서 열어 주세요.
        </p>
      )}
    </div>
  )
}
