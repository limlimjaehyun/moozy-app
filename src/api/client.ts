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
  saveRefresh,
} from './tokenStore';

export class AuthError extends Error {
  // 오프라인 동기화가 name 으로 인증 만료를 구분한다(기본 name 은 'Error').
  name = 'AuthError';
}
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

/**
 * 리프레시 토큰으로 액세스 토큰을 갱신한다.
 * 반환: 새 액세스 토큰 / null(리프레시 토큰이 거절됨 → 다시 로그인 필요).
 * 서버 일시 오류(5xx·429)나 네트워크 실패는 예외로 던져, 로그아웃시키지 않는다.
 */
async function refreshAccessRaw(): Promise<string | null> {
  const refresh = await getRefresh();
  if (!refresh) return null;

  const res = await fetch(`${API_V1}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  });
  if (res.status === 400 || res.status === 401) return null;
  if (!res.ok) throw new Error(`토큰 갱신 일시 오류(${res.status})`);

  const data = await res.json();
  if (data.refresh) await saveRefresh(data.refresh);
  if (data.access) {
    await saveAccess(data.access);
    return data.access;
  }
  return null;
}

// 세션이 끝났을 때(리프레시 거절) 앱이 로그인 화면으로 돌아가도록 알린다.
let authLostHandler: (() => void) | null = null;
export function setAuthLostHandler(handler: (() => void) | null): void {
  authLostHandler = handler;
}
async function loseSession(message: string): Promise<never> {
  await clearTokens();
  authLostHandler?.();
  throw new AuthError(message);
}

// 동시에 여러 요청이 401 을 받아도 갱신은 한 번만 한다.
let refreshing: Promise<string | null> | null = null;
function refreshAccess(): Promise<string | null> {
  if (!refreshing) {
    refreshing = refreshAccessRaw().finally(() => { refreshing = null; });
  }
  return refreshing;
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

  // 요청을 시작한 계정의 리프레시 토큰. 그 사이 계정이 바뀌었으면
  // 401 재시도를 다른 계정의 토큰으로 하지 않는다(다른 계정에 기록이 써지는 것 방지).
  const refreshAtStart = auth ? await getRefresh() : null;
  let res = await doRequest(await buildHeaders());

  // 액세스 만료 → refresh 후 1회 재시도
  if (res.status === 401 && auth) {
    if ((await getRefresh()) !== refreshAtStart) {
      throw new AuthError('요청 중 계정이 바뀌었어요. 다시 시도해주세요.');
    }
    const newAccess = await refreshAccess();
    if (newAccess) {
      res = await doRequest({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAccess}`,
        ...(extraHeaders ?? {}),
      });
    } else {
      await loseSession('세션이 만료되었습니다. 다시 로그인해주세요.');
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
    // 로그인 같은 공개 요청의 401 은 '비밀번호 틀림'이다. 토큰을 지우지 않고 ApiError 로 둔다.
    if (res.status === 401 && auth) {
      await loseSession('인증이 필요합니다.');
    }
    throw new ApiError(res.status, data);
  }

  return data as T;
}
