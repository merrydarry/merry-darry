import { Navigate, useSearchParams } from 'react-router-dom'

/**
 * 구글 로그인 도입 전에 보낸 메일 속 링크 (/open · /decide · /magic ?token=…)
 * - 이제 링크만으로는 로그인되지 않음
 * - 토큰에 적힌 매칭 화면으로 보내기만 하고, 열람은 구글 로그인 뒤에 가능
 */
export default function LegacyMailLink() {
  const [params] = useSearchParams()
  const matchId = matchIdOf(params.get('token'))
  return <Navigate to={matchId ? `/matches/${matchId}?from=mail` : '/'} replace />
}

/** 토큰 본문(base64url JSON)의 매칭 id — 화면 이동에만 쓰며 권한은 서버가 로그인으로 판단 */
function matchIdOf(token: string | null): string | null {
  try {
    const body = (token ?? '').split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
    const payload: unknown = JSON.parse(atob(body))
    const id = (payload as { m?: unknown } | null)?.m
    return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null
  } catch {
    return null
  }
}
