/**
 * 로컬 알림(매일 기록 리마인더) 유틸.
 *
 * 서버 푸시가 아니라 기기 내 스케줄 알림이라 백엔드가 필요 없다.
 * "오늘 무드 기록하셨나요?" 를 매일 지정 시각에 띄워 리텐션을 돕는다.
 * 설정(켜짐/시각)은 tokenStore(로컬)에 저장한다.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getItem, setItem } from '../api/tokenStore';

const KEY_ENABLED = 'moozy_reminder_enabled';
const KEY_HOUR = 'moozy_reminder_hour';
const KEY_MINUTE = 'moozy_reminder_minute';
const REMINDER_ID = 'moozy-daily-reminder';

// 알림 표시 방식(포그라운드에서도 배너).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type ReminderSetting = {
  enabled: boolean;
  hour: number;
  minute: number;
};

const DEFAULT: ReminderSetting = { enabled: false, hour: 21, minute: 0 };

export async function getReminderSetting(): Promise<ReminderSetting> {
  const [en, h, m] = await Promise.all([
    getItem(KEY_ENABLED),
    getItem(KEY_HOUR),
    getItem(KEY_MINUTE),
  ]);
  return {
    enabled: en === '1',
    hour: h != null ? parseInt(h, 10) : DEFAULT.hour,
    minute: m != null ? parseInt(m, 10) : DEFAULT.minute,
  };
}

async function saveSetting(s: ReminderSetting) {
  await Promise.all([
    setItem(KEY_ENABLED, s.enabled ? '1' : '0'),
    setItem(KEY_HOUR, String(s.hour)),
    setItem(KEY_MINUTE, String(s.minute)),
  ]);
}

/** 권한 요청. 허용되면 true. */
export async function ensurePermission(): Promise<boolean> {
  const settings = await Notifications.getPermissionsAsync();
  let granted = settings.granted;
  if (!granted) {
    const req = await Notifications.requestPermissionsAsync();
    granted = req.granted;
  }
  if (granted && Platform.OS === 'android') {
    // 안드로이드는 채널 필요.
    await Notifications.setNotificationChannelAsync('reminder', {
      name: '기록 리마인더',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  return granted;
}

/** 매일 반복 리마인더를 예약(기존 것 취소 후 재등록). */
export async function scheduleDailyReminder(hour: number, minute: number): Promise<boolean> {
  const ok = await ensurePermission();
  if (!ok) return false;

  await cancelReminder();
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: 'MOOZY',
      body: '오늘의 무드를 기록해볼까요? 🌙',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
    },
  });
  await saveSetting({ enabled: true, hour, minute });
  return true;
}

/** 리마인더 취소 + 설정 끄기. */
export async function cancelReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  } catch {
    // 예약된 게 없으면 무시.
  }
  const s = await getReminderSetting();
  await saveSetting({ ...s, enabled: false });
}
