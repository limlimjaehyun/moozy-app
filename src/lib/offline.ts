import type { User, Mood } from '../api/moozy';
import { apiFetch } from '../api/client';
import { durableStorage } from './durableStorage';
import {
  OfflineRepository,
  type MoodDraft,
  type LocalMood,
  type PendingMutation,
  type SyncState,
} from './offlineCore';

export type { MoodDraft, LocalMood, SyncState } from './offlineCore';

let sequence = 0;
const newId = () => `${Date.now().toString(36)}-${(++sequence).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const repository = new OfflineRepository(durableStorage, newId);

export function activateOffline(user: User): void { repository.activate(user); }
export function deactivateOffline(): void { repository.deactivate(); }
export function eraseOfflineAccount(username: string): void { repository.eraseAccount(username); }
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
  const body = {
    date: mutation.date,
    emotion: mutation.mood.emotion,
    note: mutation.mood.note,
    situation: mutation.mood.situation ?? '',
    coping_action: mutation.mood.coping_action ?? '',
    outcome: mutation.mood.outcome ?? '',
    base_updated_at: mutation.baseUpdatedAt,
    mutation_id: mutation.id,
  };
  if (mutation.kind === 'delete') {
    await apiFetch(`/moods/${mutation.date}/`, { method: 'DELETE' });
    return null;
  }
  return apiFetch<Mood>('/moods/', { method: 'POST', body });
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
  return result;
}

export function deleteMoodOffline(date: string): LocalMood | null {
  const current = repository.getMood(date);
  if (!current) return null;
  const result = repository.enqueue(current, 'delete', current.updated_at);
  void retrySync();
  return result;
}
