/**
 * 서버 쪽 refresh 토큰 폐기(로그아웃). React Native 모듈에 의존하지 않아 node 테스트로 검증한다.
 *
 * 규칙
 * - 기기 토큰 삭제(로컬 로그아웃)는 이 결과와 무관하게 항상 진행한다. 이 모듈은 실패해도 던지지 않는다.
 * - access 가 만료(401)면 refresh 로 새 쌍을 받아 **새 refresh** 를 폐기한다.
 *   (회전 때문에 옛 refresh 는 이미 블랙리스트에 있고, 새로 받은 refresh 가 살아 있게 된다.)
 * - refresh 자체가 거절(400/401)되면 이미 무효이므로 폐기된 것으로 본다.
 * - 네트워크 오류·타임아웃·5xx·429 는 'failed' → 호출부가 보류 목록에 넣고 다음 실행 때 다시 시도한다.
 */

export type RevokeResult = 'revoked' | 'already_invalid' | 'skipped' | 'failed';

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal },
) => Promise<{ status: number; ok: boolean; json(): Promise<any> }>;

export type RevokerDeps = {
  apiV1: string;
  fetch: FetchLike;
  timeoutMs?: number;
};

// SecureStore 값은 2KB 안팎을 넘기면 경고·실패할 수 있다. refresh JWT 한 개가 수백 바이트라 3개로 제한한다.
const PENDING_LIMIT = 3;

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export function createRevoker({ apiV1, fetch, timeoutMs = 8000 }: RevokerDeps) {
  const post = (path: string, body: object, access?: string | null) =>
    withTimeout(timeoutMs, (signal) =>
      fetch(`${apiV1}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(access ? { Authorization: `Bearer ${access}` } : {}),
        },
        body: JSON.stringify(body),
        signal,
      }),
    );

  /** refresh 로 새 쌍을 받는다. null = refresh 거절(이미 무효). 일시 오류는 던진다. */
  const rotate = async (refresh: string): Promise<{ access: string; refresh: string } | null> => {
    const res = await post('/auth/refresh/', { refresh });
    if (res.status === 400 || res.status === 401) return null;
    if (!res.ok) throw new Error(`refresh ${res.status}`);
    const data = await res.json();
    if (!data?.access) throw new Error('refresh: access 없음');
    // 회전이 꺼진 서버는 refresh 를 돌려주지 않는다 → 원래 refresh 가 여전히 유효하다.
    return { access: data.access, refresh: data.refresh ?? refresh };
  };

  const logout = async (access: string, refresh: string) => {
    const res = await post('/auth/logout/', { refresh }, access);
    return res;
  };

  /**
   * refresh 를 서버에서 폐기한다. access 가 없으면(보류 목록 재시도) refresh 로 먼저 access 를 받는다.
   * 실패 시 retryWith 는 다음에 다시 폐기해야 할 refresh(회전으로 새로 받은 것일 수 있다).
   */
  async function revoke(
    refresh: string | null,
    access: string | null,
  ): Promise<{ result: RevokeResult; retryWith?: string }> {
    if (!refresh) return { result: 'skipped' };
    let live = refresh;
    try {
      if (access) {
        const res = await logout(access, live);
        if (res.ok) return { result: 'revoked' };
        if (res.status !== 401) return { result: 'failed', retryWith: live };
      }
      const pair = await rotate(live);
      if (!pair) return { result: 'already_invalid' };
      live = pair.refresh;
      const res = await logout(pair.access, live);
      if (res.ok) return { result: 'revoked' };
      return res.status === 401 ? { result: 'already_invalid' } : { result: 'failed', retryWith: live };
    } catch {
      return { result: 'failed', retryWith: live };
    }
  }

  return { revoke };
}

// ---- 보류 목록(서버 폐기에 실패한 refresh). 저장은 호출부(SecureStore)가 한다. ----
//
// 안전 규칙
// - 항목은 토큰 주인(JWT user_id)으로 표시한다. 재시도는 그 refresh 자신으로만 access 를 받아 폐기하고,
//   지금 로그인한 계정의 access 를 쓰지 않는다(revoke(refresh, null)).
// - 재시도로 받은 새 토큰 쌍은 기기 세션에 저장하지 않는다(이 모듈은 tokenStore 를 모른다).
// - 지금 기기 세션의 refresh 와 같은 항목은 절대 폐기하지 않는다(로그인 상태를 스스로 끊지 않게).
// - refresh 만료 시각이 지났거나 재시도 MAX_ATTEMPTS 회를 넘긴 항목은 버린다.

export type PendingEntry = {
  r: string; // refresh
  a: string; // 토큰 주인(user_id), 알 수 없으면 ''
  t: number; // 처음 보류한 시각(ms)
  n: number; // 재시도 횟수
};

export const MAX_ATTEMPTS = 10;
const FALLBACK_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 서버 REFRESH_TOKEN_LIFETIME 과 같은 30일

/** JWT payload 를 서명 검증 없이 읽는다(만료 시각·주인 표시용일 뿐 신뢰 판단에 쓰지 않는다). */
export function peekJwt(token: string): { exp?: number; user_id?: unknown } | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const value = JSON.parse(atob(b64));
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export function tokenOwner(refresh: string): string {
  const id = peekJwt(refresh)?.user_id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : '';
}

function expiresAt(entry: PendingEntry): number {
  const exp = peekJwt(entry.r)?.exp;
  return typeof exp === 'number' ? exp * 1000 : entry.t + FALLBACK_TTL_MS;
}

export function newPending(refresh: string, now: number): PendingEntry {
  return { r: refresh, a: tokenOwner(refresh), t: now, n: 0 };
}

export function addPending(list: PendingEntry[], entry: PendingEntry): PendingEntry[] {
  const next = list.filter((x) => x.r !== entry.r);
  next.push(entry);
  return next.slice(-PENDING_LIMIT);
}

/** 만료됐거나 재시도 한도를 넘긴 항목을 뺀다. */
export function prunePending(list: PendingEntry[], now: number): PendingEntry[] {
  return list.filter((x) => x.n < MAX_ATTEMPTS && expiresAt(x) > now);
}

/** 저장된 값을 읽는다. 손상됐거나 형식이 틀린 항목은 버린다. 이전 형식(문자열 배열)도 받는다. */
export function parsePending(raw: string | null, now: number): PendingEntry[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const list: PendingEntry[] = [];
    for (const x of value) {
      if (typeof x === 'string' && x.length > 0) list.push(newPending(x, now));
      else if (x && typeof x.r === 'string' && x.r.length > 0) {
        list.push({
          r: x.r,
          a: typeof x.a === 'string' ? x.a : tokenOwner(x.r),
          t: Number.isFinite(x.t) ? x.t : now,
          n: Number.isInteger(x.n) && x.n >= 0 ? x.n : 0,
        });
      }
    }
    return list.slice(-PENDING_LIMIT);
  } catch {
    return [];
  }
}

/**
 * 보류 목록을 다시 시도한다. 폐기됐거나 이미 무효인 것은 빼고, 실패한 것은 횟수를 올려 남긴다.
 * currentRefresh(지금 기기 세션)와 같은 항목은 건드리지 않고 목록에서 뺀다.
 */
export async function flushPending(
  list: PendingEntry[],
  revoke: (refresh: string, access: null) => Promise<{ result: RevokeResult; retryWith?: string }>,
  opts: { now: number; currentRefresh?: string | null },
): Promise<PendingEntry[]> {
  let remaining: PendingEntry[] = [];
  for (const entry of prunePending(list, opts.now)) {
    if (opts.currentRefresh && entry.r === opts.currentRefresh) continue;
    const { result, retryWith } = await revoke(entry.r, null);
    if (result !== 'failed') continue;
    // 회전으로 새 refresh 를 받았다면 그것을 같은 주인 항목으로 이어간다.
    remaining = addPending(remaining, { ...entry, r: retryWith ?? entry.r, n: entry.n + 1 });
  }
  return prunePending(remaining, opts.now);
}

/**
 * 동시에 여러 번 눌러도 로그아웃 작업은 한 번만 돈다. 진행 중이면 같은 Promise 를 돌려준다.
 */
export function singleFlight(run: () => Promise<void>): () => Promise<void> {
  let inflight: Promise<void> | null = null;
  return () => {
    if (!inflight) {
      inflight = run().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}
