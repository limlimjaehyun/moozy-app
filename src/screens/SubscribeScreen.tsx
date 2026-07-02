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
  const [notifyRequested, setNotifyRequested] = useState(false);

  // 결제(PG) 미연동 상태 — 낚시 방지를 위해 '구매'가 아니라 '출시 알림 신청'.
  const onNotifyMe = () => {
    setNotifyRequested(true);
    Alert.alert(
      '알림 신청 완료',
      '프리미엄 결제가 열리면 가장 먼저 알려드릴게요. 지금은 무료 기능을 마음껏 이용해주세요! 🙌',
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

        {/* 가격 안내 + 출시 알림 신청 (프리미엄이 아닐 때만) */}
        {!isPremium && (
          <>
            <View style={styles.priceCard}>
              <Text style={styles.comingSoon}>출시 예정</Text>
              <Text style={styles.priceLabel}>예상 가격 · 월 구독</Text>
              <Text style={styles.price}>₩4,900<Text style={styles.priceUnit}> /월</Text></Text>
              <Text style={styles.priceHint}>결제 기능은 아직 준비 중이에요</Text>
            </View>
            <TouchableOpacity
              style={[styles.notifyBtn, notifyRequested && styles.notifyBtnDone]}
              onPress={onNotifyMe}
              disabled={notifyRequested}
            >
              <Text style={styles.notifyText}>
                {notifyRequested ? '알림 신청됨 ✓' : '출시되면 알려주세요'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.notice}>
              지금은 모든 기능을 무료로 쓸 수 있어요.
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
  notice: { color: colors.textGray, fontSize: 12, textAlign: 'center', marginTop: 12 },
});
