/**
 * 구독 화면 상태. 서버 응답(GET /subscription/)만으로 정한다. React Native 에 의존하지 않는다.
 *
 * 원칙
 *  - 응답이 오기 전·실패했을 때는 가격과 구매·알림 버튼을 보이지 않는다(기본값을 확정 가격처럼 보이지 않기).
 *  - 가격은 서버가 준 값만 쓴다. 숫자가 아니면 가격 줄을 숨긴다.
 *  - 해지 예정(status 'cancelled' + 아직 기간 남음)은 '이용 중'과 구분하고 해지 버튼을 다시 보이지 않는다.
 */
import type { SubscriptionPayload } from '../api/moozy';

export type SubscriptionView =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'active'; until: string | null }
  | { kind: 'cancelling'; until: string | null }
  | { kind: 'comingSoon'; price: string | null; launchInterest: boolean }
  | { kind: 'available'; price: string | null };

/** 서버 가격을 '₩1,900' 처럼. 숫자가 아니면 null(가격을 보여주지 않는다). */
export function formatPrice(price: unknown, currency: unknown = 'KRW'): string | null {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return null;
  const digits = Math.round(price).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return currency === 'KRW' || currency === undefined ? `₩${digits}` : `${digits} ${String(currency)}`;
}

export function subscriptionView(
  state: { loading: boolean; error: string | null; data: SubscriptionPayload | null },
): SubscriptionView {
  if (state.loading && !state.data) return { kind: 'loading' };
  if (!state.data) return { kind: 'error', message: state.error ?? '구독 정보를 불러오지 못했어요.' };
  const sub = state.data;
  const until = sub.current_period_end ? sub.current_period_end.slice(0, 10) : null;
  if (sub.is_premium) {
    return sub.status === 'cancelled' ? { kind: 'cancelling', until } : { kind: 'active', until };
  }
  const price = formatPrice(sub.product?.price, sub.product?.currency);
  if (sub.product?.payments_enabled) return { kind: 'available', price };
  return { kind: 'comingSoon', price, launchInterest: !!sub.launch_interest };
}
