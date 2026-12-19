import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, tokenStore } from './api'
import type { Me } from './api'
import { forgetGoogleSession } from './google'

type AuthValue = {
  token: string | null
  me: Me | undefined
  loading: boolean
  /** 서버에 닿지 못했을 때의 안내 문구 (없으면 빈 문자열) */
  error: string
  retry: () => void
  signIn: (token: string, me?: Me) => void
  signOut: () => void
  /** 직접 로그아웃한 직후인지 (세션 만료로 밀려난 경우와 구분) */
  leftOnPurpose: boolean
  setMe: (me: Me) => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [token, setToken] = useState<string | null>(() => tokenStore.get())
  const [leftOnPurpose, setLeftOnPurpose] = useState(false)

  /** 세션 비우기 (만료·무효 토큰) */
  const drop = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    qc.clear()
  }, [qc])

  const signOut = useCallback(() => {
    forgetGoogleSession()
    setLeftOnPurpose(true)
    drop()
  }, [drop])

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await api.me()
      } catch (e) {
        // 만료되었거나 지워진 계정의 토큰이면 조용히 로그아웃
        if (e instanceof ApiError && (e.status === 401 || e.status === 404)) drop()
        throw e
      }
    },
    enabled: !!token,
    staleTime: 30_000,
    retry: false,
  })

  const signIn = useCallback(
    (t: string, me?: Me) => {
      tokenStore.set(t)
      setToken(t)
      setLeftOnPurpose(false)
      if (me) qc.setQueryData(['me'], me)
      else qc.invalidateQueries({ queryKey: ['me'] })
    },
    [qc],
  )

  const setMe = useCallback((me: Me) => qc.setQueryData(['me'], me), [qc])

  const value = useMemo<AuthValue>(
    () => ({
      token,
      me: token ? meQuery.data : undefined,
      loading: !!token && meQuery.isPending,
      error: token && meQuery.isError ? (meQuery.error instanceof ApiError ? meQuery.error.message : '서버에 연결하지 못했습니다.') : '',
      retry: () => void meQuery.refetch(),
      signIn,
      signOut,
      leftOnPurpose,
      setMe,
    }),
    [token, meQuery.data, meQuery.isPending, meQuery.isError, meQuery.error, meQuery.refetch, signIn, signOut, leftOnPurpose, setMe],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth는 AuthProvider 안에서만 쓸 수 있습니다')
  return ctx
}
