/**
 * MOOZY 프리미엄 구독 화면 — 혜택 소개 + 현재 상태 + 구독 버튼.
 * 실제 결제(PG) 연동은 결제사 키가 준비되면 붙인다. 지금은 백엔드가
 * '준비 중(503)'을 반환하므로, 버튼을 누르면 안내만 표시한다(구조는 완성).
 */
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

import { apiFetch } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

type SubStatus = {
  status: string;
  is_premium: boolean;
  current_period_end: string | null;
};

const BENEFITS = [
  { icon: '📊', title: '상세 인사이트', desc: '월별 감정 추이·패턴 분석을 더 깊게' },
  { icon: '🔔', title: '맞춤 리마인더', desc: '원하는 시간에 기록 알림' },
  { icon: '☁️', title: '데이터 백업', desc: '기록을 안전하게 내보내고 보관' },
  { icon: '🎨', title: '테마 & 폰트', desc: '다크모드와 감성 폰트 커스터마이즈' },
];

export default function SubscribeScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [sub, setSub] = useState<SubStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<SubStatus>('/subscription/')
      .then(setSub)
      .catch(() => setSub(null))
      .finally(() => setLoading(false));
  }, []);

  const isPremium = sub?.is_premium ?? user?.is_premium ?? false;

  const onSubscribe = () => {
    // 실 PG 연동 자리: register_billing_key → 결제 승인 흐름.
    Alert.alert(
      'MOOZY 프리미엄',
      '결제 기능은 곧 열려요! 준비가 되면 알려드릴게요. 🙌',
    );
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
        ) : isPremium ? (
          <View style={styles.activeCard}>
            <Text style={styles.activeText}>프리미엄 이용 중 ✨</Text>
            {sub?.current_period_end && (
              <Text style={styles.activeSub}>
                {sub.current_period_end.slice(0, 10)}까지
              </Text>
            )}
          </View>
        ) : null}

        {/* 혜택 목록 */}
        <View style={styles.benefits}>
          {BENEFITS.map((b) => (
            <View key={b.title} style={styles.benefitRow}>
              <Text style={styles.benefitIcon}>{b.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.benefitTitle}>{b.title}</Text>
                <Text style={styles.benefitDesc}>{b.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* 가격/구독 버튼 (프리미엄이 아닐 때만) */}
        {!isPremium && (
          <>
            <View style={styles.priceCard}>
              <Text style={styles.priceLabel}>월 구독</Text>
              <Text style={styles.price}>₩4,900<Text style={styles.priceUnit}> /월</Text></Text>
              <Text style={styles.priceHint}>언제든 해지할 수 있어요</Text>
            </View>
            <TouchableOpacity style={styles.subscribeBtn} onPress={onSubscribe}>
              <Text style={styles.subscribeText}>프리미엄 시작하기</Text>
            </TouchableOpacity>
            <Text style={styles.notice}>* 결제 기능 오픈 예정</Text>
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
  priceLabel: { color: colors.textGray, fontSize: 14 },
  price: { color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 6 },
  priceUnit: { fontSize: 16, fontWeight: '600', color: colors.textGray },
  priceHint: { color: colors.textGray, fontSize: 12, marginTop: 6 },
  subscribeBtn: {
    backgroundColor: colors.coral,
    borderRadius: 18,
    paddingVertical: 17,
    alignItems: 'center',
    marginTop: 18,
  },
  subscribeText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  notice: { color: colors.textGray, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
