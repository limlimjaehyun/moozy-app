/**
 * MOOZY 백엔드 API 호출 함수.
 * 엔드포인트는 docs/MOOZY_API_명세.md 와 일치한다.
 */
import { isTransientFailure } from './errors';
import { ApiError, AuthError, apiFetch } from './client';
import { saveTokens } from './tokenStore';
import type { ReflectionInput } from '../types/reflection';
import { deleteMoodOffline, getLocalMood, offlineReads, saveMoodOffline } from '../lib/offline';
import { localYmd } from '../lib/entryRules';
import { emotionName } from '../theme';

/** 서버 응답이 아닌 실패(네트워크 끊김 등). 인증 실패·4xx/5xx 응답은 여기 해당하지 않는다. */
/** 응답이 없거나 서버가 일시적으로 못 받는 실패 → 기기 기록으로 대신 보여준다(5xx·429 포함). */
function isNetworkFailure(error: unknown): boolean {
  if (error instanceof AuthError) return false;
  if (error instanceof ApiError) return isTransientFailure(error);
  return true;
}

// ---- 타입 ----
export type User = {
  username: string;
  nickname: string;
  is_premium: boolean;
  persona?: string; // 'student'|'soldier'|'worker'|'homemaker'|'exam'|'etc'|''
};

export type Mood = {
  date: string;
  emotion: string;
  emotion_label: string;
  note: string;
  updated_at: string | null;
  situation?: string;
  coping_action?: string;
  outcome?: '' | 'better' | 'same' | 'worse' | 'unsure';
  sync_status?: 'synced' | 'pending' | 'conflict' | 'validation_error';
  sync_error?: string;
  conflict_current?: Mood | null;
};

export type Insight = {
  week: MoodPeriod;
  month: MoodPeriod;
  summary_message: string | null;
  is_premium: boolean;
  stats: {
    month_positive_ratio: number | null;
    month_positive_count: number | null;
    month_negative_count: number | null;
    month_neutral_count?: number | null;
    month_record_count?: number;
    streak: number;
    trend: 'up' | 'down' | 'flat' | null;
    weekday_pattern?: WeekdayStat[];
    burnout?: BurnoutHint;
    record_count: number;
    analysis_days: number | null;
    rhythm: 'daily' | 'weekly';
  };
};

export type BurnoutHint = {
  level: 'watch' | 'high' | null;
  ratio: number;
  message: string | null;
};

export type WeekdayStat = {
  weekday: number; // 0(월)~6(일)
  count: number;
  positive: number;
  ratio: number | null; // 긍정 비율(%), 기록 없으면 null
};

type MoodPeriod = {
  min_mood: string | null;
  min_mood_label: string | null;
  max_mood: string | null;
  max_mood_label: string | null;
  counts: Record<string, number>;
  count: number;
  min_required: number;
  remaining: number;
  has_enough_data: boolean;
  period_start: string;
  period_end: string;
};

export type SubscriptionProduct = {
  name: string;
  price: number;
  currency: string;
  interval: 'month' | string;
  features: string[];
  free_features: string[];
  payments_enabled: boolean;
};

export type SubscriptionPayload = {
  status: string;
  is_premium: boolean;
  current_period_end: string | null;
  product: SubscriptionProduct;
  launch_interest: boolean;
};

// ---- 인증 ----
export async function login(
  username: string,
  password: string,
): Promise<User> {
  const data = await apiFetch<{
    access: string;
    refresh: string;
    user: User;
  }>('/auth/login/', {
    method: 'POST',
    body: { username, password },
    auth: false,
  });
  await saveTokens(data.access, data.refresh);
  return data.user;
}

export async function loginWithKakao(kakaoAccessToken: string): Promise<User> {
  const data = await apiFetch<{
    access: string;
    refresh: string;
    user: User;
  }>('/auth/kakao/', {
    method: 'POST',
    body: { access_token: kakaoAccessToken },
    auth: false,
  });
  await saveTokens(data.access, data.refresh);
  return data.user;
}

/** 카카오 인가코드 방식: 서버가 code→token 교환 후 MOOZY JWT 발급. */
export async function loginWithKakaoCode(
  code: string,
  redirectUri: string,
): Promise<User> {
  const data = await apiFetch<{
    access: string;
    refresh: string;
    user: User;
  }>('/auth/kakao/', {
    method: 'POST',
    body: { code, redirect_uri: redirectUri },
    auth: false,
  });
  await saveTokens(data.access, data.refresh);
  return data.user;
}

