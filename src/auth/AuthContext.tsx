/**
 * 인증 상태 전역 관리.
 *
 * 앱 시작 시 저장된 토큰으로 /auth/me 를 호출해 로그인 상태를 복원한다.
 * 로그인/로그아웃 시 토큰과 사용자 상태를 함께 갱신한다.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { AuthError, setAuthLostHandler } from '../api/client';
import { describeFailure } from '../api/errors';
import * as api from '../api/moozy';
import { clearTokens, getAccess, resetOnboarded } from '../api/tokenStore';
import { registerPush, unregisterPush } from '../lib/push';
import { cancelReminder } from '../lib/notifications';
import { AppState } from 'react-native';
import { activateOffline, deactivateOffline, restoreLastAccount, retrySync } from '../lib/offline';
import { singleFlight } from './logoutCore';
import { flushPendingRevocations, revokeCurrentSession } from './serverLogout';

type AuthState = {
  user: api.User | null;
  loading: boolean; // 초기 토큰 복원 중
  /** 저장된 로그인으로 시작했는데 서버에 닿지 못했고 기기 기록도 없을 때의 안내(재시도 화면). */
  bootError: string | null;
  retryBoot: () => void;
  /** 로그인 화면에 한 번 보여줄 안내(세션 만료 등). */
  notice: string | null;
  clearNotice: () => void;
  signIn: (username: string, password: string) => Promise<void>;
  signUp: (username: string, password: string, nickname?: string) => Promise<void>;
  signInKakao: (kakaoToken: string) => Promise<void>;
  signInKakaoCode: (code: string, redirectUri: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

/** 기기 저장소가 손상·가득 차도 로그인은 막지 않는다(저장 오류는 화면에서 따로 안내). */
function safeActivate(u: api.User): void {
  try {
    activateOffline(u);
  } catch {
    // activate 가 실패하면 오프라인 저장 없이 서버 직접 호출로 동작한다.
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<api.User | null>(null);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // 앱 시작 시: 저장된 access 가 있으면 사용자 정보를 복원한다.
  const boot = useCallback(async () => {
    setLoading(true);
    setBootError(null);
    try {
      const access = await getAccess();
      if (access) {
        const me = await api.getMe();
        setUser(me);
        safeActivate(me);
        void retrySync(); // 지난번에 보내지 못한 기록을 이어서 보낸다
        // 저장된 세션으로 시작해도 푸시 토큰을 다시 등록한다(토큰이 바뀌었을 수 있다).
        void registerPush();
      }
    } catch (e) {
      // 토큰 만료/무효 → 비로그인 상태로 둔다.
      if (e instanceof AuthError) {
        await clearTokens();
        setNotice('로그인이 만료됐어요. 다시 로그인해주세요. 이 기기에 남은 기록은 로그인하면 이어서 보내요.');
      } else {
        // 네트워크·서버 실패: 토큰은 유효할 수 있으므로 마지막 계정의 기기 기록으로 로그인 상태를 복원한다.
        // 토큰이 실제로 만료됐다면 다음 서버 호출에서 AuthError 로 정리된다.
        const restored = restoreLastAccount();
        if (restored) setUser(restored);
        // 기기 기록도 없으면 빈 화면 대신 이유와 다시 시도를 보여준다(토큰은 지우지 않는다).
        else setBootError(describeFailure(e, '연결'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // 지난 로그아웃 때 네트워크 문제로 서버 폐기에 실패한 토큰을 다시 폐기한다.
    void flushPendingRevocations();
    void boot();
  }, [boot]);

  // 세션이 끝나면(리프레시 거절) 로그인 화면으로 돌려보낸다.
  // 기기에 보관된 이 계정의 기록·대기 작업은 지우지 않는다(다시 로그인하면 이어서 전송).
  useEffect(() => {
    setAuthLostHandler(() => {
      deactivateOffline();
      setUser(null);
      setNotice('로그인이 만료됐어요. 다시 로그인해주세요. 작성한 기록은 이 기기에 남아 있고, 같은 계정으로 로그인하면 이어서 보내요.');
    });
    return () => setAuthLostHandler(null);
  }, []);

  // 앱이 다시 앞으로 오면 대기 중인 기록을 서버로 보낸다(네트워크 복구 후 재시도).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && user) void retrySync();
    });
    return () => sub.remove();
  }, [user]);

  // 로그인 직후 푸시 토큰을 서버에 등록한다.
  //  실패해도 로그인 자체는 성공 처리한다(알림은 부가 기능).
  const afterSignIn = async (u: api.User) => {
    safeActivate(u);
    setNotice(null);
    setBootError(null);
    setUser(u);
    void retrySync(); // 이 계정으로 보내지 못했던 기록이 있으면 이어서 보낸다
    void registerPush();
    void flushPendingRevocations();
  };

  // 로그아웃 버튼을 여러 번 눌러도(또는 탈퇴 직후 호출이 겹쳐도) 한 번만 실행한다.
  const [signOutOnce] = useState(() =>
    singleFlight(async () => {
      // 부가 정리(푸시 해제·리마인더 취소)가 실패해도 로그아웃 자체는 끝까지 진행한다.
      // 토큰을 지우기 전에 해제해야 인증 헤더가 살아 있다.
      await unregisterPush().catch(() => undefined);
      await cancelReminder().catch(() => undefined);
      // 서버에서 refresh 를 폐기한다. 실패해도(네트워크·서버 오류) 기기 로그아웃은 계속하고 나중에 다시 폐기한다.
      await revokeCurrentSession();
      // 이 단계가 실패하면 세션이 남으므로 호출부(마이페이지)가 사용자에게 알린다.
      await clearTokens();
      await resetOnboarded().catch(() => undefined); // 로그아웃하면 온보딩을 다시 보여준다
      // 이 계정의 기기 기록·임시보관·전송 대기는 지우지 않고 잠근다(다른 계정에는 보이지 않음,
      // 같은 계정으로 다시 로그인하면 이어서 전송). 기기 저장소는 계정별로 분리돼 있다(offlineCore).
      deactivateOffline();
      setUser(null);
    }),
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      bootError,
      retryBoot: () => { void boot(); },
      notice,
      clearNotice: () => setNotice(null),
      signIn: async (username, password) => {
        const u = await api.login(username, password);
        await afterSignIn(u);
      },
      signUp: async (username, password, nickname) => {
        const u = await api.register(username, password, nickname);
        await afterSignIn(u);
      },
      signInKakao: async (kakaoToken) => {
        const u = await api.loginWithKakao(kakaoToken);
        await afterSignIn(u);
      },
      signInKakaoCode: async (code, redirectUri) => {
        const u = await api.loginWithKakaoCode(code, redirectUri);
        await afterSignIn(u);
      },
      signOut: signOutOnce,
      refreshUser: async () => {
        const me = await api.getMe();
        setUser(me);
      },
    }),
    [user, loading, bootError, notice, boot],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
