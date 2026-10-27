/**
 * 세션 검사가 붙은 조회 경로(순수 로직, 플랫폼 의존 없음).
 *
 * listMoods/getMood/getInsights 는 서버 응답을 기기 저장소에 병합하고, 네트워크가 없으면
 * 기기 기록으로 대체한다. 요청을 시작한 계정·세대(SessionToken)를 응답 병합 전에 다시 확인해
 * A 계정 요청 중 B 로 전환·로그아웃·재로그인한 경우 늦은 응답이 다른 계정에 저장·표시되지 않게 한다.
 */
import type { Mood } from '../api/moozy';
import type { LocalMood, OfflineRepository, SessionToken } from './offlineCore';

export class SessionChangedError extends Error {
  constructor() { super('요청 중 계정이 바뀌어 결과를 적용하지 않았어요.'); this.name = 'SessionChangedError'; }
}
export class NotFoundLocallyError extends Error {
  status = 404;
  constructor() { super('해당 날짜의 기록이 없습니다.'); this.name = 'NotFoundLocallyError'; }
}

export type MoodFilter = { year?: number; month?: number; q?: string; emotion?: string };

export function createOfflineReads(repo: OfflineRepository) {
  const guard = (token: SessionToken) => { if (!repo.isSession(token)) throw new SessionChangedError(); };

  return {
    async listMoods(filter: MoodFilter, fetchServer: () => Promise<Mood[]>, isNetworkFailure: (e: unknown) => boolean): Promise<Mood[]> {
      const token = repo.session();
      if (token.account === null) return fetchServer();
      const isFullRange = !filter.q && !filter.emotion;
      const rangeKey = `${filter.year ?? '*'}-${filter.month ?? '*'}`;
      try {
        const moods = await fetchServer();
        guard(token);
        // 검색/감정 필터 결과는 부분 집합이라 서버 삭제의 근거로 쓰지 않는다.
        repo.mergeServer(moods, isFullRange ? { key: rangeKey, year: filter.year, month: filter.month } : undefined);
      } catch (error) {
        if (error instanceof SessionChangedError) throw error;
        guard(token);
        // 네트워크가 없으면 이 기기에 보관된 기록(대기 중인 수정 포함)을 보여준다.
        const hasLocal = repo.hasRange(rangeKey) || repo.hasRange('*-*') || repo.listMoods(filter).length > 0;
        if (!isNetworkFailure(error) || !hasLocal) throw error;
      }
      return repo.listMoods(filter);
    },

    async getMood(date: string, fetchServer: () => Promise<Mood>, isNetworkFailure: (e: unknown) => boolean): Promise<LocalMood> {
      const token = repo.session();
      if (token.account === null) return fetchServer();
      try {
        const mood = await fetchServer();
        guard(token);
        repo.mergeServer([mood]);
      } catch (error) {
        if (error instanceof SessionChangedError) throw error;
        guard(token);
        if (!(isNetworkFailure(error) && repo.getMood(date))) throw error;
      }
      const local = repo.getMood(date);
      if (!local) throw new NotFoundLocallyError();
      return local;
    },

    async getInsights<T>(fetchServer: () => Promise<T>, isNetworkFailure: (e: unknown) => boolean): Promise<T> {
      const token = repo.session();
      if (token.account === null) return fetchServer();
      try {
        const insight = await fetchServer();
        guard(token);
        try { repo.cacheInsights(insight); } catch { /* 캐시 실패는 조회를 막지 않는다 */ }
        return insight;
      } catch (error) {
        if (error instanceof SessionChangedError) throw error;
        guard(token);
        // 네트워크가 없으면 마지막으로 받은 분석을 보여준다(대기 중인 기록은 반영되지 않음).
        const cached = isNetworkFailure(error) ? repo.readInsights<T>() : null;
        if (!cached) throw error;
        return cached;
      }
    },
  };
}
