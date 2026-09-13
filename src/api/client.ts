/**
 * API 클라이언트 — fetch 래퍼.
 *
 * - 모든 요청에 Authorization: Bearer <access> 자동 첨부
 * - 401(액세스 만료) 시 refresh 토큰으로 갱신 후 1회 재시도
 * - refresh 도 실패하면 토큰을 비우고 인증 에러를 던진다(→ 로그인 화면으로)
 */
import { API_V1 } from './config';
import {
  clearTokens,
  getAccess,
  getRefresh,
  saveAccess,
} from './tokenStore';

export class AuthError extends Error {}
export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, data: any) {
    super(`API ${status}`);
    this.status = status;
    this.data = data;
  }
}

type Options = {
  method?: string;
  body?: any;
  auth?: boolean; // 기본 true. 공개 엔드포인트는 false.
  responseType?: 'json' | 'text';
  headers?: Record<string, string>;
};

async function refreshAccess(): Promise<string | null> {
  const refresh = await getRefresh();
  if (!refresh) return null;

  const res = await fetch(`${API_V1}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  });
  if (!res.ok) return null;

  const data = await res.json();
  if (data.access) {
    await saveAccess(data.access);
    return data.access;
  }
  return null;
}

export async function apiFetch<T = any>(
  path: string,
  opts: Options = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    auth = true,
    responseType = 'json',
    headers: extraHeaders,
  } = opts;

  const buildHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (auth) {
      const access = await getAccess();
      if (access) headers.Authorization = `Bearer ${access}`;
    }
    return { ...headers, ...(extraHeaders ?? {}) };
  };

  const doRequest = async (headers: Record<string, string>) =>
    fetch(`${API_V1}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let res = await doRequest(await buildHeaders());

  // 액세스 만료 → refresh 후 1회 재시도
  if (res.status === 401 && auth) {
    const newAccess = await refreshAccess();
    if (newAccess) {
      res = await doRequest({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAccess}`,
        ...(extraHeaders ?? {}),
      });
    } else {
      await clearTokens();
      throw new AuthError('세션이 만료되었습니다. 다시 로그인해주세요.');
    }
  }

  if (res.status === 204) return undefined as T;

  let data: any = null;
  const text = await res.text();
  if (text) {
    if (responseType === 'text') {
      data = text;
    } else {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
  }

  if (!res.ok) {
    if (res.status === 401) {
      await clearTokens();
      throw new AuthError('인증이 필요합니다.');
    }
    throw new ApiError(res.status, data);
  }

  return data as T;
}
