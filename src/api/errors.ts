/**
 * 요청 실패를 사용자 관점의 종류로 나누고 안내 문구를 만든다.
 * React Native 에 의존하지 않아 node 테스트로 검증한다(tests/errors.test.ts).
 *
 * 종류
 *  - offline     : 기기가 인터넷에 연결돼 있지 않음
 *  - unreachable : 연결은 있는데 서버에 닿지 못함(DNS·CORS·서버 다운 등, 브라우저는 구분해 주지 않는다)
 *  - timeout     : 정해진 시간 안에 응답이 없음(무료 서버가 잠에서 깨는 중일 수 있다)
 *  - auth        : 로그인 세션이 끝남(다시 로그인 필요)
 *  - throttled   : 요청이 너무 잦아 서버가 잠시 막음(429)
 *  - unavailable : 서버가 시작·점검 중(502·503·504)
 *  - server      : 그 밖의 서버 오류(5xx)
 *  - client      : 입력 등 요청 자체의 문제(4xx)
 */

export type ErrorKind =
  | 'offline'
  | 'unreachable'
  | 'timeout'
  | 'auth'
  | 'throttled'
  | 'unavailable'
  | 'server'
  | 'client';

/** client.ts 의 네트워크 실패(응답 자체가 없음). */
export class NetworkError extends Error {
  name = 'NetworkError';
  kind: 'offline' | 'unreachable' | 'timeout';
  constructor(kind: 'offline' | 'unreachable' | 'timeout', message?: string) {
    super(message ?? (kind === 'timeout' ? '응답 시간 초과' : '네트워크 연결 실패'));
    this.kind = kind;
  }
}

export type ErrorInfo = {
  kind: ErrorKind;
  status?: number;
  /** 429 일 때 서버가 알려준 대기 시간(초). 모르면 undefined. */
  retryAfterSec?: number;
  /** 같은 요청을 다시 시도하면 나아질 수 있는가. */
  retryable: boolean;
};

/** DRF 의 429 본문 detail("... available in 37 seconds." / "... 37초 ...")에서 대기 초를 읽는다. */
export function parseRetryAfter(data: unknown, header?: string | null): number | undefined {
  const fromHeader = header ? Number.parseInt(header, 10) : NaN;
  if (Number.isFinite(fromHeader) && fromHeader >= 0) return fromHeader;
  const detail = data && typeof data === 'object' ? (data as { detail?: unknown }).detail : data;
  if (typeof detail !== 'string') return undefined;
  const match = detail.match(/(\d+)\s*(?:seconds?|초)/i);
  return match ? Number.parseInt(match[1], 10) : undefined;
}

/** 실패를 종류로 나눈다. err 는 client.ts 의 NetworkError·ApiError·AuthError 또는 임의의 값. */
export function classifyError(err: unknown): ErrorInfo {
  const e = err as { name?: string; kind?: string; status?: number; data?: unknown; retryAfter?: string | null };
  if (e?.name === 'NetworkError') {
    const kind = (e.kind ?? 'unreachable') as 'offline' | 'unreachable' | 'timeout';
    return { kind, retryable: true };
  }
  if (e?.name === 'AuthError') return { kind: 'auth', status: 401, retryable: false };
  const status = typeof e?.status === 'number' ? e.status : undefined;
  if (status === undefined) return { kind: 'unreachable', retryable: true };
  if (status === 429) return { kind: 'throttled', status, retryAfterSec: parseRetryAfter(e.data, e.retryAfter), retryable: true };
  if (status === 502 || status === 503 || status === 504) return { kind: 'unavailable', status, retryable: true };
  if (status >= 500) return { kind: 'server', status, retryable: true };
  if (status === 401) return { kind: 'auth', status, retryable: false };
  return { kind: 'client', status, retryable: false };
}

/** 응답이 없거나 서버가 일시적으로 못 받는 경우(기기 기록으로 대신 보여줄 수 있는 실패). */
export function isTransientFailure(err: unknown): boolean {
  const { kind } = classifyError(err);
  return kind === 'offline' || kind === 'unreachable' || kind === 'timeout' || kind === 'unavailable' || kind === 'server' || kind === 'throttled';
}

function waitPhrase(sec?: number): string {
  if (sec === undefined) return '잠시 뒤';
  if (sec < 60) return `${Math.max(sec, 1)}초 뒤`;
  return `약 ${Math.ceil(sec / 60)}분 뒤`;
}

/**
 * 사용자에게 보여줄 문구. action 은 쓰지 않던 예전 호출과의 호환용이다(문장은 '다시 시도해주세요'로 통일).
 * client(4xx) 는 화면마다 이유가 달라 호출부가 따로 처리하는 것이 원칙이고, 여기서는 기본 문구만 준다.
 */
export function describeFailure(err: unknown, _action = '요청'): string {
  const info = classifyError(err);
  switch (info.kind) {
    case 'offline':
      return '인터넷에 연결되어 있지 않아요. 연결을 확인한 뒤 다시 시도해주세요.';
    case 'unreachable':
      return '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 잠시 뒤 다시 시도해주세요.';
    case 'timeout':
      return '서버 응답이 늦어요. 서버가 깨어나는 중일 수 있어요(최대 1분). 잠시 뒤 다시 시도해주세요.';
    case 'auth':
      return '로그인이 만료됐어요. 다시 로그인해주세요.';
    case 'throttled':
      return `요청이 너무 잦아 서버가 잠시 막았어요. ${waitPhrase(info.retryAfterSec)} 다시 시도해주세요.`;
    case 'unavailable':
      return '서버가 시작 중이거나 점검 중이에요. 1분쯤 뒤 다시 시도해주세요.';
    case 'server':
      return '서버에 문제가 생겼어요. 잠시 뒤 다시 시도해주세요.';
    default:
      return '요청을 처리하지 못했어요. 입력한 내용을 확인해주세요.';
  }
}

/** 로그인 실패 문구. 공개 요청의 401·400 은 '아이디·비밀번호 불일치'다. */
export function loginFailureMessage(err: unknown): string {
  const info = classifyError(err);
  if (info.kind === 'client' || (info.kind === 'auth' && (err as { name?: string })?.name !== 'AuthError')) {
    return '아이디(이메일) 또는 비밀번호가 맞지 않아요. 다시 확인해주세요.';
  }
  return describeFailure(err, '로그인');
}

export type FieldErrors = Partial<Record<string, string>>;

/** DRF 400 본문 {필드: [메시지]} 을 칸별 문구로 바꾼다. detail 은 '_form' 으로 둔다. */
export function fieldErrorsFrom(err: unknown, fields: string[]): FieldErrors {
  const data = (err as { data?: unknown })?.data;
  const out: FieldErrors = {};
  if (!data || typeof data !== 'object') return out;
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const text = Array.isArray(value) ? value.filter((x) => typeof x === 'string').join(' ') : typeof value === 'string' ? value : '';
    if (!text) continue;
    if (fields.includes(key)) out[key] = text;
    else out._form = out._form ? `${out._form} ${text}` : text;
  }
  return out;
}
