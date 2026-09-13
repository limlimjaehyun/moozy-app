import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import type { DurableStorage } from './offlineCore';

/** Two checksummed slots: interrupted replacement never destroys the last complete snapshot. */
export function checksum(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
type Envelope = { generation: number; value: string; checksum: string };
export function createSnapshotStorage(raw: DurableStorage): DurableStorage {
  const slots = (key: string) => [0, 1].map(slot => {
    const text = raw.read(`${key}.${slot}`);
    if (!text) return null;
    try {
      const envelope = JSON.parse(text) as Envelope;
      return typeof envelope.value === 'string' && Number.isSafeInteger(envelope.generation)
        && checksum(envelope.value) === envelope.checksum ? { ...envelope, slot } : null;
    } catch { return null; }
  });
  return {
    read(key) {
      const valid = slots(key).filter((x): x is Envelope & {slot: number} => !!x).sort((a, b) => b.generation - a.generation);
      if (!valid.length && (raw.read(`${key}.0`) || raw.read(`${key}.1`))) throw new Error('기기 저장 파일을 읽지 못했어요. 앱 데이터를 지우지 말고 다시 열어주세요.');
      return valid[0]?.value ?? null;
    },
    write(key, value) {
      const latest = slots(key).filter((x): x is Envelope & {slot: number} => !!x).sort((a, b) => b.generation - a.generation)[0];
      const slot = latest ? 1 - latest.slot : 0;
      const envelope = JSON.stringify({ generation: (latest?.generation ?? 0) + 1, value, checksum: checksum(value) });
      raw.write(`${key}.${slot}`, envelope);
      if (raw.read(`${key}.${slot}`) !== envelope) throw new Error('기기 저장 내용을 확인하지 못했어요.');
    },
    remove(key) { raw.remove(`${key}.0`); raw.remove(`${key}.1`); },
  };
}

function fileFor(key: string) {
  const directory = new Directory(Paths.document, 'moozy-private-records');
  directory.create({ idempotent: true, intermediates: true });
  return new File(directory, `${key}.json`);
}
const rawStorage: DurableStorage = {
  read(key) {
    if (Platform.OS === 'web') return window.localStorage.getItem(`moozy.local.${key}`);
    const file = fileFor(key);
    return file.exists ? file.textSync() : null;
  },
  write(key, value) {
    if (Platform.OS === 'web') { window.localStorage.setItem(`moozy.local.${key}`, value); return; }
    const file = fileFor(key);
    file.create({ overwrite: true });
    file.write(value);
  },
  remove(key) {
    if (Platform.OS === 'web') { window.localStorage.removeItem(`moozy.local.${key}`); return; }
    const file = fileFor(key);
    if (file.exists) file.delete();
  },
};
export const durableStorage = createSnapshotStorage(rawStorage);
