/**
 * 인증 상태 전역 관리.
 *
 * 앱 시작 시 저장된 토큰으로 /auth/me 를 호출해 로그인 상태를 복원한다.
 * 로그인/로그아웃 시 토큰과 사용자 상태를 함께 갱신한다.
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { AuthError } from '../api/client';
import * as api from '../api/moozy';
import { clearTokens, getAccess, resetOnboarded } from '../api/tokenStore';

type AuthState = {
  user: api.User | null;
  loading: boolean; // 초기 토큰 복원 중
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string, nickname?: string) => Promise<void>;
  signInKakao: (kakaoToken: string) => Promise<void>;
  signInKakaoCode: (code: string, redirectUri: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<api.User | null>(null);
  const [loading, setLoading] = useState(true);

  // 앱 시작 시: 저장된 access 가 있으면 사용자 정보를 복원한다.
  useEffect(() => {
    (async () => {
      try {
        const access = await getAccess();
        if (access) {
          const me = await api.getMe();
          setUser(me);
        }
      } catch (e) {
        // 토큰 만료/무효 → 비로그인 상태로 둔다.
        if (e instanceof AuthError) await clearTokens();
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      signIn: async (username, password) => {
        const u = await api.login(username, password);
        setUser(u);
      },
      signUp: async (username, password, nickname) => {
        const u = await api.register(username, password, nickname);
        setUser(u);
      },
      signInKakao: async (kakaoToken) => {
        const u = await api.loginWithKakao(kakaoToken);
        setUser(u);
      },
      signInKakaoCode: async (code, redirectUri) => {
        const u = await api.loginWithKakaoCode(code, redirectUri);
        setUser(u);
      },
      signOut: async () => {
        await clearTokens();
        await resetOnboarded(); // 로그아웃하면 온보딩을 다시 보여준다
        setUser(null);
      },
      refreshUser: async () => {
        const me = await api.getMe();
        setUser(me);
      },
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
