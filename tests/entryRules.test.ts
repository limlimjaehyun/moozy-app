/**
 * 기록 입력 규칙·감정 표시·동기화 실패 처리 회귀 검증. 날짜는 실행 시점의 실제 '오늘'을 기준으로 만든다.
 * 실행: npm test
 */
import { charCount, describeServerError, isFutureDate, localYmd, MAX_NOTE, validateEntry } from '../src/lib/entryRules';
import { OfflineRepository, type DurableStorage } from '../src/lib/offlineCore';
import { emotionName } from '../src/theme';
import type { Mood, User } from '../src/api/moozy';

declare const require: (name: string) => any;
declare const process: { exitCode?: number };
const assert = require('assert');

const tests: Array<[string, () => Promise<void> | void]> = [];
const test = (name: string, fn: () => Promise<void> | void) => tests.push([name, fn]);

const shift = (base: Date, days: number) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + days, base.getHours(), base.getMinutes());

test('날짜: 실제 오늘·어제는 허용, 내일은 미래', () => {
  const now = new Date();
  assert.strictEqual(isFutureDate(localYmd(now), now), false);
  assert.strictEqual(isFutureDate(localYmd(shift(now, -1)), now), false);
  assert.strictEqual(isFutureDate(localYmd(shift(now, 1)), now), true);
});

test('날짜 경계: 기기 시간대의 자정 직전·직후로 오늘이 바뀐다(UTC 가 아님)', () => {
  const today = new Date();
  const lateNight = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);
  const tomorrow = shift(today, 1);
  const justAfter = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 0, 0, 1);
  assert.strictEqual(isFutureDate(localYmd(tomorrow), lateNight), true, '23:59:59 에는 내일이 미래');
  assert.strictEqual(isFutureDate(localYmd(tomorrow), justAfter), false, '00:00:01 에는 그 날이 오늘');
  // 이른 아침에도 toISOString(UTC) 처럼 어제로 밀리지 않는다.
  const earlyMorning = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 30);
  assert.strictEqual(localYmd(earlyMorning), localYmd(today));
});

test('날짜: 월말·연말 경계', () => {
  const dec31 = new Date(2030, 11, 31, 23, 0);
  assert.strictEqual(localYmd(dec31), '2030-12-31');
  assert.strictEqual(isFutureDate('2031-01-01', dec31), true);
  assert.strictEqual(isFutureDate('2030-12-31', dec31), false);
});

test('글자 수: 서버(Python len)와 같게 코드포인트로 센다 — 한글·줄바꿈 1, 이모지 1', () => {
  assert.strictEqual(charCount('가나다'), 3);
  assert.strictEqual(charCount('a\nb'), 3);
  assert.strictEqual(charCount('😀'), 1);
  assert.strictEqual('😀'.length, 2, 'JS length 는 2라서 쓰면 안 된다');
  assert.strictEqual(charCount('👍🏽'), 2, '피부색 결합 이모지는 구성 코드포인트 수');
});

test('길이 검증: 2000자는 통과, 2001자는 안내하되 입력을 자르지 않는다', () => {
  const now = new Date();
  const ok = '가'.repeat(MAX_NOTE);
  assert.deepStrictEqual(validateEntry({ date: localYmd(now), note: ok }, now), {});
  const over = ok + '나';
  const input = { date: localYmd(now), note: over };
  const errors = validateEntry(input, now);
  assert.match(errors.note, /2,000자까지/);
  assert.match(errors.note, /1자를 줄여/);
  assert.strictEqual(input.note.length, MAX_NOTE + 1, '검증은 입력을 바꾸지 않는다');
  // 이모지 2000개는 서버 기준 2000자라 통과해야 한다(JS length 로는 4000).
  assert.deepStrictEqual(validateEntry({ date: localYmd(now), note: '😀'.repeat(MAX_NOTE) }, now), {});
  // 앞뒤 공백은 서버가 잘라내므로 세지 않는다.
  assert.deepStrictEqual(validateEntry({ date: localYmd(now), note: ` ${ok}\n` }, now), {});
});

test('감정만 남기는 기록(메모 비움)은 유효하다', () => {
  const now = new Date();
  assert.deepStrictEqual(validateEntry({ date: localYmd(now), note: '' }, now), {});
});

test('미래 날짜·상황 길이 초과를 함께 알려준다', () => {
  const now = new Date();
  const errors = validateEntry({ date: localYmd(shift(now, 1)), note: '', situation: 'x'.repeat(121) }, now);
  assert.ok(errors.date && errors.situation);
});

test('서버 오류 문구: detail·필드 오류·모르는 형태', () => {
  assert.strictEqual(describeServerError({ detail: '이미 있어요' }), '이미 있어요');
  assert.strictEqual(describeServerError({ date: ['미래 날짜는 기록할 수 없습니다.'] }), '날짜: 미래 날짜는 기록할 수 없습니다.');
  assert.match(describeServerError({ note: ['2000자 이하'], emotion: ['잘못된 값'] }), /메모: 2000자 이하\n감정: 잘못된 값/);
  assert.strictEqual(describeServerError('html'), '서버가 기록을 저장하지 못했어요. 내용을 확인해주세요.');
  assert.strictEqual(describeServerError({ unknown: ['x'] }), '서버가 기록을 저장하지 못했어요. 내용을 확인해주세요.');
});

