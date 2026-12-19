/**
 * 로그인·서버 오류·저장 안정성 회귀 검증(2026-12). 합성 계정·메모리 저장소·모의 서버만 쓴다.
 * 실기기·실서버 검증을 대신하지 않는다. 실행: npm test
 */
import {
  classifyError, describeFailure, fieldErrorsFrom, isTransientFailure, loginFailureMessage, NetworkError, parseRetryAfter,
} from '../src/api/errors';
import { OfflineRepository, type DurableStorage, type PendingMutation } from '../src/lib/offlineCore';
import { pendingSyncText } from '../src/lib/syncText';
import { formatPrice, subscriptionView } from '../src/lib/subscriptionView';
import type { Mood, SubscriptionPayload, User } from '../src/api/moozy';

declare const require: (name: string) => any;
declare const process: { exitCode?: number };
const assert = require('assert');

const tests: Array<[string, () => Promise<void> | void]> = [];
const test = (name: string, fn: () => Promise<void> | void) => tests.push([name, fn]);

const apiError = (status: number, data: any = {}, retryAfter: string | null = null) =>
  Object.assign(new Error(`API ${status}`), { name: 'ApiError', status, data, retryAfter });
const authError = () => Object.assign(new Error('세션 만료'), { name: 'AuthError' });

// ---------- 1. 오류 분류 ----------
test('연결 없음·서버 닿지 않음·시간 초과·세션 만료·429·5xx·4xx 를 구분한다', () => {
  assert.strictEqual(classifyError(new NetworkError('offline')).kind, 'offline');
  assert.strictEqual(classifyError(new NetworkError('unreachable')).kind, 'unreachable');
  assert.strictEqual(classifyError(new NetworkError('timeout')).kind, 'timeout');
  assert.strictEqual(classifyError(authError()).kind, 'auth');
  assert.strictEqual(classifyError(apiError(429, { detail: 'Request was throttled. Expected available in 37 seconds.' })).retryAfterSec, 37);
  assert.strictEqual(classifyError(apiError(503)).kind, 'unavailable');
  assert.strictEqual(classifyError(apiError(502)).kind, 'unavailable');
  assert.strictEqual(classifyError(apiError(500)).kind, 'server');
  assert.strictEqual(classifyError(apiError(400)).kind, 'client');
  assert.strictEqual(classifyError(new TypeError('Failed to fetch')).kind, 'unreachable');
});

test('429 대기 시간은 Retry-After 헤더를 먼저, 없으면 본문 detail(영어·한국어)을 읽는다', () => {
  assert.strictEqual(parseRetryAfter({ detail: 'x' }, '12'), 12);
  assert.strictEqual(parseRetryAfter({ detail: '요청이 제한되었습니다. 45초 후에 사용 가능합니다.' }), 45);
  assert.strictEqual(parseRetryAfter({ detail: 'no number' }), undefined);
  assert.ok(describeFailure(apiError(429, { detail: 'Expected available in 90 seconds.' }), '로그인').includes('약 2분 뒤'));
});

test('로그인: 아이디·비밀번호 불일치(401)와 서버·연결 문제를 다른 문구로 안내한다', () => {
  const wrong = loginFailureMessage(apiError(401, { detail: 'No active account found with the given credentials' }));
  assert.ok(wrong.startsWith('아이디(이메일) 또는 비밀번호'));
  assert.ok(loginFailureMessage(new NetworkError('offline')).includes('인터넷에 연결'));
  assert.ok(loginFailureMessage(new NetworkError('timeout')).includes('최대 1분'));
  assert.ok(loginFailureMessage(apiError(503)).includes('시작 중이거나 점검 중'));
  assert.ok(loginFailureMessage(apiError(429, { detail: 'Expected available in 20 seconds.' })).includes('20초 뒤'));
  // 세션 만료(AuthError)는 '비밀번호 틀림'이 아니다.
  assert.ok(!loginFailureMessage(authError()).startsWith('아이디(이메일) 또는 비밀번호'));
});

test('가입 400 응답을 칸별 오류와 폼 오류로 나눈다', () => {
  const f = fieldErrorsFrom(apiError(400, { username: ['이미 가입된 아이디예요.'], non_field_errors: ['다른 이유'] }), ['username', 'password']);
  assert.strictEqual(f.username, '이미 가입된 아이디예요.');
  assert.strictEqual(f._form, '다른 이유');
});

test('일시 실패(연결·시간 초과·5xx·429)만 기기 기록 대체 대상이다', () => {
  assert.ok(isTransientFailure(new NetworkError('offline')));
  assert.ok(isTransientFailure(apiError(503)));
  assert.ok(isTransientFailure(apiError(429)));
  assert.ok(!isTransientFailure(apiError(404)));
  assert.ok(!isTransientFailure(authError()));
});

