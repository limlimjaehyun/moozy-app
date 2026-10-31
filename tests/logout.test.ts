/**
 * 로그아웃 서버 토큰 폐기(패치 A) 회귀 검증. 서버는 가짜 fetch 로 모의한다(합성 토큰, 네트워크 없음).
 * 실기기 검증을 대신하지 않는다. 실행: npm test
 */
import {
  addPending, createRevoker, flushPending, MAX_ATTEMPTS, newPending, parsePending, peekJwt, prunePending,
  singleFlight, tokenOwner, type FetchLike, type PendingEntry,
} from '../src/auth/logoutCore';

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

// ---- 보류 목록 ----
const NOW = Date.UTC(2026, 10, 1);
const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** 합성 JWT(서명 없음, 테스트 전용). */
const jwt = (userId: number, expMs: number, tag: string) => `${b64url({ alg: 'HS256' })}.${b64url({ user_id: userId, exp: Math.floor(expMs / 1000), jti: tag })}.sig`;
const DAY = 24 * 60 * 60 * 1000;
const entry = (r: string, n = 0): PendingEntry => ({ ...newPending(r, NOW), n });

test('보류 재시도: access 없이 refresh→logout, 폐기·무효는 빠지고 실패만 횟수+1 로 남는다', async () => {
  const [r1, r2, r3, r3b] = [jwt(1, NOW + DAY, 'r1'), jwt(1, NOW + DAY, 'r2'), jwt(2, NOW + DAY, 'r3'), jwt(2, NOW + 2 * DAY, 'r3b')];
  const { revoker, calls } = make({
    '/auth/refresh/': [
      { status: 200, body: { access: 'A1', refresh: 'R1b' } },
      { status: 401 },
      { status: 200, body: { access: 'A3', refresh: r3b } },
    ],
    '/auth/logout/': [{ status: 204 }, 'network'],
  });
  const remaining = await flushPending([entry(r1), entry(r2), entry(r3)], revoker.revoke, { now: NOW });
  assert.deepStrictEqual(remaining.map((x) => [x.r, x.a, x.n]), [[r3b, '2', 1]], '회전된 새 refresh 를 같은 주인으로 이어간다');
  assert.ok(calls.every((c) => c.url !== '/auth/logout/' || c.auth === 'Bearer A1' || c.auth === 'Bearer A3'));
  assert.strictEqual(calls[0].auth, undefined, '보류 재시도는 지금 로그인한 계정의 access 를 쓰지 않는다');
});

test('계정 격리: 항목에 토큰 주인(user_id)을 표시하고, 지금 기기 세션의 refresh 는 절대 폐기하지 않는다', async () => {
  const mine = jwt(7, NOW + DAY, 'current');
  const other = jwt(3, NOW + DAY, 'other');
  assert.strictEqual(newPending(other, NOW).a, '3');
  const { revoker, calls } = make({
    '/auth/refresh/': [{ status: 200, body: { access: 'A3', refresh: 'R3b' } }],
    '/auth/logout/': [{ status: 204 }],
  });
  const remaining = await flushPending([entry(mine), entry(other)], revoker.revoke, { now: NOW, currentRefresh: mine });
  assert.deepStrictEqual(remaining, []);
  assert.ok(calls.every((c) => c.body?.refresh !== mine), '현재 세션 refresh 는 서버로 보내지 않는다');
});

test('다른 계정 로그인 중 재시도: 받은 토큰 쌍을 결과로 내보내지 않는다(세션 오용 방지)', async () => {
  const other = jwt(3, NOW + DAY, 'other');
  const { revoker } = make({
    '/auth/refresh/': [{ status: 200, body: { access: 'A3', refresh: 'R3b' } }],
    '/auth/logout/': [{ status: 204 }],
  });
  const out = await revoker.revoke(other, null);
  assert.deepStrictEqual(out, { result: 'revoked' });
  assert.ok(!JSON.stringify(out).includes('A3'), 'access 는 밖으로 나가지 않는다');
});

test('만료 정리: exp 가 지난 항목은 서버를 부르지 않고 버린다', async () => {
  const expired = jwt(1, NOW - 1000, 'old');
  const { revoker, calls } = make({});
  assert.deepStrictEqual(await flushPending([entry(expired)], revoker.revoke, { now: NOW }), []);
  assert.strictEqual(calls.length, 0);
  assert.deepStrictEqual(prunePending([entry(expired), entry(jwt(1, NOW + DAY, 'ok'))], NOW).length, 1);
});

test('만료 정리: exp 를 읽을 수 없는 토큰은 보류 후 30일이 지나면 버린다', async () => {
  const opaque = { r: 'opaque', a: '', t: NOW - 31 * DAY, n: 0 };
  assert.deepStrictEqual(prunePending([opaque], NOW), []);
  assert.deepStrictEqual(prunePending([{ ...opaque, t: NOW - DAY }], NOW).length, 1);
});

test('재시도 한도: 실패가 계속되면 MAX_ATTEMPTS 회째에 버린다', async () => {
  const r = jwt(1, NOW + DAY, 'stuck');
  let list = [entry(r)];
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    const { revoker } = make({ '/auth/refresh/': ['network'] });
    list = await flushPending(list, revoker.revoke, { now: NOW });
  }
  assert.deepStrictEqual(list, []);
  const { revoker, calls } = make({});
  await flushPending([entry(r, MAX_ATTEMPTS)], revoker.revoke, { now: NOW });
  assert.strictEqual(calls.length, 0, '한도에 이른 항목은 다시 부르지 않는다');
});

test('기기 저장소 값 손상·이전 형식: 깨진 값은 버리고 문자열 배열은 새 형식으로 읽는다', async () => {
  assert.deepStrictEqual(parsePending('{bad', NOW), []);
  assert.deepStrictEqual(parsePending(null, NOW), []);
  assert.deepStrictEqual(parsePending('{"r":"x"}', NOW), []);
  const legacy = parsePending(JSON.stringify(['x', 3, '', 'y']), NOW);
  assert.deepStrictEqual(legacy.map((x) => [x.r, x.n]), [['x', 0], ['y', 0]]);
  const mixed = parsePending(JSON.stringify([{ r: 'a', a: 9, t: 'bad', n: -1 }, { r: '' }, null]), NOW);
  assert.deepStrictEqual(mixed, [{ r: 'a', a: '', t: NOW, n: 0 }]);
});

test('보류 목록 크기: 중복 제거, 최대 3개(최근 것 유지), SecureStore 2KB 안쪽', async () => {
  assert.deepStrictEqual(addPending([entry('a'), entry('b')], entry('a')).map((x) => x.r), ['b', 'a']);
  const four = ['a', 'b', 'c', 'd'].map((x) => entry(x)).reduce(addPending, [] as PendingEntry[]);
  assert.deepStrictEqual(four.map((x) => x.r), ['b', 'c', 'd']);
  // 실제 simplejwt refresh(약 230~300자)와 비슷한 길이 3개
  const big = [1, 2, 3].map((i) => entry(jwt(i, NOW + DAY, 'x'.repeat(150)))).reduce(addPending, [] as PendingEntry[]);
  assert.ok(JSON.stringify(big).length < 2048, `size=${JSON.stringify(big).length}`);
});

test('JWT 읽기 실패에도 던지지 않는다', async () => {
  assert.strictEqual(peekJwt('not-a-jwt'), null);
  assert.strictEqual(peekJwt('a.!!!.c'), null);
  assert.strictEqual(tokenOwner('a.b.c'), '');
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
