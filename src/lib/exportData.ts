/**
 * 데이터 내보내기 — 서버에서 받은 기록을 실제 파일(.json/.csv)로 저장한 뒤
 * 시스템 공유 시트로 넘긴다(파일 앱 저장/메일 첨부/드라이브 업로드 등).
 *
 * 이전엔 JSON 을 텍스트로 Share.share 했으나, 기록이 많으면 텍스트가 비대해
 * 실질적 백업이 안 됐다. 이제 파일로 떨어뜨려 진짜 백업이 되게 한다.
 *
 * expo-file-system 19(SDK54)의 새 객체지향 API(File/Paths)를 사용한다.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import * as api from '../api/moozy';
import { API_V1 } from '../api/config';
import { getAccess } from '../api/tokenStore';

function todayStamp(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${m}${day}`;
}

/** JSON 백업 파일 생성 후 공유. 저장된 기록 수를 반환. */
export async function exportJsonFile(): Promise<number> {
  const data = await api.exportMoodsJson();
  const text = JSON.stringify(data, null, 2);
  const file = new File(Paths.cache, `moozy_backup_${todayStamp()}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await shareFile(file.uri, 'application/json');
  return data.exported_count;
}

/**
 * CSV 백업 — 서버의 CSV 엔드포인트에서 직접 파일로 다운로드해 공유.
 * (엑셀 호환 UTF-8 BOM 은 서버가 붙인다.)
 */
export async function exportCsvFile(): Promise<void> {
  const access = await getAccess();
  const dest = new File(Paths.cache, `moozy_backup_${todayStamp()}.csv`);
  if (dest.exists) dest.delete();
  const downloaded = await File.downloadFileAsync(
    `${API_V1}/export/?type=csv`,
    dest,
    { headers: access ? { Authorization: `Bearer ${access}` } : undefined },
  );
  await shareFile(downloaded.uri, 'text/csv');
}

async function shareFile(uri: string, mimeType: string) {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('이 기기에서는 공유 기능을 쓸 수 없어요.');
  }
  await Sharing.shareAsync(uri, {
    mimeType,
    dialogTitle: 'MOOZY 무드 백업',
    UTI:
      mimeType === 'application/json'
        ? 'public.json'
        : 'public.comma-separated-values-text',
  });
}