test('감정 이름: 서버·기기·실패 기록 모두 한글, 모르는 값은 대체 문구', () => {
  assert.strictEqual(emotionName('sad', 'sad'), '슬픔', '기기 기록은 label 에 코드가 들어 있었다');
  assert.strictEqual(emotionName('sad', '슬픔'), '슬픔');
  assert.strictEqual(emotionName('legacy_x', '예전감정'), '예전감정');
  assert.strictEqual(emotionName('legacy_x', 'legacy_x'), '알 수 없는 감정');
  assert.strictEqual(emotionName(undefined, undefined), '알 수 없는 감정');
});

// ---- 동기화 실패·재시도·중복 방지 (offlineCore, 메모리 저장소) ----
const memory = (): DurableStorage => {
  const map = new Map<string, string>();
  return { read: (k) => map.get(k) ?? null, write: (k, v) => { map.set(k, v); }, remove: (k) => { map.delete(k); } };
};
let seq = 0;
const user: User = { username: 'qa@test', nickname: 'QA', is_premium: false };
const mood = (date: string, note: string): Mood => ({ date, emotion: 'sad', emotion_label: '슬픔', note, updated_at: null });
const apiError = (status: number, data: any) => Object.assign(new Error(`API ${status}`), { status, data });

test('서버가 미래 날짜로 거절하면 이유가 남고, 입력은 기기에 보존된다', async () => {
  const repo = new OfflineRepository(memory(), () => `m${++seq}`);
  repo.activate(user);
  const date = localYmd(shift(new Date(), 1));
  repo.enqueue(mood(date, '보존돼야 할 내용'), 'save');
  await repo.sync(async () => { throw apiError(400, { date: ['미래 날짜는 기록할 수 없습니다.'] }); });
  const local = repo.getMood(date)!;
  assert.strictEqual(local.sync_status, 'validation_error');
  assert.strictEqual(local.sync_error, '날짜: 미래 날짜는 기록할 수 없습니다.');
  assert.strictEqual(local.note, '보존돼야 할 내용');
});

test('실패 기록을 고쳐 다시 저장하면 거절된 항목을 대체해 한 번만 전송한다(같은 날짜 중복 없음)', async () => {
  const repo = new OfflineRepository(memory(), () => `m${++seq}`);
  repo.activate(user);
  const date = localYmd();
  repo.enqueue(mood(date, 'x'.repeat(2001)), 'save');
  await repo.sync(async () => { throw apiError(400, { note: ['이 필드의 글자 수가 2000 이하인지 확인하십시오.'] }); });
  repo.enqueue(mood(date, '고친 내용'), 'save');
  const sent: string[] = [];
  await repo.sync(async (m) => { sent.push(m.mood.note); return { ...m.mood, updated_at: 't1' }; });
  assert.deepStrictEqual(sent, ['고친 내용']);
  assert.strictEqual(repo.getMood(date)!.sync_status, 'synced');
});

test('같은 내용 연속 저장(중복 클릭)도 서버에는 날짜당 하나의 기록으로 수렴한다', async () => {
  const repo = new OfflineRepository(memory(), () => `m${++seq}`);
  repo.activate(user);
  const date = localYmd();
  repo.enqueue(mood(date, 'a'), 'save');
  repo.enqueue(mood(date, 'a'), 'save');
  const server = new Map<string, Mood>();
  await repo.sync(async (m) => { const saved = { ...m.mood, updated_at: `t${server.size + 1}` }; server.set(m.date, saved); return saved; });
  assert.strictEqual(server.size, 1);
  assert.strictEqual(repo.getMood(date)!.sync_status, 'synced');
});

test('네트워크 오류는 실패가 아니라 전송 대기로 남고, 다시 시도하면 전송된다', async () => {
  const repo = new OfflineRepository(memory(), () => `m${++seq}`);
  repo.activate(user);
  const date = localYmd();
  repo.enqueue(mood(date, '오프라인 작성'), 'save');
  await repo.sync(async () => { throw new TypeError('Network request failed'); });
  assert.strictEqual(repo.getMood(date)!.sync_status, 'pending');
  await repo.sync(async (m) => ({ ...m.mood, updated_at: 't1' }));
  assert.strictEqual(repo.getMood(date)!.sync_status, 'synced');
});

test('임시보관은 다른 계정에 보이지 않고, 원래 계정으로 돌아오면 그대로 있다', () => {
  const storage = memory();
  const repo = new OfflineRepository(storage, () => `m${++seq}`);
  const date = localYmd();
  repo.activate(user);
  repo.persistDraft({ date, emotion: 'sad', note: '임시 내용' });
  repo.activate({ username: 'other@test', nickname: 'O', is_premium: false });
  assert.strictEqual(repo.readDraft(date), null);
  repo.activate(user);
  assert.strictEqual(repo.readDraft(date)?.note, '임시 내용');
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
