/**
 * MOOZY 프리미엄 구독 화면 — 혜택 소개 + 현재 상태 + 구독 버튼.
 * 결제 설정이 켜진 경우 웹 결제 페이지로 연결하고, 아직 준비 중이면
 * 서버에 출시 알림을 저장한다.
 */
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { API_BASE } from '../api/config';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

const BENEFIT_ICONS = ['📊', '🔔', '☁️', '🎨'];

export default function SubscribeScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [sub, setSub] = useState<api.SubscriptionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notifyRequested, setNotifyRequested] = useState(false);

  useEffect(() => {
    api.getSubscription()
      .then((data) => {
        setSub(data);
        setNotifyRequested(data.launch_interest);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const isPremium = sub?.is_premium ?? user?.is_premium ?? false;

  const onNotifyMe = async () => {
    try {
      const data = await api.requestLaunchInterest(true);
      setSub(data);
      setNotifyRequested(true);
      Alert.alert('알림 신청 완료', '프리미엄 결제가 열리면 알려드릴게요.');
    } catch {
      Alert.alert('신청에 실패했어요', '잠시 후 다시 시도해주세요.');
    }
  };

  const onStartPremium = async () => {
    if (!sub?.product.payments_enabled) return;
    try {
      await WebBrowser.openBrowserAsync(`${API_BASE}/billing/subscribe/`);
      // 결제 페이지에서 돌아온 뒤 서버의 최신 구독 상태를 반영한다.
      setSub(await api.getSubscription());
    } catch {
      Alert.alert('결제 페이지를 열 수 없어요', '잠시 후 다시 시도해주세요.');
    }
  };

  const onCancel = () => {
    Alert.alert('구독 해지', '현재 결제 기간이 끝날 때까지는 프리미엄을 사용할 수 있어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '해지하기',
        style: 'destructive',
        onPress: async () => {
          try {
            setSub(await api.cancelSubscription());
          } catch {
            Alert.alert('해지에 실패했어요', '잠시 후 다시 시도해주세요.');
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
      >
        <Text style={styles.badge}>MOOZY PREMIUM</Text>
        <Text style={styles.title}>무드를 더 깊이,{'\n'}더 편하게 기록해요</Text>

        {loading ? (
          <ActivityIndicator color={colors.coral} style={{ marginTop: 20 }} />
        ) : error ? (
          <Text style={styles.error}>구독 정보를 불러오지 못했어요. 다시 시도해주세요.</Text>
        ) : isPremium ? (
          <View style={styles.activeCard}>
            <Text style={styles.activeText}>프리미엄 이용 중 ✨</Text>
            {sub?.current_period_end && (
              <Text style={styles.activeSub}>
                {sub.current_period_end.slice(0, 10)}까지
              </Text>
            )}
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
              <Text style={styles.cancelText}>구독 해지</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* 혜택 목록 */}
        <View style={styles.benefits}>
          {(sub?.product.features ?? []).map((feature, index) => (
            <View key={feature} style={styles.benefitRow}>
              <Text style={styles.benefitIcon}>{BENEFIT_ICONS[index % BENEFIT_ICONS.length]}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.benefitTitle}>{feature}</Text>
                <Text style={styles.benefitDesc}>프리미엄 상품에 포함된 기능</Text>
              </View>
            </View>
          ))}
        </View>

        {/* 가격 안내 + 출시 알림 신청 (프리미엄이 아닐 때만) */}
        {!isPremium && (
          <>
            <View style={styles.priceCard}>
              <Text style={styles.comingSoon}>
                {sub?.product.payments_enabled ? '프리미엄' : '출시 예정'}
              </Text>
              <Text style={styles.priceLabel}>예상 가격 · 월 구독</Text>
              <Text style={styles.price}>₩{(sub?.product.price ?? 1900).toLocaleString()}<Text style={styles.priceUnit}> /월</Text></Text>
              <Text style={styles.priceHint}>
                {sub?.product.payments_enabled
                  ? '결제 페이지에서 카드를 등록하면 바로 시작할 수 있어요'
                  : '결제 기능은 아직 준비 중이에요'}
              </Text>
            </View>
            {sub?.product.payments_enabled ? (
              <TouchableOpacity style={styles.payBtn} onPress={onStartPremium}>
                <Text style={styles.payText}>프리미엄 시작하기</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.notifyBtn, notifyRequested && styles.notifyBtnDone]}
                onPress={onNotifyMe}
                disabled={notifyRequested}
              >
                <Text style={styles.notifyText}>
                  {notifyRequested ? '알림 신청됨 ✓' : '출시되면 알려주세요'}
                </Text>
              </TouchableOpacity>
            )}
            <Text style={styles.notice}>
              {sub?.product.payments_enabled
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
  error: { color: '#FFB7A6', fontSize: 13, marginTop: 18, textAlign: 'center' },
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
