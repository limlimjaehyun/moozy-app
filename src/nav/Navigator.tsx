/**
 * 아주 가벼운 화면 전환기.
 *
 * 화면 수가 적고 단순해서 react-navigation 같은 무거운 의존성 대신
 * 상태 기반 전환을 쓴다. 필요한 화면이 늘면 그때 정식 라우터로 교체한다.
 */
import React, { createContext, useContext, useMemo, useState } from 'react';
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

type NavState = {
  route: Route;
  navigate: (route: Route) => void;
  goHome: () => void;
};

const NavContext = createContext<NavState | undefined>(undefined);

export function NavProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<Route>({ name: 'home' });

  const value = useMemo<NavState>(
    () => ({
      route,
      navigate: setRoute,
      goHome: () => setRoute({ name: 'home' }),
    }),
    [route],
  );

  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): NavState {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}
