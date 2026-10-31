/**
 * 로그아웃 시 서버 refresh 토큰 폐기(패치 A). 순수 로직은 logoutCore.ts, 여기는 기기 저장소·fetch 연결만.
 * 폐기에 실패한 refresh 는 SecureStore 보류 목록에 두고 앱 시작·로그인 때 다시 시도한다.
 * 보류 목록의 안전 규칙(계정 표시·만료·재시도 한도·현재 세션 보호)은 logoutCore.ts 참고.
 */
import { API_V1 } from '../api/config';
import { getAccess, getItem, getRefresh, removeItem, setItem } from '../api/tokenStore';
import { addPending, createRevoker, flushPending, newPending, parsePending, prunePending, type PendingEntry } from './logoutCore';

const KEY_PENDING = 'moozy_revoke_pending';

const revoker = createRevoker({ apiV1: API_V1, fetch: (url, init) => fetch(url, init) });

async function readPending(): Promise<PendingEntry[]> {
  try {
    return parsePending(await getItem(KEY_PENDING), Date.now());
  } catch {
    return []; // 기기 저장소를 읽지 못하면 보류 목록 없이 진행한다.
  }
}

async function savePending(list: PendingEntry[]): Promise<void> {
  try {
    if (list.length) await setItem(KEY_PENDING, JSON.stringify(list));
    else await removeItem(KEY_PENDING);
  } catch {
    // 저장 실패: 해당 refresh 는 서버 만료(최대 30일)까지 남는다. 로그아웃·로그인은 막지 않는다.
  }
}

/** 지금 기기에 있는 refresh 를 서버에서 폐기한다. 기기 토큰은 지우지 않는다(호출부가 지움). 던지지 않는다. */
export async function revokeCurrentSession(): Promise<void> {
  try {
    const [access, refresh] = [await getAccess(), await getRefresh()];
    const { result, retryWith } = await revoker.revoke(refresh, access);
    if (result === 'failed' && retryWith) {
      const now = Date.now();
      await savePending(addPending(prunePending(await readPending(), now), newPending(retryWith, now)));
    }
  } catch {
    // 기기 저장소 오류여도 로그아웃은 계속한다.
  }
}

let flushing: Promise<void> | null = null;
/** 이전 로그아웃에서 폐기하지 못한 refresh 를 다시 폐기한다. 던지지 않는다. */
export function flushPendingRevocations(): Promise<void> {
  if (!flushing) {
    flushing = (async () => {
      try {
        const list = await readPending();
        if (!list.length) return;
        const currentRefresh = await getRefresh().catch(() => null);
        const remaining = await flushPending(list, revoker.revoke, { now: Date.now(), currentRefresh });
        // 재시도하는 동안 새 로그아웃이 보류 목록에 추가한 항목은 잃지 않는다.
        const before = new Set(list.map((x) => x.r));
        const added = (await readPending()).filter((x) => !before.has(x.r));
        await savePending(added.reduce(addPending, remaining));
      } catch {
        // 다음 기회에 다시 시도한다.
      }
    })().finally(() => {
      flushing = null;
    });
  }
  return flushing;
}
