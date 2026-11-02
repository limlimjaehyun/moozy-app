/**
 * 아주 가벼운 화면 전환기.
 *
 * 화면 수가 적고 단순해서 react-navigation 같은 무거운 의존성 대신
 * 상태 기반 전환을 쓴다. 필요한 화면이 늘면 그때 정식 라우터로 교체한다.
 *
 * 지나온 화면을 스택으로 기억해 back() 이 출발 화면(검색·캘린더·홈 등)으로 돌아간다.
 * 웹에서는 브라우저 기록과 맞춰, 브라우저 뒤로 가기도 앱 안 뒤로 가기와 같게 동작한다.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { ReflectionInput } from '../types/reflection';

export type EntryRouteFields = {
  date?: string;
  initialNote?: string;
  initialReflection?: ReflectionInput;
  baseUpdatedAt?: string | null;
  edit?: boolean;
};

export type Route =
  | { name: 'home' }
  | { name: 'calendar' }
  | { name: 'insight' }
  | { name: 'mypage' }
  | ({ name: 'selectEmotion'; initialEmotion?: string } & EntryRouteFields)
  | ({ name: 'writeNote'; emotion: string } & EntryRouteFields)
  | { name: 'account' } // 계정 관리(비번 변경/탈퇴)
  | { name: 'search' } // 무드 검색
  | { name: 'subscribe' } // 프리미엄 구독
  | { name: 'settings' } // 설정(알림/테마/내보내기)
  | { name: 'import' }; // 백업 복원

type NavigateOptions = {
  /** 지금 화면을 새 화면으로 바꾼다(뒤로 가기 대상에 남기지 않음). */
  replace?: boolean;
  /** 새 화면을 넣기 전에 위에서부터 몇 개를 걷어낼지. replace 는 pop: 1 과 같다. */
  pop?: number;
};

type NavState = {
  route: Route;
  /** 바로 아래(돌아갈) 화면. 없으면 null. */
  previous: Route | null;
  navigate: (route: Route, opts?: NavigateOptions) => void;
  /** 출발 화면으로 돌아간다. 더 돌아갈 곳이 없으면 홈. */
  back: () => void;
  goHome: () => void;
};

const NavContext = createContext<NavState | undefined>(undefined);
const HOME: Route = { name: 'home' };
// 탭을 오가며 스택이 끝없이 쌓이지 않게 한다.
const MAX_DEPTH = 30;
const isWeb = Platform.OS === 'web' && typeof window !== 'undefined' && !!window.history;

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<Route[]>([HOME]);
  const depth = useRef(1);
  depth.current = stack.length;

  const popOne = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  // 웹: 브라우저 뒤로 가기 → 스택 한 칸 뒤로.
  useEffect(() => {
    if (!isWeb) return;
    window.history.replaceState({ moozy: true }, '');
    const onPop = () => popOne();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [popOne]);

  const navigate = useCallback((route: Route, opts: NavigateOptions = {}) => {
    const pop = opts.pop ?? (opts.replace ? 1 : 0);
    setStack((s) => [...s.slice(0, Math.max(0, s.length - pop)), route].slice(-MAX_DEPTH));
    if (isWeb) {
      if (pop > 0) window.history.replaceState({ moozy: true }, '');
      else window.history.pushState({ moozy: true }, '');
    }
  }, []);

  const back = useCallback(() => {
    if (depth.current <= 1) return;
    // 웹은 브라우저 기록을 한 칸 되돌리고 popstate 에서 스택을 줄인다(두 번 줄지 않게).
    if (isWeb) window.history.back();
    else popOne();
  }, [popOne]);

  const goHome = useCallback(() => setStack([HOME]), []);

  const value = useMemo<NavState>(
    () => ({
      route: stack[stack.length - 1],
      previous: stack.length > 1 ? stack[stack.length - 2] : null,
      navigate,
      back,
      goHome,
    }),
    [stack, navigate, back, goHome],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavState {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}
