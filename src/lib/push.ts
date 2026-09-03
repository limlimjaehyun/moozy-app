/**
 * 서버 발신 푸시 토큰 관리.
 *
 * 기존 notifications.ts 는 기기 안에서만 도는 로컬 스케줄이라, 서버가
 * "3일 만이네요" 나 "요즘 지치셨나 봐요" 같은 알림을 먼저 보낼 수 없었다.
 * 이 모듈은 Expo 푸시 토큰을 받아 서버에 등록해 그 길을 연다.
 *
 * 로컬 알림(notifications.ts)과 공존한다:
 *   - 로컬: 사용자가 정한 시각의 단순 리마인더 (오프라인에서도 동작)
 *   - 서버: 기록 패턴에 따른 맥락 알림 (번아웃/미기록/주간 인사이트)
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import * as api from '../api/moozy';
import { getItem, removeItem, setItem } from '../api/tokenStore';
import { ensurePermission } from './notifications';

const KEY_PUSH_TOKEN = 'moozy_push_token';

/** Expo 푸시 토큰 발급. 권한이 없거나 실기기가 아니면 null. */
async function fetchExpoToken(): Promise<string | null> {
  try {
    const granted = await ensurePermission();
    if (!granted) return null;

    // EAS projectId 는 app.json 의 extra.eas.projectId 에서 온다.
    const projectId =
      (Constants.expoConfig as any)?.extra?.eas?.projectId ??
      (Constants as any)?.easConfig?.projectId;

    const res = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return res.data ?? null;
  } catch {
    // 시뮬레이터·웹 등 푸시를 못 쓰는 환경에서는 조용히 넘어간다.
    return null;
  }
}

/**
 * 로그인 직후 호출. 토큰을 발급받아 서버에 등록한다.
 * 실패해도 앱 흐름을 막지 않는다(알림은 부가 기능이지 필수가 아니다).
 */
export async function registerPush(): Promise<string | null> {
  const token = await fetchExpoToken();
  if (!token) return null;

  try {
    await api.registerPushToken(token, Platform.OS);
    await setItem(KEY_PUSH_TOKEN, token);
    return token;
  } catch {
    return null;
  }
}

/**
 * 로그아웃 시 호출. 서버에서 토큰을 끈다.
 * 안 끄면 같은 기기에 다른 계정이 로그인해도 이전 유저 알림이 갈 수 있다.
 */
export async function unregisterPush(): Promise<void> {
  const token = await getItem(KEY_PUSH_TOKEN);
  if (!token) return;
  try {
    await api.unregisterPushToken(token);
  } catch {
    // 네트워크 실패 시에도 로컬 기록은 지운다(다음 로그인에서 재등록됨).
  }
  await removeItem(KEY_PUSH_TOKEN);
}