export async function register(
  username: string,
  password: string,
  nickname?: string,
): Promise<User> {
  const data = await apiFetch<{
    access: string;
    refresh: string;
    user: User;
  }>('/auth/register/', {
    method: 'POST',
    body: { username, password, ...(nickname ? { nickname } : {}) },
    auth: false,
  });
  await saveTokens(data.access, data.refresh);
  return data.user;
}

export function getMe(): Promise<User> {
  return apiFetch<User>('/auth/me/');
}

export function updateNickname(nickname: string): Promise<User> {
  return apiFetch<User>('/auth/me/', { method: 'PATCH', body: { nickname } });
}

/** 페르소나 변경(위로 메시지 톤 맞춤). '' 는 범용. */
export function updatePersona(persona: string): Promise<User> {
  return apiFetch<User>('/auth/me/', { method: 'PATCH', body: { persona } });
}

// 페르소나 목록(라벨) — 앱/설정 UI 에서 공용.
export const PERSONAS: { key: string; label: string }[] = [
  { key: 'teen', label: '중·고등학생' },
  { key: 'student', label: '대학생' },
  { key: 'soldier', label: '군인' },
  { key: 'worker', label: '직장인' },
  { key: 'homemaker', label: '주부' },
  { key: 'exam', label: '수험생' },
  { key: 'etc', label: '그 외' },
];

// ---- 계정 관리 ----
/** 로그인 상태에서 비밀번호 변경. */
export function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ detail: string }> {
  return apiFetch('/auth/password/change/', {
    method: 'POST',
    body: { current_password: currentPassword, new_password: newPassword },
  });
}

/** 비밀번호 재설정 요청(이메일/아이디). 존재 여부와 무관하게 항상 성공 응답. */
export function requestPasswordReset(username: string): Promise<{ detail: string }> {
  return apiFetch('/auth/password/reset/', {
    method: 'POST',
    body: { username },
    auth: false,
  });
}

/** 재설정 토큰(uid+token)으로 새 비밀번호 확정. */
export function confirmPasswordReset(
  uid: string,
  token: string,
  newPassword: string,
): Promise<{ detail: string }> {
  return apiFetch('/auth/password/reset/confirm/', {
    method: 'POST',
    body: { uid, token, new_password: newPassword },
    auth: false,
  });
}

/** 회원 탈퇴(계정+모든 기록 삭제). 비번 계정은 password 필요. */
export function deleteAccount(password?: string): Promise<void> {
  return apiFetch<void>('/auth/delete/', {
    method: 'DELETE',
    body: password ? { password } : {},
  });
}

// ---- 데이터 내보내기 ----
/** 내 무드 기록 전체를 JSON 으로 받는다(백업용). */
export function exportMoodsJson(): Promise<{
  app: string;
  user: string;
  exported_count: number;
  moods: Mood[];
}> {
  return apiFetch('/export/?type=json');
}

export function exportMoodsCsv(): Promise<string> {
  return apiFetch<string>('/export/?type=csv', { responseType: 'text' });
}

export type ImportResult = {
  dry_run: boolean;
  valid: number;
  created: number;
  replaced: number;
  skipped: number;
  errors: { index: number; detail: string }[];
  conflict: 'skip' | 'replace';
};

export type ImportMoodItem = {
  date: string;
  emotion: string;
  note?: string;
  situation?: string;
  coping_action?: string;
  outcome?: string;
};

export function importMoods(
  moods: ImportMoodItem[],
  options: { conflict?: 'skip' | 'replace'; dryRun?: boolean } = {},
): Promise<ImportResult> {
  return apiFetch<ImportResult>('/import/', {
    method: 'POST',
    body: {
      moods,
      conflict: options.conflict ?? 'skip',
      dry_run: options.dryRun ?? true,
    },
  });
}

// ---- 무드 ----
export async function listMoods(
  year?: number,
  month?: number,
  opts?: { q?: string; emotion?: string },
): Promise<Mood[]> {
  const params = new URLSearchParams();
  if (year) params.set('year', String(year));
  if (month) params.set('month', String(month));
  if (opts?.q) params.set('q', opts.q);
  if (opts?.emotion) params.set('emotion', opts.emotion);
  const qs = params.toString();
  const fetchServer = () => apiFetch<Mood[]>(`/moods/${qs ? `?${qs}` : ''}`);
  // 세션(계정·세대) 검사·기기 병합·오프라인 대체는 offlineReads 가 맡는다.
  return offlineReads.listMoods({ year, month, q: opts?.q, emotion: opts?.emotion }, fetchServer, isNetworkFailure);
}

