/**
 * MOOZY 백엔드 API 호출 함수.
 * 엔드포인트는 docs/MOOZY_API_명세.md 와 일치한다.
 */
import { apiFetch } from './client';
import { saveTokens } from './tokenStore';

// ---- 타입 ----
export type User = {
  username: string;
  nickname: string;
  is_premium: boolean;
};

export type Mood = {
  date: string;
  emotion: string;
  emotion_label: string;
  note: string;
  updated_at: string | null;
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
    streak: number;
    trend: 'up' | 'down' | 'flat' | null;
  };
};

type MoodPeriod = {
  min_mood: string | null;
  min_mood_label: string | null;
  max_mood: string | null;
  max_mood_label: string | null;
  counts: Record<string, number>;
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

// ---- 무드 ----
export function listMoods(year?: number, month?: number): Promise<Mood[]> {
  const params = new URLSearchParams();
  if (year) params.set('year', String(year));
  if (month) params.set('month', String(month));
  const qs = params.toString();
  return apiFetch<Mood[]>(`/moods/${qs ? `?${qs}` : ''}`);
}

export function getMood(date: string): Promise<Mood> {
  return apiFetch<Mood>(`/moods/${date}/`);
}

export function saveMood(
  emotion: string,
  note: string,
  date?: string,
): Promise<Mood> {
  return apiFetch<Mood>('/moods/', {
    method: 'POST',
    body: { emotion, note, ...(date ? { date } : {}) },
  });
}

export function deleteMood(date: string): Promise<void> {
  return apiFetch<void>(`/moods/${date}/`, { method: 'DELETE' });
}

// ---- 인사이트 ----
export function getInsights(): Promise<Insight> {
  return apiFetch<Insight>('/insights/');
}
