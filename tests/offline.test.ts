/**
 * 오프라인 로직 회귀 검증 (메모리 저장소 + 합성 계정, 서버는 지연 Promise 로 모의).
 * 실기기 검증을 대신하지 않는다. 실행: npm test
 */
import { OfflineRepository, savePayload, type DurableStorage, type PendingMutation } from '../src/lib/offlineCore';
import { createOfflineReads, SessionChangedError } from '../src/lib/offlineReads';
import type { Mood, User } from '../src/api/moozy';

declare const require: (name: string) => any;
declare const process: { exitCode?: number };
const assert = require('assert');

const memory = (): DurableStorage & { dump(): Record<string, string> } => {
  const map = new Map<string, string>();
  return {
    read: (k) => map.get(k) ?? null,
    write: (k, v) => { map.set(k, v); },
    remove: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
};
let seq = 0;
const newId = () => `m${++seq}`;
const userA: User = { username: 'a@test', nickname: 'A', is_premium: false };
const userB: User = { username: 'b@test', nickname: 'B', is_premium: false };
const mood = (date: string, note: string, updated = 't1'): Mood => ({ date, emotion: 'calm', emotion_label: '평온·보통', note, updated_at: updated });
const deferred = <T,>() => { let resolve!: (v: T) => void; let reject!: (e: unknown) => void; const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };
const networkError = () => new TypeError('Network request failed');
const isNet = (e: unknown) => e instanceof TypeError;
const apiError = (status: number, data: any) => Object.assign(new Error(`API ${status}`), { status, data });

const tests: Array<[string, () => Promise<void>]> = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

// ---------- 1. 계정 전환 중 늦은 응답 ----------
test('A 조회 중 B 전환: A 응답은 B 에 저장·표시되지 않는다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const reads = createOfflineReads(repo);
  repo.activate(userA);
  const d = deferred<Mood[]>();
  const pending = reads.listMoods({}, () => d.promise, isNet);
  repo.activate(userB);
  d.resolve([mood('2026-01-01', 'A의 메모')]);
  await assert.rejects(pending, SessionChangedError);
  assert.deepStrictEqual(repo.listMoods({}), []);
  assert.ok(!JSON.stringify(storage.dump()).includes('A의 메모'));
});
test('A 조회 중 로그아웃: 응답을 버린다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const reads = createOfflineReads(repo);
  repo.activate(userA);
  const d = deferred<Mood>();
  const pending = reads.getMood('2026-01-01', () => d.promise, isNet);
  repo.deactivate();
  d.resolve(mood('2026-01-01', '늦은 응답'));
  await assert.rejects(pending, SessionChangedError);
  assert.ok(!JSON.stringify(storage.dump()).includes('늦은 응답'));
});
test('A 조회 중 로그아웃 후 A 재로그인: 이전 세대의 응답은 적용하지 않는다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const reads = createOfflineReads(repo);
  repo.activate(userA);
  const d = deferred<{ n: number }>();
  const pending = reads.getInsights(() => d.promise, isNet);
  repo.deactivate(); repo.activate(userA);
  d.resolve({ n: 1 });
  await assert.rejects(pending, SessionChangedError);
  assert.strictEqual(repo.readInsights(), null);
});
test('A 인사이트 조회가 네트워크 실패로 캐시 대체되는 중 B 전환: A 캐시를 B 에 보여주지 않는다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const reads = createOfflineReads(repo);
  repo.activate(userA); repo.cacheInsights({ owner: 'A' });
  const d = deferred<{ owner: string }>();
  const pending = reads.getInsights(() => d.promise, isNet);
  repo.activate(userB);
  d.reject(networkError());
  await assert.rejects(pending, SessionChangedError);
  assert.strictEqual(repo.readInsights(), null);
});
test('전환이 없으면 서버 응답이 병합되고, 네트워크 실패 시 기기 기록으로 대체된다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const reads = createOfflineReads(repo);
  repo.activate(userA);
  const list = await reads.listMoods({ year: 2026, month: 1 }, async () => [mood('2026-01-01', '서버')], isNet);
  assert.strictEqual(list[0].note, '서버');
  const offline = await reads.listMoods({ year: 2026, month: 1 }, async () => { throw networkError(); }, isNet);
  assert.strictEqual(offline[0].note, '서버');
  await assert.rejects(reads.listMoods({ year: 2026, month: 2 }, async () => { throw networkError(); }, isNet), TypeError);
  await assert.rejects(reads.listMoods({ year: 2026, month: 1 }, async () => { throw apiError(500, {}); }, isNet), /API 500/);
});

