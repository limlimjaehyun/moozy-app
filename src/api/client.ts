/**
 * API 클라이언트 — fetch 래퍼.
 *
 * - 모든 요청에 Authorization: Bearer <access> 자동 첨부
 * - 401(액세스 만료) 시 refresh 토큰으로 갱신 후 1회 재시도
 * - refresh 도 실패하면 토큰을 비우고 인증 에러를 던진다(→ 로그인 화면으로)
 * - 응답이 없으면 정해진 시간 뒤 NetworkError('timeout') 로 끝낸다(무한 대기 방지)
 * - 연결 실패는 NetworkError('offline' | 'unreachable') 로 구분한다
 * - 읽기(GET)만 일시 오류(연결 실패·502·503·504)에 한 번 더 시도한다. 쓰기는 자동 재시도하지 않는다
 *   (기록 저장은 offline 대기열이 mutation_id 로 중복 없이 재전송한다).
 */
import { API_V1 } from './config';
import { NetworkError } from './errors';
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
  name = 'ApiError';
  status: number;
  data: any;
  /** 429 응답의 Retry-After 헤더(교차 출처에서는 서버가 노출해야 읽힌다). */
  retryAfter: string | null;
  constructor(status: number, data: any, retryAfter: string | null = null) {
    super(`API ${status}`);
    this.status = status;
    this.data = data;
    this.retryAfter = retryAfter;
  }
}
export { NetworkError };

/** 기본 응답 대기 시간. 무료 서버가 잠에서 깨는 데 30초 이상 걸릴 수 있어 넉넉히 둔다. */
export const DEFAULT_TIMEOUT_MS = 40_000;
const READ_RETRY_DELAY_MS = 1_500;

function isOffline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine === false;
}

/** fetch + 시간 제한. 응답이 없으면 NetworkError 로 바꿔 던진다. */
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  if (isOffline()) throw new NetworkError('offline');
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller?.abort();
  }, timeoutMs);
  try {
    return await Promise.race([
      fetch(url, { ...init, signal: controller?.signal }),
      // AbortController 가 없는 환경에서도 시간 제한이 걸리게 한다.
      new Promise<never>((_, reject) => setTimeout(() => {
        if (!controller) { timedOut = true; reject(new NetworkError('timeout')); }
      }, timeoutMs + 50)),
    ]);
  } catch (error) {
    if (error instanceof NetworkError) throw error;
    if (timedOut) throw new NetworkError('timeout');
    throw new NetworkError(isOffline() ? 'offline' : 'unreachable');
  } finally {
    clearTimeout(timer);
  }
}

type Options = {
  method?: string;
  body?: any;
  auth?: boolean; // 기본 true. 공개 엔드포인트는 false.
  responseType?: 'json' | 'text';
  headers?: Record<string, string>;
  /** 응답 대기 시간(ms). 기본 DEFAULT_TIMEOUT_MS. */
  timeoutMs?: number;
};

/**
 * 리프레시 토큰으로 액세스 토큰을 갱신한다.
 * 반환: 새 액세스 토큰 / null(리프레시 토큰이 거절됨 → 다시 로그인 필요).
 * 서버 일시 오류(5xx·429)나 네트워크 실패는 예외로 던져, 로그아웃시키지 않는다.
 */
async function refreshAccessRaw(): Promise<string | null> {
  const refresh = await getRefresh();
  if (!refresh) return null;

  const res = await fetchWithTimeout(`${API_V1}/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh }),
  }, DEFAULT_TIMEOUT_MS);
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
    timeoutMs = DEFAULT_TIMEOUT_MS,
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

  const once = (headers: Record<string, string>) =>
    fetchWithTimeout(`${API_V1}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }, timeoutMs);
  // 읽기만 일시 오류에 한 번 더 시도한다(시간 초과는 이미 오래 기다렸으니 다시 하지 않는다).
  const doRequest = async (headers: Record<string, string>): Promise<Response> => {
    try {
      const res = await once(headers);
      if (method !== 'GET' || ![502, 503, 504].includes(res.status)) return res;
    } catch (error) {
      if (method !== 'GET' || !(error instanceof NetworkError) || error.kind === 'timeout') throw error;
    }
    await new Promise((r) => setTimeout(r, READ_RETRY_DELAY_MS));
    return once(headers);
  };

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
    throw new ApiError(res.status, data, res.headers?.get?.('Retry-After') ?? null);
  }

  return data as T;
}
