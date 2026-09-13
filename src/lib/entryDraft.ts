import { getLocalMood, readDraft } from './offline';
import type { MoodDraft } from './offline';
import type { EntryRouteFields } from '../nav/Navigator';

export function localDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function entryDraft(props: EntryRouteFields & { emotion?: string }): MoodDraft {
  const date = props.date ?? localDate();
  const draft = readDraft(date);
  if (draft) return draft;
  const cached = getLocalMood(date);
  return {
    date,
    emotion: props.emotion ?? cached?.emotion ?? 'happy',
    note: props.initialNote ?? cached?.note ?? '',
    situation: props.initialReflection?.situation ?? cached?.situation ?? '',
    coping_action: props.initialReflection?.coping_action ?? cached?.coping_action ?? '',
    outcome: props.initialReflection?.outcome ?? cached?.outcome ?? '',
    edit: props.edit ?? !!cached,
    base_updated_at: props.baseUpdatedAt !== undefined ? props.baseUpdatedAt : cached?.updated_at ?? null,
    updatedAt: Date.now(),
  };
}
