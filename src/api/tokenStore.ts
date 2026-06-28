/**
 * JWT 토큰 안전 저장소.
 *
 * SecureStore(iOS Keychain / Android Keystore)에 access/refresh 토큰을 보관한다.
 * 평문 AsyncStorage 가 아니라 OS 보안 저장소를 써서 토큰 유출 위험을 줄인다.
 */
import * as SecureStore from 'expo-secure-store';

const ACCESS_KEY = 'moozy_access';
const REFRESH_KEY = 'moozy_refresh';

export async function saveTokens(access: string, refresh: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_KEY, access);
  await SecureStore.setItemAsync(REFRESH_KEY, refresh);
}

export async function getAccess(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function getRefresh(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function saveAccess(access: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_KEY, access);
}

export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

// 온보딩(앱 첫 진입 안내)을 본 적 있는지 — 한 번만 보여주기 위함.
const ONBOARDED_KEY = 'moozy_onboarded';

export async function isOnboarded(): Promise<boolean> {
  return (await SecureStore.getItemAsync(ONBOARDED_KEY)) === '1';
}

export async function setOnboarded(): Promise<void> {
  await SecureStore.setItemAsync(ONBOARDED_KEY, '1');
}
