/**
 * 로그아웃 시 서버 refresh 토큰 폐기(패치 A). 순수 로직은 logoutCore.ts, 여기는 기기 저장소·fetch 연결만.
 * 폐기에 실패한 refresh 는 SecureStore 보류 목록에 두고 앱 시작·로그인 때 다시 시도한다.
 */
import { API_V1 } from '../api/config';
import { getAccess, getItem, getRefresh, removeItem, setItem } from '../api/tokenStore';
import { addPending, createRevoker, flushPending, parsePending } from './logoutCore';

const KEY_PENDING = 'moozy_revoke_pending';

const revoker = createRevoker({ apiV1: API_V1, fetch: (url, init) => fetch(url, init) });

async function savePending(list: string[]): Promise<void> {
  if (list.length) await setItem(KEY_PENDING, JSON.stringify(list));
  else await removeItem(KEY_PENDING);
}

/** 지금 기기에 있는 refresh 를 서버에서 폐기한다. 기기 토큰은 지우지 않는다(호출부가 지움). 던지지 않는다. */
export async function revokeCurrentSession(): Promise<void> {
  try {
    const [access, refresh] = [await getAccess(), await getRefresh()];
    const { result, retryWith } = await revoker.revoke(refresh, access);
    if (result === 'failed' && retryWith) {
      await savePending(addPending(parsePending(await getItem(KEY_PENDING)), retryWith));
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
        const list = parsePending(await getItem(KEY_PENDING));
        if (!list.length) return;
        const remaining = await flushPending(list, revoker.revoke);
        // 재시도하는 동안 새 로그아웃이 보류 목록에 추가한 항목은 잃지 않는다.
        const added = parsePending(await getItem(KEY_PENDING)).filter((x) => !list.includes(x));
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
