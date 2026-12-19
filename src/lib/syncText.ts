/**
 * 기기에 저장됐지만 서버에 아직 없는 기록의 상태 문구. React Native 에 의존하지 않는다.
 * '기기에 보관됨'과 '서버 반영 완료'를 구분해, 사용자가 기록이 안전한지와 다음에 무슨 일이 생기는지 알 수 있게 한다.
 */
import type { SyncState } from './offlineCore';

export function pendingSyncText(state: Pick<SyncState, 'syncing' | 'offline' | 'authRequired' | 'lastFailure'>): string {
  if (state.authRequired) return '이 기기에 저장됨 · 로그인이 만료돼 아직 못 보냈어요. 다시 로그인하면 이어서 보내요.';
  if (state.syncing) return '이 기기에 저장됨 · 서버로 보내는 중…';
  switch (state.lastFailure) {
    case 'offline':
      return '이 기기에 저장됨 · 인터넷에 연결되면 자동으로 서버에 보내요.';
    case 'timeout':
    case 'unavailable':
      return '이 기기에 저장됨 · 서버가 응답하지 않아 잠시 뒤 자동으로 다시 보내요.';
    case 'throttled':
      return '이 기기에 저장됨 · 요청이 많아 잠시 뒤 자동으로 다시 보내요.';
    case 'unreachable':
    case 'server':
      return '이 기기에 저장됨 · 서버에 보내지 못해 잠시 뒤 자동으로 다시 보내요.';
    default:
      return '이 기기에 저장됨 · 서버 전송 대기 중';
  }
}
