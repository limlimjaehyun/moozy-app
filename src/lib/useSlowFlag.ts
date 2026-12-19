import { useEffect, useState } from 'react';

/** active 가 ms 이상 이어지면 true. 요청이 오래 걸릴 때 '서버를 깨우는 중' 안내를 띄우는 데 쓴다. */
export function useSlowFlag(active: boolean, ms = 6_000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return slow;
}

export const SLOW_SERVER_NOTICE = '서버 응답을 기다리는 중이에요. 오랜만에 접속하면 서버가 깨어나는 데 최대 1분쯤 걸려요.';
