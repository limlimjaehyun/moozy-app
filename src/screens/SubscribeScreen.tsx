/**
 * MOOZY 프리미엄 구독 화면 — 혜택 소개 + 현재 상태 + 구독 버튼.
 * 결제 설정이 켜진 경우 웹 결제 페이지로 연결하고, 아직 준비 중이면
 * 서버에 출시 알림을 저장한다.
 */
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { confirmAction, notify } from '../lib/dialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_BASE } from '../api/config';
import { describeFailure } from '../api/errors';
import * as api from '../api/moozy';
import { subscriptionView } from '../lib/subscriptionView';
import { SLOW_SERVER_NOTICE, useSlowFlag } from '../lib/useSlowFlag';
import { colors } from '../theme';

const BENEFIT_ICONS = ['📊', '🔔', '☁️', '🎨'];

export default function SubscribeScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [sub, setSub] = useState<api.SubscriptionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 알림 신청·결제 열기·해지 중 하나가 진행 중이면 다른 버튼을 잠근다(중복 요청 방지).
  const [acting, setActing] = useState(false);
  const actingRef = useRef(false);
  const slow = useSlowFlag(loading);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSub(await api.getSubscription());
    } catch (e) {
      setError(describeFailure(e, '구독 정보 불러오기'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const view = subscriptionView({ loading, error, data: sub });

  const act = async (work: () => Promise<void>) => {
    if (actingRef.current) return;
    actingRef.current = true;
    setActing(true);
    try { await work(); } finally {
      actingRef.current = false;
      setActing(false);
    }
  };

  const onNotifyMe = () => act(async () => {
    try {
      setSub(await api.requestLaunchInterest(true));
      notify('알림 신청 완료', '프리미엄 결제가 열리면 알려드릴게요.');
    } catch (e) {
      notify('신청에 실패했어요', describeFailure(e, '신청'));
    }
  });

  const onStartPremium = () => act(async () => {
    if (view.kind !== 'available') return;
    try {
      await WebBrowser.openBrowserAsync(`${API_BASE}/billing/subscribe/`);
    } catch {
      notify('결제 페이지를 열 수 없어요', '잠시 후 다시 시도해주세요.');
      return;
    }
    // 결제 페이지에서 돌아온 뒤 서버의 최신 구독 상태를 반영한다.
    await load();
  });

  const onCancel = () => act(async () => {
    const ok = await confirmAction({
      title: '구독 해지',
      message: '현재 결제 기간이 끝날 때까지는 프리미엄을 사용할 수 있어요.',
      confirmText: '해지하기',
      destructive: true,
    });
    if (!ok) return;
    try {
      setSub(await api.cancelSubscription());
    } catch (e) {
      notify('해지에 실패했어요', describeFailure(e, '해지'));
    }
  });

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로 가기">
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
      >
        <Text style={styles.badge}>MOOZY PREMIUM</Text>
        <Text style={styles.title} accessibilityRole="header">무드를 더 깊이,{'\n'}더 편하게 기록해요</Text>

        {view.kind === 'loading' && (
          <View style={styles.stateBox} accessibilityLabel="구독 정보를 불러오는 중" aria-busy>
            <ActivityIndicator color={colors.coral} />
            <Text style={styles.stateText} accessibilityLiveRegion="polite">
              {slow ? SLOW_SERVER_NOTICE : '구독 정보를 불러오는 중이에요.'}
            </Text>
          </View>
        )}

        {view.kind === 'error' && (
          <View style={styles.stateBox}>
            <Text style={styles.error} accessibilityRole="alert">{view.message}</Text>
            <Text style={styles.stateText}>가격과 구독 상태는 서버에서 확인한 뒤에만 보여드려요.</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load} accessibilityRole="button" accessibilityLabel="구독 정보 다시 불러오기">
              <Text style={styles.retryText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        )}

        {(view.kind === 'active' || view.kind === 'cancelling') && (
          <View style={styles.activeCard}>
            <Text style={styles.activeText}>
              {view.kind === 'active' ? '프리미엄 이용 중 ✨' : '해지 예정 · 기간 끝까지 이용 가능'}
            </Text>
            {view.until && (
              <Text style={styles.activeSub}>
                {view.kind === 'active' ? `현재 결제 기간: ${view.until}까지` : `${view.until}까지 이용할 수 있고, 이후 갱신되지 않아요.`}
              </Text>
            )}
            {view.kind === 'active' && (
              <TouchableOpacity
                style={[styles.cancelBtn, acting && styles.disabled]}
                onPress={onCancel}
                disabled={acting}
                accessibilityRole="button"
                accessibilityState={{ disabled: acting }}
              >
                <Text style={styles.cancelText}>구독 해지</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* 혜택 목록(서버 응답의 상품 정보) */}
        {sub && (
          <View style={styles.benefits}>
            {(sub.product.features ?? []).map((feature, index) => (
              <View key={feature} style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>{BENEFIT_ICONS[index % BENEFIT_ICONS.length]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.benefitTitle}>{feature}</Text>
                  <Text style={styles.benefitDesc}>프리미엄 상품에 포함된 기능</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* 가격 안내 + 결제·출시 알림 (서버 응답을 받은 뒤, 프리미엄이 아닐 때만) */}
        {(view.kind === 'comingSoon' || view.kind === 'available') && (
          <>
            <View style={styles.priceCard}>
              <Text style={styles.comingSoon}>
                {view.kind === 'available' ? '프리미엄' : '출시 예정'}
              </Text>
              {view.price ? (
                <>
                  <Text style={styles.priceLabel}>{view.kind === 'available' ? '월 구독' : '예상 가격 · 월 구독 (출시 때 바뀔 수 있어요)'}</Text>
                  <Text style={styles.price}>{view.price}<Text style={styles.priceUnit}> /월</Text></Text>
                </>
              ) : (
                <Text style={styles.priceLabel}>가격은 출시 때 안내해드려요</Text>
              )}
              <Text style={styles.priceHint}>
                {view.kind === 'available'
                  ? '결제 페이지에서 카드를 등록하면 바로 시작할 수 있어요'
                  : '결제 기능은 아직 준비 중이에요'}
              </Text>
            </View>
            {view.kind === 'available' ? (
              <TouchableOpacity
                style={[styles.payBtn, acting && styles.disabled]}
                onPress={onStartPremium}
                disabled={acting}
                accessibilityRole="button"
                accessibilityState={{ disabled: acting, busy: acting }}
              >
                <Text style={styles.payText}>프리미엄 시작하기</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.notifyBtn, (view.launchInterest || acting) && styles.notifyBtnDone]}
                onPress={onNotifyMe}
                disabled={view.launchInterest || acting}
                accessibilityRole="button"
                accessibilityState={{ disabled: view.launchInterest || acting, checked: view.launchInterest }}
              >
                <Text style={styles.notifyText}>
                  {view.launchInterest ? '알림 신청됨 ✓' : '출시되면 알려주세요'}
                </Text>
              </TouchableOpacity>
            )}
            <Text style={styles.notice}>
              {view.kind === 'available'
                ? '결제 페이지에서 로그인 후 결제를 진행합니다.'
                : '지금은 모든 기능을 무료로 쓸 수 있어요.'}
            </Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy, paddingHorizontal: 25 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.textGray, fontSize: 16, fontWeight: '600' },
  badge: {
    color: colors.coral,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 8,
  },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', lineHeight: 35, marginTop: 10 },
  activeCard: {
    backgroundColor: 'rgba(238,143,120,0.2)',
    borderRadius: 18,
    padding: 18,
    marginTop: 20,
    borderWidth: 1,
    borderColor: colors.coral,
  },
  activeText: { color: colors.coral, fontSize: 18, fontWeight: '800' },
  activeSub: { color: colors.textGray, fontSize: 13, marginTop: 6 },
  cancelBtn: { marginTop: 14, alignSelf: 'flex-start', borderWidth: 1, borderColor: colors.textGray, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 8 },
  cancelText: { color: colors.textGray, fontSize: 13, fontWeight: '700' },
  error: { color: '#FFB7A6', fontSize: 14, textAlign: 'center', lineHeight: 20 },
  stateBox: { marginTop: 22, alignItems: 'center', gap: 10 },
  stateText: { color: colors.textGray, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  retryBtn: { marginTop: 4, borderWidth: 1.5, borderColor: colors.coral, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 10 },
  retryText: { color: colors.coral, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.55 },
  benefits: { marginTop: 28, gap: 18 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  benefitIcon: { fontSize: 26 },
  benefitTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  benefitDesc: { color: colors.textGray, fontSize: 13, marginTop: 2 },
  priceCard: {
    backgroundColor: 'rgba(255,244,241,0.1)',
    borderRadius: 20,
    padding: 22,
    marginTop: 30,
    alignItems: 'center',
  },
  comingSoon: {
    color: colors.coral,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  priceLabel: { color: colors.textGray, fontSize: 14 },
  price: { color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 6, opacity: 0.85 },
  priceUnit: { fontSize: 16, fontWeight: '600', color: colors.textGray },
  priceHint: { color: colors.textGray, fontSize: 12, marginTop: 6 },
  // 낚시 방지: 코랄 채움(구매)이 아니라 테두리 버튼(알림 신청).
  notifyBtn: {
    borderWidth: 1.5,
    borderColor: colors.coral,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  notifyBtnDone: { borderColor: colors.textGray, opacity: 0.7 },
  notifyText: { color: colors.coral, fontSize: 17, fontWeight: '700' },
  payBtn: {
    backgroundColor: colors.coral,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 18,
  },
  payText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  notice: { color: colors.textGray, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