// ---------- 2. 삭제 충돌의 deleted_at 과 명시적 로컬 선택 ----------
/** 서버 모의: 2026-02-01 은 삭제돼 있고(deleted_at=D), base_deleted_at 이 정확할 때만 201. */
const deletedServer = (log: any[]) => async (m: PendingMutation): Promise<Mood | null> => {
  const body = savePayload(m); log.push(body);
  if (m.kind === 'delete') return null;
  if (body.date === '2026-02-01') {
    if ('base_deleted_at' in body && body.base_deleted_at === 'D') return mood(body.date, body.note, 't2');
    throw apiError(409, { detail: '이 날짜의 기록이 삭제되었어요.', reason: 'deleted', current: null, deleted_at: 'D' });
  }
  return mood(body.date, body.note, 't9');
};
test('삭제된 기록에 대한 오래된 저장은 409 로 충돌 상태가 되고 deleted_at 을 보관한다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const log: any[] = [];
  repo.activate(userA);
  repo.mergeServer([mood('2026-02-01', '예전', 't1')]);
  repo.enqueue({ ...mood('2026-02-01', '이 기기 수정', 't1') }, 'save');
  await repo.sync(deletedServer(log));
  const local = repo.getMood('2026-02-01');
  assert.strictEqual(local?.sync_status, 'conflict');
  assert.strictEqual(local?.conflict_current, null);
  assert.strictEqual(local?.conflict_deleted_at, 'D');
  assert.ok(!('base_deleted_at' in log[0]), '자동 전송은 base_deleted_at 을 보내지 않는다');
  // 재시도해도 자동으로 되살리지 않는다(충돌 상태는 대기열에서 제외).
  await repo.sync(deletedServer(log));
  assert.strictEqual(log.length, 1);
});
test('앱 재시작 후에도 충돌·deleted_at 이 남고, 로컬 선택 시 base_deleted_at 을 보내 201 로 복원된다', async () => {
  const storage = memory(); const log: any[] = [];
  const first = new OfflineRepository(storage, newId);
  first.activate(userA);
  first.mergeServer([mood('2026-02-01', '예전', 't1')]);
  first.enqueue({ ...mood('2026-02-01', '이 기기 수정', 't1') }, 'save');
  await first.sync(deletedServer(log));
  // 재시작: 같은 저장소로 새 repository
  const repo = new OfflineRepository(storage, newId);
  repo.activate(userA);
  assert.strictEqual(repo.getMood('2026-02-01')?.conflict_deleted_at, 'D');
  repo.resolveConflict('2026-02-01', 'local');
  const queued = repo.getMood('2026-02-01');
  assert.strictEqual(queued?.sync_status, 'pending');
  await repo.sync(deletedServer(log));
  const sent = log[log.length - 1];
  assert.strictEqual(sent.base_deleted_at, 'D');
  assert.strictEqual(sent.base_updated_at, null);
  assert.strictEqual(repo.getMood('2026-02-01')?.sync_status, 'synced');
  assert.strictEqual(repo.getMood('2026-02-01')?.note, '이 기기 수정');
});
test('서버 내용 선택 시 기기 변경을 버리고 삭제 상태를 따른다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const log: any[] = [];
  repo.activate(userA);
  repo.mergeServer([mood('2026-02-01', '예전', 't1')]);
  repo.enqueue({ ...mood('2026-02-01', '이 기기 수정', 't1') }, 'save');
  await repo.sync(deletedServer(log));
  repo.resolveConflict('2026-02-01', 'server');
  assert.strictEqual(repo.getMood('2026-02-01'), null);
  assert.strictEqual(repo.getState().pending, 0);
});
test('서버 기록이 바뀐(삭제 아님) 충돌의 로컬 선택은 base_deleted_at 없이 새 updated_at 을 기준으로 보낸다', async () => {
  const storage = memory(); const repo = new OfflineRepository(storage, newId); const log: any[] = [];
  repo.activate(userA);
  repo.mergeServer([mood('2026-03-01', '예전', 't1')]);
  repo.enqueue({ ...mood('2026-03-01', '이 기기', 't1') }, 'save');
  const server = async (m: PendingMutation): Promise<Mood | null> => {
    const body = savePayload(m); log.push(body);
    if (body.base_updated_at === 't5') return mood('2026-03-01', body.note, 't6');
    throw apiError(409, { detail: '바뀜', reason: 'stale', current: mood('2026-03-01', '다른 기기', 't5'), deleted_at: null });
  };
  await repo.sync(server);
  assert.strictEqual(repo.getMood('2026-03-01')?.sync_status, 'conflict');
  repo.resolveConflict('2026-03-01', 'local');
  await repo.sync(server);
  const sent = log[log.length - 1];
  assert.ok(!('base_deleted_at' in sent));
  assert.strictEqual(sent.base_updated_at, 't5');
  assert.strictEqual(repo.getMood('2026-03-01')?.sync_status, 'synced');
});

