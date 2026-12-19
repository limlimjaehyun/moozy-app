import type { User, Mood } from '../api/moozy';
import { apiFetch } from '../api/client';
import { durableStorage } from './durableStorage';
import {
  OfflineRepository,
  savePayload,
  type MoodDraft,
  type LocalMood,
  type PendingMutation,
  type SyncState,
} from './offlineCore';
import { createOfflineReads } from './offlineReads';

export type { MoodDraft, LocalMood, SyncState } from './offlineCore';

let sequence = 0;
const newId = () => `${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const repository = new OfflineRepository(durableStorage, newId);

const LAST_ACCOUNT_KEY = 'last-account';

export function activateOffline(user: User): void {
  repository.activate(user);
  try { durableStorage.write(LAST_ACCOUNT_KEY, user.username); } catch { /* 계정 복원 힌트만 잃는다 */ }
}
export function deactivateOffline(): void {
  clearRetryTimer();
  retryAttempt = 0;
  repository.deactivate();
  try { durableStorage.remove(LAST_ACCOUNT_KEY); } catch { /* ignore */ }
}
export function eraseOfflineAccount(username: string): void { repository.eraseAccount(username); }
/** 네트워크 없이 앱을 열었을 때 마지막 로그인 계정의 기기 저장소를 활성화한다. 토큰 검증은 호출자 책임. */
export function restoreLastAccount(): User | null {
  try {
    const username = durableStorage.read(LAST_ACCOUNT_KEY);
    const user = username ? repository.readStoredUser(username) : null;
    if (!user) return null;
    repository.activate(user);
    return user;
  } catch { return null; }
}
export function hasOfflineAccount(): boolean { return repository.getState().account !== null; }
/** 세션(계정·세대) 검사가 붙은 조회. 요청 중 계정이 바뀌면 결과를 현재 계정에 섞지 않는다. */
export const offlineReads = createOfflineReads(repository);
export function readDraft(date: string): MoodDraft | null { return repository.readDraft(date); }
export function persistDraft(draft: MoodDraft): MoodDraft { return repository.persistDraft(draft); }
export function clearDraft(date: string): void { repository.clearDraft(date); }
export function getLocalMood(date: string): LocalMood | null { return repository.getMood(date); }
export function listLocalMoods(filter: { year?: number; month?: number; q?: string; emotion?: string } = {}): LocalMood[] {
  return repository.listMoods(filter);
}
export function subscribeOffline(listener: () => void): () => void { return repository.subscribe(listener); }
export function getOfflineState(): SyncState { return repository.getState(); }

const transport = async (mutation: PendingMutation): Promise<Mood | null> => {
  if (mutation.kind === 'delete') {
    // 조건부 삭제: 다른 기기에서 먼저 바뀐 기록이면 서버가 409 로 알려준다.
    await apiFetch(`/moods/${mutation.date}/`, { method: 'DELETE', body: { base_updated_at: mutation.baseUpdatedAt } });
    return null;
  }
  return apiFetch<Mood>('/moods/', { method: 'POST', body: savePayload(mutation) });
};

/**
 * 전송 실패 뒤 자동 재시도 간격(ms). 끝까지 실패하면 멈추고, 앱이 다시 앞으로 오거나·인터넷이 다시
 * 연결되거나·사용자가 '다시 보내기'를 누르거나·새 기록을 저장하면 처음부터 다시 시작한다.
 */
export const AUTO_RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000, 120_000, 300_000];
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryAttempt = 0;

function clearRetryTimer(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

function scheduleRetryIfNeeded(): void {
  const state = repository.getState();
  if (!state.account || state.authRequired || !state.offline || state.pending === 0) {
    if (!state.offline || state.pending === 0) retryAttempt = 0;
    return;
  }
  if (retryTimer || retryAttempt >= AUTO_RETRY_DELAYS_MS.length) return;
  const delay = AUTO_RETRY_DELAYS_MS[retryAttempt];
  retryAttempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void repository.sync(transport).then(scheduleRetryIfNeeded, scheduleRetryIfNeeded);
  }, delay);
}

/** 대기 중인 기록을 지금 서버로 보낸다(사용자 동작·연결 복구 시). 자동 재시도 횟수는 처음부터 다시 센다. */
export async function retrySync(): Promise<void> {
  clearRetryTimer();
  retryAttempt = 0;
  try {
    await repository.sync(transport);
  } finally {
    scheduleRetryIfNeeded();
  }
}

// 웹: 인터넷이 다시 연결되면 바로 보낸다(네이티브는 AuthContext 의 AppState 'active' 가 맡는다).
const webWindow = (globalThis as { window?: { addEventListener?: (type: string, fn: () => void) => void } }).window;
webWindow?.addEventListener?.('online', () => { if (repository.getState().pending > 0) void retrySync(); });
export async function resolveMoodConflict(date: string, choice: 'local' | 'server'): Promise<LocalMood | null> {
  const result = repository.resolveConflict(date, choice);
  if (choice === 'local') await retrySync();
  return result;
}

export function saveMoodOffline(
  mood: Mood,
  baseUpdatedAt?: string | null,
): LocalMood {
  const result = repository.enqueue(mood, 'save', baseUpdatedAt);
  void retrySync();
  return result ?? { ...mood, sync_status: 'pending' };
}

/** 삭제를 대기열에 넣는다. 반환: true=기기에서 처리됨(대기 중이거나 보낼 필요 없음), false=기기에 없음. */
export function deleteMoodOffline(date: string): boolean {
  const current = repository.getMood(date);
  if (!current) return false;
  repository.enqueue(current, 'delete', current.updated_at);
  void retrySync();
  return true;
}
export function discardLocalChanges(date: string): LocalMood | null {
  return repository.discardLocalChanges(date);
}
