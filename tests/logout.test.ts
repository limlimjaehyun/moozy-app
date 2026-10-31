/**
 * 로그아웃 서버 토큰 폐기(패치 A) 회귀 검증. 서버는 가짜 fetch 로 모의한다(합성 토큰, 네트워크 없음).
 * 실기기 검증을 대신하지 않는다. 실행: npm test
 */
import { addPending, createRevoker, flushPending, parsePending, singleFlight, type FetchLike } from '../src/auth/logoutCore';

declare const require: (name: string) => any;
declare const process: { exitCode?: number };
const assert = require('assert');

type Call = { url: string; auth?: string; body: any };
type Reply = { status: number; body?: any } | 'network' | 'hang';

/** 경로별 응답 대본. 각 경로의 응답을 순서대로 소비한다. */
function fakeServer(script: Record<string, Reply[]>) {
  const calls: Call[] = [];
  const fetch: FetchLike = (url, init) => {
    const path = url.replace('https://api.test/api/v1', '');
    calls.push({ url: path, auth: init.headers.Authorization, body: init.body ? JSON.parse(init.body) : undefined });
    const reply = script[path]?.shift();
    if (!reply) return Promise.reject(new Error(`unexpected ${path}`));
    if (reply === 'network') return Promise.reject(new TypeError('Network request failed'));
    if (reply === 'hang') {
      return new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      });
    }
    return Promise.resolve({ status: reply.status, ok: reply.status >= 200 && reply.status < 300, json: async () => reply.body ?? {} });
  };
  return { fetch, calls };
}
const make = (script: Record<string, Reply[]>, timeoutMs = 50) => {
  const server = fakeServer(script);
  return { ...server, revoker: createRevoker({ apiV1: 'https://api.test/api/v1', fetch: server.fetch, timeoutMs }) };
};

const tests: Array<[string, () => Promise<void>]> = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

test('정상: access 와 refresh 로 로그아웃 → 폐기', async () => {
  const { revoker, calls } = make({ '/auth/logout/': [{ status: 204 }] });
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'revoked' });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].auth, 'Bearer A1');
  assert.deepStrictEqual(calls[0].body, { refresh: 'R1' });
});

test('access 만료(401): refresh 로 새 쌍을 받아 새 refresh 를 폐기한다', async () => {
  const { revoker, calls } = make({
    '/auth/logout/': [{ status: 401 }, { status: 204 }],
    '/auth/refresh/': [{ status: 200, body: { access: 'A2', refresh: 'R2' } }],
  });
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'revoked' });
  assert.deepStrictEqual(calls.map((c) => c.url), ['/auth/logout/', '/auth/refresh/', '/auth/logout/']);
  assert.strictEqual(calls[2].auth, 'Bearer A2');
  assert.deepStrictEqual(calls[2].body, { refresh: 'R2' }, '회전된 새 refresh 를 폐기해야 한다');
});

test('회전을 끈 서버(refresh 미반환): 원래 refresh 를 폐기한다', async () => {
  const { revoker, calls } = make({
    '/auth/logout/': [{ status: 401 }, { status: 204 }],
    '/auth/refresh/': [{ status: 200, body: { access: 'A2' } }],
  });
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'revoked' });
  assert.deepStrictEqual(calls[2].body, { refresh: 'R1' });
});

test('refresh 도 거절(401/400): 이미 무효 → 재시도하지 않음', async () => {
  for (const status of [401, 400]) {
    const { revoker } = make({ '/auth/logout/': [{ status: 401 }], '/auth/refresh/': [{ status }] });
    assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'already_invalid' });
  }
});

test('네트워크 오류: failed, 같은 refresh 를 나중에 다시 폐기', async () => {
  const { revoker } = make({ '/auth/logout/': ['network'] });
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'failed', retryWith: 'R1' });
});

test('서버 오류(5xx·429): failed', async () => {
  for (const status of [500, 503, 429]) {
    const { revoker } = make({ '/auth/logout/': [{ status }] });
    assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'failed', retryWith: 'R1' });
  }
});

test('응답 없음: 타임아웃으로 끝나고 화면을 붙잡지 않는다', async () => {
  const { revoker } = make({ '/auth/logout/': ['hang'] }, 30);
  const started = Date.now();
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'failed', retryWith: 'R1' });
  assert.ok(Date.now() - started < 1000);
});

test('회전 뒤 로그아웃이 네트워크로 실패: 새 refresh 를 보류해야 한다(옛 것은 이미 무효)', async () => {
  const { revoker } = make({
    '/auth/logout/': [{ status: 401 }, 'network'],
    '/auth/refresh/': [{ status: 200, body: { access: 'A2', refresh: 'R2' } }],
  });
  assert.deepStrictEqual(await revoker.revoke('R1', 'A1'), { result: 'failed', retryWith: 'R2' });
});

test('기기에 refresh 가 없으면(이미 로그아웃) 서버를 부르지 않는다', async () => {
  const { revoker, calls } = make({});
  assert.deepStrictEqual(await revoker.revoke(null, 'A1'), { result: 'skipped' });
  assert.strictEqual(calls.length, 0);
});

test('보류 목록 재시도: access 없이 refresh→logout, 폐기된 것은 빠지고 실패한 것만 남는다', async () => {
  const { revoker, calls } = make({
    '/auth/refresh/': [
      { status: 200, body: { access: 'A1', refresh: 'R1b' } },
      { status: 401 },
      { status: 200, body: { access: 'A3', refresh: 'R3b' } },
    ],
    '/auth/logout/': [{ status: 204 }, 'network'],
  });
  const remaining = await flushPending(['R1', 'R2', 'R3'], revoker.revoke);
  assert.deepStrictEqual(remaining, ['R3b']);
  assert.strictEqual(calls[0].auth, undefined, '보류 재시도는 다른 계정의 access 를 쓰지 않는다');
});

test('보류 목록: 중복 제거, 최대 3개(최근 것 유지), 손상된 값은 빈 목록', async () => {
  assert.deepStrictEqual(addPending(['a', 'b'], 'a'), ['b', 'a']);
  assert.deepStrictEqual(['a', 'b', 'c', 'd'].reduce(addPending, [] as string[]), ['b', 'c', 'd']);
  assert.deepStrictEqual(parsePending('{bad'), []);
  assert.deepStrictEqual(parsePending(JSON.stringify(['x', 3, '', 'y'])), ['x', 'y']);
  assert.deepStrictEqual(parsePending(null), []);
});

test('중복 로그아웃: 동시에 여러 번 눌러도 한 번만 실행, 끝난 뒤에는 다시 실행 가능', async () => {
  let runs = 0;
  let release!: () => void;
  const signOut = singleFlight(async () => {
    runs += 1;
    await new Promise<void>((r) => { release = r; });
  });
  const a = signOut();
  const b = signOut();
  assert.strictEqual(a, b);
  release();
  await Promise.all([a, b]);
  assert.strictEqual(runs, 1);
  const c = signOut();
  release();
  await c;
  assert.strictEqual(runs, 2);
});

test('실행 중 오류가 나도 다음 로그아웃을 막지 않는다', async () => {
  let runs = 0;
  const signOut = singleFlight(async () => {
    runs += 1;
    if (runs === 1) throw new Error('boom');
  });
  await signOut().catch(() => undefined);
  await signOut();
  assert.strictEqual(runs, 2);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (e) {
      failed += 1;
      console.log(`FAIL ${name}\n     ${(e as Error).message}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  if (failed) process.exitCode = 1;
})();
