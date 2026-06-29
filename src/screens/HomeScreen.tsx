/**
 * 홈 화면 — 로그인 직후 진입.
 * API 연동이 실제로 되는지 확인하는 화면: 내 정보 + 최근 무드 목록 + 인사이트 요약.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { characterImage, emotionImages } from '../assets';
import { useAuth } from '../auth/AuthContext';
import * as api from '../api/moozy';
import { useNav } from '../nav/Navigator';
import { bgGradient, colors } from '../theme';

function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export default function HomeScreen() {
  const { user, signOut } = useAuth();
  const { navigate } = useNav();
  const insets = useSafeAreaInsets();
  const [moods, setMoods] = useState<api.Mood[]>([]);
  const [insight, setInsight] = useState<api.Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [m, ins] = await Promise.all([api.listMoods(), api.getInsights()]);
    setMoods(m);
    setInsight(ins);
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.coral} size="large" />
      </View>
    );
  }

  // 가장 최근 무드의 캐릭터(없으면 기본 캐릭터)
  const latest = moods[0];
  const heroImage =
    latest && emotionImages[latest.emotion]
      ? emotionImages[latest.emotion]
      : characterImage;

  return (
    <View style={styles.root}>
      {/* 그라데이션을 화면 전체에 깔고, 그 위에 투명 ScrollView를 올린다.
          (ScrollView 가 그라데이션을 덮어 하단이 남색으로 비치던 문제 방지) */}
      <LinearGradient
        colors={bgGradient.colors}
        locations={bgGradient.locations}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.coral} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.greeting}>{user?.nickname ?? '○○○'}님</Text>
          <TouchableOpacity onPress={signOut}>
            <Text style={styles.logout}>로그아웃</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.subtitle}>오늘은 어떤 무드의 하루였나요?</Text>

        {/* 캐릭터 */}
        <View style={styles.heroWrap}>
          <Image source={heroImage} style={styles.hero} resizeMode="contain" />
        </View>

        {/* 일기쓰기 버튼 */}
        <TouchableOpacity
          style={styles.writeButton}
          onPress={() => navigate({ name: 'selectEmotion', date: todayISO() })}
        >
          <Text style={styles.writeButtonText}>오늘의 무드 기록하기</Text>
        </TouchableOpacity>

        {/* 인사이트 요약 */}
      {insight?.summary_message && (
        <View style={styles.card}>
          <Text style={styles.cardBadge}>요약</Text>
          <Text style={styles.cardText}>{insight.summary_message}</Text>
        </View>
      )}

      {/* 패턴 통계 */}
      {insight && insight.stats.streak > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardBadge}>패턴</Text>
          {insight.stats.month_positive_ratio != null && (
            <Text style={styles.cardText}>
              이번 달 긍정 비율 {insight.stats.month_positive_ratio}%
            </Text>
          )}
          <Text style={styles.cardText}>
            {insight.stats.streak}일 연속 기록 중이에요
          </Text>
        </View>
      )}

      {/* 최근 무드 목록 */}
      <Text style={styles.sectionTitle}>최근 기록</Text>
      {moods.length === 0 ? (
        <Text style={styles.empty}>아직 기록이 없어요. 첫 무드를 기록해볼까요?</Text>
      ) : (
        moods.slice(0, 10).map((m) => (
          <TouchableOpacity
            key={m.date}
            style={styles.moodRow}
            onPress={() =>
              navigate({
                name: 'writeNote',
                emotion: m.emotion,
                date: m.date,
                initialNote: m.note,
              })
            }
          >
            <Image
              source={emotionImages[m.emotion] ?? characterImage}
              style={styles.moodIcon}
              resizeMode="contain"
            />
            <View style={styles.moodBody}>
              <Text style={styles.moodDate}>
                {m.date} · {m.emotion_label}
              </Text>
              <Text style={styles.moodNote} numberOfLines={1}>
                {m.note}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        ))
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  container: { flex: 1, backgroundColor: colors.navy },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { padding: 24, paddingBottom: 48 },
  heroWrap: { alignItems: 'center', marginVertical: 24 },
  hero: { width: 200, height: 200 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: { color: colors.coral, fontSize: 24, fontWeight: '800' },
  logout: { color: colors.textGray, fontSize: 13 },
  subtitle: { color: colors.textGray, fontSize: 15, marginTop: 6, marginBottom: 20 },
  writeButton: {
    backgroundColor: colors.coral,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  writeButtonText: { color: colors.white, fontSize: 17, fontWeight: '700' },
  card: {
    backgroundColor: 'rgba(255,244,241,0.1)',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  cardBadge: {
    color: colors.navyMid,
    backgroundColor: colors.cream,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 20,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
    marginBottom: 10,
  },
  cardText: { color: colors.textLight, fontSize: 14, lineHeight: 22 },
  sectionTitle: {
    color: colors.coral,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 12,
  },
  empty: { color: colors.textGray, fontSize: 14 },
  moodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,244,241,0.08)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  moodIcon: { width: 40, height: 40 },
  moodBody: { flex: 1, marginLeft: 12 },
  moodDate: { color: colors.textGray, fontSize: 12 },
  moodNote: { color: colors.white, fontSize: 14, marginTop: 2 },
  chevron: { color: colors.textGray, fontSize: 22, marginLeft: 8 },
});
