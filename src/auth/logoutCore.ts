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

/** 보류 목록(서버 폐기 실패한 refresh)을 다루는 순수 함수. 저장은 호출부(SecureStore)가 한다. */
export function addPending(list: string[], refresh: string): string[] {
  const next = list.filter((x) => x !== refresh);
  next.push(refresh);
  return next.slice(-PENDING_LIMIT);
}

export function parsePending(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((x) => typeof x === 'string' && x.length > 0) : [];
  } catch {
    return [];
  }
}

/** 보류 목록을 다시 시도한다. 폐기됐거나 이미 무효인 것은 빼고, 아직 실패한 것만 남긴다. */
export async function flushPending(
  list: string[],
  revoke: (refresh: string, access: null) => Promise<{ result: RevokeResult; retryWith?: string }>,
): Promise<string[]> {
  let remaining: string[] = [];
  for (const refresh of list) {
    const { result, retryWith } = await revoke(refresh, null);
    if (result === 'failed') remaining = addPending(remaining, retryWith ?? refresh);
  }
  return remaining;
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
