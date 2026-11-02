/**
 * 기록 입력 규칙(날짜·길이·서버 오류 문구). React Native 에 의존하지 않아 node 테스트로 검증한다.
 *
 * 서버 규칙(moozy/api/serializers.py MoodWriteSerializer)과 맞춘다.
 * - 날짜: 오늘 이후(미래)는 기록할 수 없다. 앱은 '기기 시간대의 오늘'을 기준으로 하고(기존 정책),
 *   서버는 Asia/Seoul 기준이다. 한국 밖 시간대에서 자정 근처라면 서버가 거절할 수 있고,
 *   그때는 서버 오류 문구를 그대로 보여준다.
 * - 길이: 메모 2,000자, 상황·시도 각 120자. 서버(Python len)는 유니코드 코드포인트 수로 센다.
 *   JS string.length 는 이모지를 2로 세므로, 화면 카운터와 검증 모두 코드포인트 수를 쓴다.
 * - 감정만 남기고 메모를 비워도 유효한 기록이다(서버 allow_blank). 본문은 필수가 아니다.
 */

export const MAX_NOTE = 2000;
export const MAX_CONTEXT = 120;

/** 기기 시간대 기준 YYYY-MM-DD. */
export function localYmd(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD 문자열끼리는 사전순 비교가 날짜 비교와 같다. */
export function isFutureDate(date: string, now: Date = new Date()): boolean {
  return date > localYmd(now);
}

/** 서버(Python len)와 같은 기준의 글자 수: 유니코드 코드포인트 수. 한글·줄바꿈은 1, 이모지는 보통 1(결합 이모지는 구성 수). */
export function charCount(value: string): number {
  let n = 0;
  for (const _ of value) n += 1;
  return n;
}

export type EntryInput = { date: string; note: string; situation?: string; coping_action?: string };
export type EntryErrors = Partial<Record<'date' | 'note' | 'situation' | 'coping_action', string>>;

/** 저장 전 검증. 입력을 고치거나 자르지 않고, 무엇을 고쳐야 하는지만 돌려준다. */
export function validateEntry(input: EntryInput, now: Date = new Date()): EntryErrors {
  const errors: EntryErrors = {};
  if (isFutureDate(input.date, now)) errors.date = '아직 오지 않은 날짜에는 기록할 수 없어요. 오늘이나 지난 날짜를 골라주세요.';
  const note = charCount(input.note.trim());
  if (note > MAX_NOTE) errors.note = `메모는 ${MAX_NOTE.toLocaleString()}자까지 저장할 수 있어요. 지금 ${note.toLocaleString()}자예요. ${(note - MAX_NOTE).toLocaleString()}자를 줄여주세요.`;
  for (const [key, label] of [['situation', '상황'], ['coping_action', '해본 행동']] as const) {
    const n = charCount((input[key] ?? '').trim());
    if (n > MAX_CONTEXT) errors[key] = `${label}은 ${MAX_CONTEXT}자까지 저장할 수 있어요. 지금 ${n}자예요.`;
  }
  return errors;
}

const FIELD_LABELS: Record<string, string> = {
  date: '날짜', note: '메모', emotion: '감정', situation: '상황', coping_action: '해본 행동', outcome: '결과',
};

/**
 * 서버 400 응답 본문을 사용자 문구로 바꾼다. DRF 는 {detail} 또는 {필드: [메시지]} 형태로 준다.
 * 알 수 없는 형태면 기본 문구를 쓴다.
 */
export function describeServerError(data: unknown, fallback = '서버가 기록을 저장하지 못했어요. 내용을 확인해주세요.'): string {
  if (!data || typeof data !== 'object') return fallback;
  const record = data as Record<string, unknown>;
  if (typeof record.detail === 'string' && record.detail) return record.detail;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    const messages = Array.isArray(value) ? value.filter((x) => typeof x === 'string') : typeof value === 'string' ? [value] : [];
    if (!messages.length || !FIELD_LABELS[key]) continue;
    parts.push(`${FIELD_LABELS[key]}: ${messages.join(' ')}`);
  }
  return parts.length ? parts.join('\n') : fallback;
}
