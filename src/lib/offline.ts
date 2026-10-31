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

export async function retrySync(): Promise<void> { await repository.sync(transport); }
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
