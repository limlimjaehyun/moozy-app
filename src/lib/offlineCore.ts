/** Platform-independent, account-scoped durable journal and outbox. */
import { describeServerError } from './entryRules';
import { classifyError, type ErrorKind } from '../api/errors';
import type { Mood, User } from '../api/moozy';

export type MoodDraft = {
  date: string;
  emotion: string;
  note: string;
  situation?: string;
  coping_action?: string;
  outcome?: '' | 'better' | 'same' | 'worse' | 'unsure';
  edit?: boolean;
  base_updated_at?: string | null;
  updatedAt?: number;
};
export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'validation_error';
export type LocalMood = Mood & {
  sync_status?: SyncStatus;
  sync_error?: string;
  conflict_current?: Mood | null;
  conflict_deleted_at?: string | null;
};
/** 조회 요청을 시작한 계정·세대. 응답을 병합하기 전에 isSession 으로 다시 확인한다. */
export type SessionToken = { account: string | null; epoch: number };
export type PendingMutation = {
  id: string;
  kind: 'save' | 'delete';
  date: string;
  mood: Mood;
  baseUpdatedAt: string | null;
  /** 서버가 알려준 삭제 시각을 사용자가 확인하고 다시 저장하기로 한 경우에만 설정된다. */
  baseDeletedAt?: string | null;
  dependsOn?: string;
  status: 'pending' | 'conflict' | 'validation_error';
  sent: boolean;
  error?: string;
  current?: Mood | null;
  /** 409 응답의 deleted_at(서버에서 삭제된 기록). 충돌 해소 선택의 근거로 보관한다. */
  deletedAt?: string | null;
};
export type AccountData = {
  version: 1;
  user: User;
  moods: Record<string, Mood>;
  drafts: Record<string, MoodDraft>;
  outbox: PendingMutation[];
  loadedRanges: string[];
  insights?: unknown;
};
export type SyncState = {
  account: string | null;
  pending: number;
  conflicts: string[];
  invalid: string[];
  syncing: boolean;
  offline: boolean;
  authRequired: boolean;
  storageError: string | null;
  /** 마지막 전송 실패의 종류(오프라인·서버 지연 등). 전송이 성공하면 null. 화면 문구에 쓴다. */
  lastFailure: ErrorKind | null;
};
export interface DurableStorage {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}
export type MutationTransport = (mutation: PendingMutation, account: string) => Promise<Mood | null>;
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

/** 저장 mutation 을 서버 POST 본문으로 바꾼다. base_deleted_at 은 사용자가 삭제를 확인한 경우에만 포함된다. */
export function savePayload(mutation: PendingMutation) {
  return {
    date: mutation.date,
    emotion: mutation.mood.emotion,
    note: mutation.mood.note,
    situation: mutation.mood.situation ?? '',
    coping_action: mutation.mood.coping_action ?? '',
    outcome: mutation.mood.outcome ?? '',
    base_updated_at: mutation.baseUpdatedAt,
    ...(mutation.baseDeletedAt !== undefined ? { base_deleted_at: mutation.baseDeletedAt } : {}),
    mutation_id: mutation.id,
  };
}

export class OfflineRepository {
  private account: string | null = null;
  private data: AccountData | null = null;
  private listeners = new Set<() => void>();
  private epoch = 0;
  private syncTask: Promise<void> | null = null;
  private state: SyncState = { account: null, pending: 0, conflicts: [], invalid: [], syncing: false, offline: false, authRequired: false, storageError: null, lastFailure: null };

