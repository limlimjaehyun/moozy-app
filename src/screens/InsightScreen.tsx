/**
 * 인사이트 화면 — 주/월 최다·최소 감정, 패턴(비율·추세·스트릭), 요약 메시지.
 * 백엔드 GET /insights/ 응답을 그대로 시각화한다(웹과 동일 규칙).
 */
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { emotionImages } from '../assets';
import * as api from '../api/moozy';
import { colors } from '../theme';

const trendText: Record<string, string> = {
  up: '지난주보다 긍정적인 무드가 늘었어요 📈',
  down: '지난주보다 마음이 조금 무거웠던 한 주였어요',
  flat: '지난주와 비슷한 무드의 한 주였어요',
};

function PeriodCard({
  badge,
  period,
  emptyText,
}: {
  badge: string;
  period: api.Insight['week'];
  emptyText: string;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.badge}>{badge}</Text>
        <Text style={styles.cardSubtext}>
          {period.max_mood
            ? `'${period.max_mood_label}'을(를) 가장 많이 느꼈어요`
            : emptyText}
        </Text>
      </View>
      {period.max_mood && (
        <View style={styles.moodPair}>
          <View style={styles.moodChipSmall}>
            {period.min_mood && emotionImages[period.min_mood] && (
              <Image
                source={emotionImages[period.min_mood]}
                style={styles.chipImgSmall}
                resizeMode="contain"
              />
            )}
            <Text style={styles.moodChipSmallText}>
              {period.min_mood_label}
            </Text>
          </View>
          <View style={styles.moodChipBig}>
            {emotionImages[period.max_mood] && (
              <Image
                source={emotionImages[period.max_mood]}
                style={styles.chipImgBig}
                resizeMode="contain"
              />
            )}
            <Text style={styles.moodChipBigText}>{period.max_mood_label}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export default function InsightScreen() {
  const [insight, setInsight] = useState<api.Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    api
      .getInsights()
      .then(setInsight)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.coral} size="large" />
      </View>
    );
  }

  const stats = insight?.stats;
  const hasPattern =
    stats && (stats.streak > 0 || stats.month_positive_ratio != null);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 16 }]}
    >
      <Text style={styles.title}>무드 인사이트</Text>

      <PeriodCard
        badge="주간"
        period={insight!.week}
        emptyText="이번 주에는 아직 기록이 없어요"
      />
      <PeriodCard
        badge="월간"
        period={insight!.month}
        emptyText="이번 달에는 아직 기록이 없어요"
      />

      {hasPattern && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.badge}>패턴</Text>
          </View>
          <View style={styles.patternList}>
            {stats!.month_positive_ratio != null && (
              <Text style={styles.patternLine}>
                이번 달 긍정 비율 {stats!.month_positive_ratio}%
              </Text>
            )}
            {stats!.trend && trendText[stats!.trend] && (
              <Text style={styles.patternLine}>{trendText[stats!.trend]}</Text>
            )}
            {stats!.streak > 0 && (
              <Text style={styles.patternLine}>
                {stats!.streak}일 연속 기록 중이에요
              </Text>
            )}
          </View>
        </View>
      )}

      <View style={styles.summaryCard}>
        <Text style={styles.badge}>요약</Text>
        <Text style={styles.summaryText}>
          {insight?.summary_message ??
            '아직 통계를 낼 만큼의 기록이 없어요. 조금만 더 기록해볼까요?'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy },
  center: { justifyContent: 'center', alignItems: 'center' },
  content: { padding: 24, paddingBottom: 40 },
  title: {
    color: colors.coral,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 24,
  },
  card: {
    backgroundColor: 'rgba(255,244,241,0.1)',
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    color: colors.navyMid,
    backgroundColor: colors.cream,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 20,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  cardSubtext: {
    color: colors.textLight,
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  moodPair: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 18,
  },
  moodChipSmall: { alignItems: 'center' },
  chipImgSmall: { width: 50, height: 50, marginBottom: 4 },
  moodChipSmallText: { color: colors.textLight, fontWeight: '700', fontSize: 12 },
  moodChipBig: { alignItems: 'center' },
  chipImgBig: { width: 80, height: 80, marginBottom: 4 },
  moodChipBigText: { color: colors.textLight, fontWeight: '800', fontSize: 14 },
  patternList: { marginTop: 12, gap: 8 },
  patternLine: { color: colors.textLight, fontSize: 14, lineHeight: 22 },
  summaryCard: {
    backgroundColor: colors.cream,
    borderRadius: 24,
    padding: 20,
    marginTop: 4,
  },
  summaryText: {
    color: colors.navyMid,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
  },
});
