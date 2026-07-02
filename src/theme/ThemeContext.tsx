/**
 * 테마(라이트/다크/시스템) 컨텍스트.
 *
 * 설정을 로컬에 저장하고 앱 전역에 현재 테마를 제공한다.
 * 기존 화면들은 정적 `colors`(코랄 팔레트)를 그대로 쓰므로, 여기서는
 * '모드 저장 + 시스템 연동 + 배경 팔레트'를 제공한다(점진 적용).
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import { getItem, setItem } from '../api/tokenStore';

export type ThemeMode = 'system' | 'light' | 'dark';
const KEY = 'moozy_theme_mode';

type ThemeState = {
  mode: ThemeMode; // 사용자 선택(설정값)
  isDark: boolean; // 실제 적용되는 다크 여부
  setMode: (m: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme(); // 'light' | 'dark' | null
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    getItem(KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    });
  }, []);

  const setMode = (m: ThemeMode) => {
    setModeState(m);
    setItem(KEY, m).catch(() => {});
  };

  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';

  const value = useMemo<ThemeState>(
    () => ({ mode, isDark, setMode }),
    [mode, isDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