  constructor(private storage: DurableStorage, private newId: () => string) {}

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getState = () => this.state;
  session = (): SessionToken => ({ account: this.account, epoch: this.epoch });
  isSession = (token: SessionToken) => token.account !== null && token.account === this.account && token.epoch === this.epoch;
  private emit(patch: Partial<SyncState> = {}) {
    const outbox = this.data?.outbox ?? [];
    this.state = {
      ...this.state, ...patch, account: this.account,
      pending: outbox.filter(x => x.status === 'pending').length,
      conflicts: [...new Set(outbox.filter(x => x.status === 'conflict').map(x => x.date))],
      invalid: [...new Set(outbox.filter(x => x.status === 'validation_error').map(x => x.date))],
    };
    this.listeners.forEach(listener => listener());
  }
  private key(account: string) { return `account-${encodeURIComponent(account)}`; }
  private commit(next: AccountData) {
    if (!this.account) throw new Error('로그인이 필요해요.');
    try {
      this.storage.write(this.key(this.account), JSON.stringify(next));
      this.data = next;
      this.emit({ storageError: null });
    } catch (error) {
      this.emit({ storageError: '기기 저장 공간에 기록을 저장하지 못했어요. 작성 화면을 유지해주세요.' });
      throw error;
    }
  }
  private snapshot(): AccountData {
    if (!this.data || !this.account) throw new Error('로그인이 필요해요.');
    return clone(this.data);
  }
  activate(user: User) {
    // Do not reuse another account's visible data or in-flight sync result.
    this.epoch += 1;
    this.syncTask = null;
    this.account = user.username;
    const raw = this.storage.read(this.key(user.username));
    const saved = raw ? JSON.parse(raw) as AccountData : null;
    this.data = saved?.version === 1 && saved.user.username === user.username
      ? saved : { version: 1, user, moods: {}, drafts: {}, outbox: [], loadedRanges: [] };
    this.commit({ ...this.data, user });
    this.emit({ syncing: false, offline: false, authRequired: false, lastFailure: null });
  }
  deactivate() {
    this.epoch += 1;
    this.account = null;
    this.data = null;
    this.syncTask = null;
    this.emit({ syncing: false, offline: false, authRequired: false, storageError: null, lastFailure: null });
  }
  /** Last persisted user of an account (for restoring a login when the network is down). */
  readStoredUser(account: string): User | null {
    try {
      const raw = this.storage.read(this.key(account));
      const saved = raw ? JSON.parse(raw) as AccountData : null;
      return saved?.version === 1 && saved.user?.username === account ? clone(saved.user) : null;
    } catch { return null; }
  }
  eraseAccount(account: string) {
    this.storage.remove(this.key(account));
    if (this.account === account) this.deactivate();
  }
  setOffline(offline: boolean) { this.emit({ offline }); }
  requireAuth() { this.emit({ authRequired: true }); }
  authenticated() { this.emit({ authRequired: false, offline: false }); }
  readDraft(date: string): MoodDraft | null { return clone(this.data?.drafts[date] ?? null); }
  persistDraft(draft: MoodDraft): MoodDraft {
    const next = this.snapshot();
    const saved = { ...draft, updatedAt: Date.now() };
    next.drafts[draft.date] = saved;
    this.commit(next);
    return saved;
  }
  clearDraft(date: string) {
    const next = this.snapshot();
    delete next.drafts[date];
    this.commit(next);
  }
  getMood(date: string): LocalMood | null {
    if (!this.data) return null;
    const pending = this.data.outbox.filter(x => x.date === date);
    const latest = pending[pending.length - 1];
    const blocking = pending.find(x => x.status !== 'pending');
    if (latest?.kind === 'delete' && !blocking) return null;
    const mood = latest?.mood ?? this.data.moods[date];
    if (!mood) return null;
    return clone({ ...mood, sync_status: blocking?.status ?? (latest ? 'pending' : 'synced'), sync_error: blocking?.error, conflict_current: blocking?.current, conflict_deleted_at: blocking?.deletedAt });
  }
  listMoods(filter: { year?: number; month?: number; q?: string; emotion?: string } = {}): LocalMood[] {
    if (!this.data) return [];
    const dates = new Set([...Object.keys(this.data.moods), ...this.data.outbox.map(x => x.date)]);
    return [...dates].map(date => this.getMood(date)).filter((mood): mood is LocalMood => !!mood)
      .filter(m => (!filter.year || Number(m.date.slice(0, 4)) === filter.year)
        && (!filter.month || Number(m.date.slice(5, 7)) === filter.month)
        && (!filter.emotion || m.emotion === filter.emotion)
        && (!filter.q || m.note.toLocaleLowerCase().includes(filter.q.toLocaleLowerCase())))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  hasRange(range: string) { return !!this.data?.loadedRanges.includes(range); }
  mergeServer(moods: Mood[], range?: { key: string; year?: number; month?: number }) {
    const next = this.snapshot();
    if (range) {
      // A complete range is authoritative for server deletions; local pending edits stay in the outbox.
      for (const date of Object.keys(next.moods)) {
        if ((!range.year || +date.slice(0, 4) === range.year) && (!range.month || +date.slice(5, 7) === range.month)) delete next.moods[date];
      }
      if (!next.loadedRanges.includes(range.key)) next.loadedRanges.push(range.key);
    }
    moods.forEach(mood => { next.moods[mood.date] = mood; });
    this.commit(next);
    this.emit({ offline: false });
  }
  removeServerMood(date: string) {
    const next = this.snapshot();
    delete next.moods[date];
    this.commit(next);
  }
  readInsights<T>(): T | null { return clone((this.data?.insights as T) ?? null); }
  cacheInsights(value: unknown) { const next = this.snapshot(); next.insights = value; this.commit(next); }
  enqueue(mood: Mood, kind: 'save' | 'delete' = 'save', baseUpdatedAt?: string | null): LocalMood | null {
    const next = this.snapshot();
    const forDate = next.outbox.filter(x => x.date === mood.date);
    // 서버에 한 번도 보내지 않은 기록을 지우는 경우: 서버에 보낼 것이 없다.
    // (예전에는 삭제 요청만 남아 서버가 409로 거절하고, 그 날짜가 영구 충돌 상태로 굳었다.)
    if (kind === 'delete' && !next.moods[mood.date] && !forDate.some(x => x.sent)) {
      next.outbox = next.outbox.filter(x => x.date !== mood.date);
      delete next.drafts[mood.date];
      this.commit(next);
      return null;
    }
    // 서버가 거절한(validation_error) 변경 뒤에 새 변경이 오면 거절된 것을 대체한다.
    // 그대로 두면 새 변경이 거절된 항목에 묶여 영원히 전송되지 않는다.
    const rejected = forDate.find(x => x.status === 'validation_error');
    if (rejected) {
      next.outbox = next.outbox.filter(x => x.id !== rejected.id);
      next.outbox.forEach(x => { if (x.dependsOn === rejected.id) x.dependsOn = rejected.dependsOn; });
    }
    const previous = next.outbox.filter(x => x.date === mood.date).at(-1);
    const mutation: PendingMutation = {
      id: this.newId(), kind, date: mood.date, mood,
      baseUpdatedAt: rejected && !previous
        ? rejected.baseUpdatedAt
        : baseUpdatedAt !== undefined ? baseUpdatedAt : next.moods[mood.date]?.updated_at ?? null,
      ...(rejected && !previous && rejected.baseDeletedAt !== undefined ? { baseDeletedAt: rejected.baseDeletedAt } : {}),
      dependsOn: previous?.id, status: 'pending', sent: false,
    };
    // Never mutate a previously sent payload: its response may have been lost after a server commit.
    if (previous && !previous.sent && previous.status === 'pending') {
      mutation.baseUpdatedAt = previous.baseUpdatedAt;
      mutation.dependsOn = previous.dependsOn;
      next.outbox = next.outbox.filter(x => x.id !== previous.id);
    }
    next.outbox.push(mutation);
    if (kind === 'save') delete next.drafts[mood.date];
    this.commit(next); // The only successful save acknowledgement is after durable persistence.
    return this.getMood(mood.date) ?? { ...mood, sync_status: 'pending' };
  }
  /** 이 날짜의 기기 변경(대기·충돌·거절)을 모두 버리고 서버 상태를 따른다. */
  discardLocalChanges(date: string): LocalMood | null {
    const next = this.snapshot();
    next.outbox = next.outbox.filter(x => x.date !== date || x.sent && x.status === 'pending');
    delete next.drafts[date];
    this.commit(next);
    return this.getMood(date);
  }
  resolveConflict(date: string, choice: 'local' | 'server'): LocalMood | null {
    const next = this.snapshot();
    const pending = next.outbox.filter(x => x.date === date);
    const conflict = pending.find(x => x.status === 'conflict');
    if (!conflict) return this.getMood(date);
    const latest = pending[pending.length - 1];
    next.outbox = next.outbox.filter(x => x.date !== date);
    if (conflict.current) next.moods[date] = conflict.current;
    else delete next.moods[date];
    if (choice === 'local') {
      // 사용자가 이 기기의 내용을 명시적으로 선택했을 때만, 서버가 알려준 삭제 시각을 확인값으로 보낸다.
      // 오래된 자동 재전송(baseDeletedAt 없음)은 서버가 계속 차단한다.
      const { deletedAt, ...rest } = latest;
      next.outbox.push({
        ...rest, id: this.newId(), baseUpdatedAt: conflict.current?.updated_at ?? null,
        ...(conflict.current ? {} : { baseDeletedAt: conflict.deletedAt ?? null }),
        dependsOn: undefined, status: 'pending', sent: false, current: undefined, error: undefined,
      });
    }
    this.commit(next);
    return this.getMood(date);
  }
  sync(transport: MutationTransport): Promise<void> {
    if (this.syncTask) return this.syncTask;
    if (!this.account || this.state.authRequired) return Promise.resolve();
    const account = this.account;
    const epoch = this.epoch;
    const stillActive = () => this.account === account && this.epoch === epoch;
    this.emit({ syncing: true });
    const task = (async () => {
      while (stillActive()) {
        const mutation = this.data?.outbox.find(x => x.status === 'pending' && !x.dependsOn);
        if (!mutation) break;
        const next = this.snapshot();
        const saved = next.outbox.find(x => x.id === mutation.id)!;
        saved.sent = true;
        this.commit(next);
        try {
          const response = await transport(clone(saved), account);
          if (!stillActive()) return;
          const complete = this.snapshot();
          if (response) complete.moods[mutation.date] = response;
          else delete complete.moods[mutation.date];
          complete.outbox = complete.outbox.filter(x => x.id !== mutation.id);
          complete.outbox.forEach(x => {
            if (x.dependsOn === mutation.id) { x.dependsOn = undefined; x.baseUpdatedAt = response?.updated_at ?? null; }
          });
          this.commit(complete);
          this.emit({ offline: false, lastFailure: null });
        } catch (error: any) {
          if (!stillActive()) return;
          if (error?.name === 'AuthError') { this.requireAuth(); break; }
          // 지우려던 기록이 서버에 이미 없으면(404, 또는 409 + current 없음) 목적을 이룬 것이다.
          const alreadyGone = mutation.kind === 'delete' && (
            error?.status === 404 || (error?.status === 409 && !error?.data?.current)
          );
          if (alreadyGone) {
            const done = this.snapshot();
            delete done.moods[mutation.date];
            done.outbox = done.outbox.filter(x => x.id !== mutation.id);
            done.outbox.forEach(x => {
              if (x.dependsOn === mutation.id) { x.dependsOn = undefined; x.baseUpdatedAt = null; }
            });
            this.commit(done);
            continue;
          }
          if (error?.status === 409 || (error?.status >= 400 && error?.status < 500 && error.status !== 408 && error.status !== 429)) {
            const failed = this.snapshot();
            const entry = failed.outbox.find(x => x.id === mutation.id)!;
            entry.status = error.status === 409 ? 'conflict' : 'validation_error';
            // DRF 는 {detail} 또는 {필드: [메시지]} 로 이유를 준다. 필드 이유(예: 미래 날짜)를 버리지 않는다.
            entry.error = describeServerError(error.data);
            entry.current = error.data?.current ?? null;
            entry.deletedAt = error.data?.deleted_at ?? null;
            this.commit(failed);
          } else { this.emit({ offline: true, lastFailure: classifyError(error).kind }); break; }
        }
      }
    })().finally(() => {
      if (stillActive()) { this.syncTask = null; this.emit({ syncing: false }); }
    });
    this.syncTask = task;
    return task;
  }
}