/** 메모 검색 전용(전체 기간에서 q/emotion 로 찾기). */
export function searchMoods(opts: { q?: string; emotion?: string }): Promise<Mood[]> {
  return listMoods(undefined, undefined, opts);
}

export function getMood(date: string): Promise<Mood> {
  return offlineReads.getMood(date, () => apiFetch<Mood>(`/moods/${date}/`), isNetworkFailure);
}

export function saveMood(
  emotion: string,
  note: string,
  date?: string,
  reflection?: ReflectionInput,
  options?: { baseUpdatedAt?: string | null; mutationId?: string },
): Promise<Mood> {
  const local = date ? getLocalMood(date) : null;
  // 기기 시간대 기준 오늘(toISOString 은 UTC 라 한국 00~09시에 어제 날짜가 된다).
  const draft: Mood = {
    date: date ?? localYmd(),
    emotion,
    // 서버 응답 전 기기 기록도 화면에 한글 이름이 보이게 한다(예전엔 'sad' 같은 코드가 보였다).
    emotion_label: emotionName(emotion),
    note,
    updated_at: local?.updated_at ?? null,
    situation: reflection?.situation ?? '',
    coping_action: reflection?.coping_action ?? '',
    outcome: reflection?.outcome ?? '',
  };
  try {
    return Promise.resolve(saveMoodOffline(draft, options?.baseUpdatedAt)) as Promise<Mood>;
  } catch {
    return apiFetch<Mood>('/moods/', {
      method: 'POST',
      body: { emotion, note, ...(date ? { date } : {}),
        // 화면 상태 객체가 통째로 넘어와도 서버에는 맥락 3필드만 보낸다.
        situation: reflection?.situation ?? '',
        coping_action: reflection?.coping_action ?? '',
        outcome: reflection?.outcome ?? '',
        ...(options?.baseUpdatedAt !== undefined ? { base_updated_at: options.baseUpdatedAt } : {}),
        ...(options?.mutationId ? { mutation_id: options.mutationId } : {}) },
    });
  }
}

export function deleteMood(date: string): Promise<void> {
  try {
    const queued = deleteMoodOffline(date);
    if (queued) return Promise.resolve(undefined);
  } catch {
    // Fall back to the API when there is no active durable account.
  }
  return apiFetch<void>(`/moods/${date}/`, { method: 'DELETE' });
}

// ---- 인사이트 ----
export function getInsights(): Promise<Insight> {
  return offlineReads.getInsights<Insight>(() => apiFetch<Insight>('/insights/'), isNetworkFailure);
}

export function getSubscription(): Promise<SubscriptionPayload> {
  return apiFetch<SubscriptionPayload>('/subscription/');
}

export function requestLaunchInterest(enabled = true): Promise<SubscriptionPayload> {
  return apiFetch<SubscriptionPayload>('/subscription/interest/', {
    method: 'POST',
    body: { enabled },
  });
}

export function cancelSubscription(): Promise<SubscriptionPayload> {
  return apiFetch<SubscriptionPayload>('/subscription/cancel/', { method: 'POST' });
}

// ---- 푸시 알림 ----
/** 서버가 보내는 알림 설정. 기기 로컬이 아니라 계정에 붙는다. */
export type NotificationSettings = {
  reminder_enabled: boolean;
  reminder_hour: number;
  reminder_minute: number;
  notify_burnout: boolean;
  notify_comeback: boolean;
  notify_weekly: boolean;
  rhythm: 'daily' | 'weekly';
};

/** Expo 푸시 토큰을 서버에 등록(로그인 직후 호출). */
export function registerPushToken(
  token: string,
  platform: string,
): Promise<{ registered: boolean }> {
  return apiFetch('/push/register/', {
    method: 'POST',
    body: { token, platform },
  });
}

/** 로그아웃 시 토큰 비활성화 — 다른 사람 기기로 알림이 가지 않게. */
export function unregisterPushToken(
  token: string,
): Promise<{ unregistered: boolean }> {
  return apiFetch('/push/unregister/', {
    method: 'POST',
    body: { token },
  });
}

export function getNotificationSettings(): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>('/notifications/settings/');
}

export function updateNotificationSettings(
  patch: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>('/notifications/settings/', {
    method: 'PATCH',
    body: patch,
  });
}