// ---------- 2. 저장: 작성 → 연결 끊김 → 재접속 ----------
const memory = (): DurableStorage & { dump(): Record<string, string> } => {
  const map = new Map<string, string>();
  return { read: (k) => map.get(k) ?? null, write: (k, v) => { map.set(k, v); }, remove: (k) => { map.delete(k); }, dump: () => Object.fromEntries(map) };
};
let seq = 0;
const newId = () => `s${++seq}`;
const userA: User = { username: 'qa-a@example.test', nickname: 'A', is_premium: false };
const userB: User = { username: 'qa-b@example.test', nickname: 'B', is_premium: false };
const draftMood = (date: string, note: string): Mood => ({ date, emotion: 'sad', emotion_label: '슬픔', note, updated_at: null });

/** mutation_id 영수증을 흉내 내는 서버: 같은 id 재전송은 같은 응답, 날짜당 기록 1건(upsert). */
function fakeServer() {
  const rows = new Map<string, Mood>();
  const receipts = new Map<string, Mood>();
  let posts = 0;
  let clock = 0;
  const save = (m: PendingMutation): Mood => {
    posts += 1;
    const receipt = receipts.get(m.id);
    if (receipt) return receipt;
    const row: Mood = { ...m.mood, updated_at: `srv-${++clock}` };
    rows.set(m.date, row);
    receipts.set(m.id, row);
    return row;
  };
  return { rows, save, get posts() { return posts; } };
}

test('연결이 끊긴 채 저장하면 기기에 남고(대기), 재접속 후 한 번만 서버에 반영된다', async () => {
  const repo = new OfflineRepository(memory(), newId);
  const server = fakeServer();
  repo.activate(userA);
  repo.enqueue(draftMood('2026-12-01', '끊긴 채 쓴 기록'));
  // 1) 연결 끊김
  await repo.sync(async () => { throw new NetworkError('offline'); });
  assert.strictEqual(repo.getMood('2026-12-01')?.sync_status, 'pending');
  assert.strictEqual(repo.getState().lastFailure, 'offline');
  assert.ok(pendingSyncText(repo.getState()).includes('인터넷에 연결되면'));
  // 2) 서버가 받았지만 응답이 유실됨(시간 초과) → 3) 재접속 후 같은 mutation_id 로 재전송
  let first = true;
  await repo.sync(async (m) => { const r = server.save(m); if (first) { first = false; throw new NetworkError('timeout'); } return r; });
  assert.strictEqual(repo.getState().lastFailure, 'timeout');
  await repo.sync(async (m) => server.save(m));
  assert.strictEqual(repo.getMood('2026-12-01')?.sync_status, 'synced');
  assert.strictEqual(server.rows.size, 1, '같은 날짜 기록은 하나뿐');
  assert.strictEqual(repo.getState().lastFailure, null);
  // 4) 캘린더(목록)에 서버 반영본이 보인다
  assert.deepStrictEqual(repo.listMoods({ year: 2026, month: 12 }).map((m) => [m.date, m.note, m.sync_status]), [['2026-12-01', '끊긴 채 쓴 기록', 'synced']]);
});

test('저장 버튼을 여러 번 눌러도(보내기 전) 대기열에는 그 날짜의 최신 1건만 남는다', async () => {
  const repo = new OfflineRepository(memory(), newId);
  const server = fakeServer();
  repo.activate(userA);
  repo.enqueue(draftMood('2026-12-02', '첫 번째'));
  repo.enqueue(draftMood('2026-12-02', '두 번째'));
  repo.enqueue(draftMood('2026-12-02', '세 번째'));
  assert.strictEqual(repo.getState().pending, 1);
  await repo.sync(async (m) => server.save(m));
  assert.strictEqual(server.posts, 1);
  assert.strictEqual(server.rows.get('2026-12-02')?.note, '세 번째');
});

test('5xx·429 는 입력 오류로 굳지 않고 대기로 남아 다시 보낸다', async () => {
  const repo = new OfflineRepository(memory(), newId);
  repo.activate(userA);
  repo.enqueue(draftMood('2026-12-03', '서버 오류 중 저장'));
  await repo.sync(async () => { throw apiError(503); });
  assert.strictEqual(repo.getMood('2026-12-03')?.sync_status, 'pending');
  assert.strictEqual(repo.getState().lastFailure, 'unavailable');
  await repo.sync(async () => { throw apiError(429, { detail: 'Expected available in 5 seconds.' }); });
  assert.strictEqual(repo.getMood('2026-12-03')?.sync_status, 'pending');
  assert.strictEqual(repo.getState().lastFailure, 'throttled');
});

