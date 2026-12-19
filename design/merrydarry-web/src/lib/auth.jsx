import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import * as api from "@/lib/api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => api.getSessionUser());

  /* 사용자 상태 갱신: 화면에 바로 반영하고 저장 */
  const update = useCallback((fn) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = typeof fn === "function" ? fn(prev) : { ...prev, ...fn };
      api.saveUser(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      sprite: api.spriteOf(user),
      secretary: api.secretaryName(user),
      tone: api.toneOf(user),
      signup: async (profile) => setUser(await api.createAccount(profile)),
      login: async (email) => setUser(await api.login(email)),
      logout: () => { api.logout(); setUser(null); },
      update,
    }),
    [user, update]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/* 로그인이 필요한 화면: 세션이 없으면 랜딩의 로그인 창으로 보낸다 */
export function RequireAuth({ children }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to={`/?login=1&next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return children;
}