// ---------- 3. QA 2026-10-28: 대기열 고착 방지 ----------
const okServer = (log: any[]) => async (m: PendingMutation): Promise<Mood | null> => {
  log.push({ kind: m.kind, ...savePayload(m) });
  if (m.kind === 'delete') return null;
  return mood(m.date, m.mood.note, 't9');
};
test('보내기 전 기록을 지우면 서버에 아무 요청도 보내지 않는다', async () => {
  const repo = new OfflineRepository(memory(), newId); const log: any[] = [];
  repo.activate(userA);
  repo.enqueue(mood('2026-04-01', '오프라인 작성', null as any), 'save');
  const current = repo.getMood('2026-04-01')!;
  const r = repo.enqueue(current, 'delete', current.updated_at);
  assert.strictEqual(r, null);
  assert.strictEqual(repo.getMood('2026-04-01'), null);
  assert.strictEqual(repo.getState().pending, 0);
  await repo.sync(okServer(log));
  assert.strictEqual(log.length, 0);
});
test('서버에서 이미 지워진 기록의 삭제(409, current 없음)는 성공으로 처리한다', async () => {
  const repo = new OfflineRepository(memory(), newId);
  repo.activate(userA);
  repo.mergeServer([mood('2026-04-02', '서버 기록', 't1')]);
  repo.enqueue(repo.getMood('2026-04-02')!, 'delete', 't1');
  await repo.sync(async () => { throw apiError(409, { reason: 'stale', current: null, deleted_at: 'D' }); });
  assert.strictEqual(repo.getMood('2026-04-02'), null);
  assert.deepStrictEqual(repo.getState().conflicts, []);
  assert.strictEqual(repo.getState().pending, 0);
});
test('서버가 거절한 변경 뒤의 새 저장은 거절된 항목을 대체하고 전송된다', async () => {
  const repo = new OfflineRepository(memory(), newId); const log: any[] = [];
  repo.activate(userA);
  repo.mergeServer([mood('2026-04-03', '서버', 't1')]);
  repo.enqueue(mood('2026-04-03', '너무 긴 메모', 't1'), 'save');
  await repo.sync(async () => { throw apiError(400, { detail: '메모가 너무 길어요' }); });
  assert.strictEqual(repo.getMood('2026-04-03')?.sync_status, 'validation_error');
  repo.enqueue(mood('2026-04-03', '고친 메모', 't1'), 'save');
  assert.strictEqual(repo.getMood('2026-04-03')?.sync_status, 'pending');
  await repo.sync(okServer(log));
  assert.strictEqual(log.length, 1);
  assert.strictEqual(log[0].note, '고친 메모');
  assert.strictEqual(log[0].base_updated_at, 't1');
  assert.strictEqual(repo.getMood('2026-04-03')?.sync_status, 'synced');
});
test('거절된 변경을 버리면 서버 기록으로 돌아간다', async () => {
  const repo = new OfflineRepository(memory(), newId);
  repo.activate(userA);
  repo.mergeServer([mood('2026-04-04', '서버', 't1')]);
  repo.enqueue(mood('2026-04-04', '거절될 변경', 't1'), 'save');
  await repo.sync(async () => { throw apiError(400, { detail: 'x' }); });
  const after = repo.discardLocalChanges('2026-04-04');
  assert.strictEqual(after?.note, '서버');
  assert.strictEqual(after?.sync_status, 'synced');
});
test('계정 삭제 시 기기 기록을 지우면 같은 이름으로 다시 가입해도 예전 기록이 없다', async () => {
  const storage = memory();
  const repo = new OfflineRepository(storage, newId);
  repo.activate(userA);
  repo.enqueue(mood('2026-04-05', '예전 일기', null as any), 'save');
  repo.eraseAccount(userA.username);
  const again = new OfflineRepository(storage, newId);
  again.activate(userA);
  assert.deepStrictEqual(again.listMoods({}), []);
  assert.strictEqual(again.getState().pending, 0);
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log(`ok   ${name}`); }
    catch (e) { failed += 1; console.log(`FAIL ${name}\n     ${(e as Error).stack ?? e}`); }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exitCode = failed ? 1 : 0;
})();