test('세션 만료(AuthError)면 전송을 멈추고, 로그인 후 같은 계정이면 이어서 보낸다', async () => {
  const storage = memory();
  const repo = new OfflineRepository(storage, newId);
  const server = fakeServer();
  repo.activate(userA);
  repo.enqueue(draftMood('2026-12-04', '만료 직전 기록'));
  await repo.sync(async () => { throw authError(); });
  assert.ok(repo.getState().authRequired);
  assert.ok(pendingSyncText(repo.getState()).includes('다시 로그인하면'));
  repo.deactivate();               // 로그인 화면으로
  repo.activate(userA);            // 같은 계정으로 다시 로그인
  await repo.sync(async (m) => server.save(m));
  assert.strictEqual(server.rows.get('2026-12-04')?.note, '만료 직전 기록');
});

test('로그아웃 후 다른 계정으로 로그인하면 이전 계정의 초안·기록·대기 항목이 보이지도, 전송되지도 않는다', async () => {
  const storage = memory();
  const repo = new OfflineRepository(storage, newId);
  const sentBy: string[] = [];
  repo.activate(userA);
  repo.persistDraft({ date: '2026-12-05', emotion: 'sad', note: 'A의 초안' });
  repo.enqueue(draftMood('2026-12-06', 'A의 미전송 기록'));
  repo.deactivate();
  repo.activate(userB);
  assert.strictEqual(repo.readDraft('2026-12-05'), null);
  assert.deepStrictEqual(repo.listMoods({}), []);
  await repo.sync(async (m, account) => { sentBy.push(`${account}:${m.date}`); return { ...m.mood, updated_at: 'x' }; });
  assert.deepStrictEqual(sentBy, []);
  // A 로 돌아오면 그대로 있다
  repo.deactivate();
  repo.activate(userA);
  assert.strictEqual(repo.readDraft('2026-12-05')?.note, 'A의 초안');
  assert.strictEqual(repo.getMood('2026-12-06')?.sync_status, 'pending');
});

// ---------- 3. 구독 상태 ----------
const payload = (over: Partial<SubscriptionPayload> = {}, product: Partial<SubscriptionPayload['product']> = {}): SubscriptionPayload => ({
  status: 'none', is_premium: false, current_period_end: null, launch_interest: false,
  product: { name: 'MOOZY 프리미엄', price: 2900, currency: 'KRW', interval: 'month', features: ['a'], free_features: [], payments_enabled: false, ...product },
  ...over,
});

test('구독: 응답 전·실패 때는 가격과 버튼을 만들지 않는다(기본 1,900원 표시 금지)', () => {
  const loading = subscriptionView({ loading: true, error: null, data: null });
  assert.strictEqual(loading.kind, 'loading');
  const failed = subscriptionView({ loading: false, error: '서버 응답이 늦어요.', data: null });
  assert.deepStrictEqual(failed, { kind: 'error', message: '서버 응답이 늦어요.' });
  assert.ok(!JSON.stringify([loading, failed]).includes('1,900'));
});

test('구독: 가격은 서버 값만 쓰고, 출시 예정·결제 가능·이용 중·해지 예정을 구분한다', () => {
  assert.deepStrictEqual(subscriptionView({ loading: false, error: null, data: payload() }), { kind: 'comingSoon', price: '₩2,900', launchInterest: false });
  assert.deepStrictEqual(subscriptionView({ loading: false, error: null, data: payload({ launch_interest: true }) }), { kind: 'comingSoon', price: '₩2,900', launchInterest: true });
  assert.deepStrictEqual(subscriptionView({ loading: false, error: null, data: payload({}, { payments_enabled: true }) }), { kind: 'available', price: '₩2,900' });
  assert.deepStrictEqual(subscriptionView({ loading: false, error: null, data: payload({ status: 'active', is_premium: true, current_period_end: '2027-01-10T00:00:00+09:00' }) }), { kind: 'active', until: '2027-01-10' });
  assert.deepStrictEqual(subscriptionView({ loading: false, error: null, data: payload({ status: 'cancelled', is_premium: true, current_period_end: '2027-01-10T00:00:00+09:00' }) }), { kind: 'cancelling', until: '2027-01-10' });
  // 해지 후 기간이 끝나면(is_premium false) 다시 구매/출시 예정 화면
  assert.strictEqual(subscriptionView({ loading: false, error: null, data: payload({ status: 'cancelled', is_premium: false }) }).kind, 'comingSoon');
  // 가격이 숫자가 아니면 가격을 숨긴다
  assert.strictEqual(formatPrice(undefined), null);
  assert.strictEqual(formatPrice('1900'), null);
  // 다시 불러오는 중에도 이전 응답이 있으면 그대로 보여준다(깜빡임 없음)
  assert.strictEqual(subscriptionView({ loading: true, error: null, data: payload() }).kind, 'comingSoon');
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`ok   ${name}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${name}`);
      console.log(error);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  if (failed) process.exitCode = 1;
})();
