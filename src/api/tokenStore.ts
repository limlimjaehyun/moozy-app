/**
 * JWT 토큰 저장소.
 *
 * 네이티브(iOS/Android): SecureStore(Keychain/Keystore)로 안전 저장.
 * 웹: SecureStore 가 동작하지 않으므로 localStorage 로 폴백한다.
 *   (웹은 개발/미리보기 용도이고, 실제 배포 타깃은 네이티브 앱)
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const ACCESS_KEY = 'moozy_access';
const REFRESH_KEY = 'moozy_refresh';
const ONBOARDED_KEY = 'moozy_onboarded';

const isWeb = Platform.OS === 'web';

async function setItemImpl(key: string, value: string): Promise<void> {
  if (isWeb) {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItemImpl(key: string): Promise<string | null> {
  if (isWeb) {
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (isWeb) {
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveTokens(access: string, refresh: string): Promise<void> {
  await setItemImpl(ACCESS_KEY, access);
  await setItemImpl(REFRESH_KEY, refresh);
}

export async function getAccess(): Promise<string | null> {
  return getItemImpl(ACCESS_KEY);
}

export async function getRefresh(): Promise<string | null> {
  return getItemImpl(REFRESH_KEY);
}

export async function saveAccess(access: string): Promise<void> {
  await setItemImpl(ACCESS_KEY, access);
}

/** 서버가 리프레시 토큰을 새로 발급(회전)한 경우 저장한다. */
export async function saveRefresh(refresh: string): Promise<void> {
  await setItemImpl(REFRESH_KEY, refresh);
}

export async function clearTokens(): Promise<void> {
  await deleteItem(ACCESS_KEY);
  await deleteItem(REFRESH_KEY);
}

// 온보딩(앱 첫 진입 안내)을 본 적 있는지 — 한 번만 보여주기 위함.
export async function isOnboarded(): Promise<boolean> {
  return (await getItemImpl(ONBOARDED_KEY)) === '1';
}

export async function setOnboarded(): Promise<void> {
  await setItemImpl(ONBOARDED_KEY, '1');
}

export async function resetOnboarded(): Promise<void> {
  await deleteItem(ONBOARDED_KEY);
}

// ---- 범용 로컬 설정 저장 (알림 설정, 테마 등) ----
// SecureStore 키는 영숫자·'.'·'-'·'_' 만 허용하므로 호출부에서 그 규칙을 지킨다.
export async function getItem(key: string): Promise<string | null> {
  return getItemImpl(key);
}

export async function setItem(key: string, value: string): Promise<void> {
  await setItemImpl(key, value);
}

export async function removeItem(key: string): Promise<void> {
  await deleteItem(key);
}
