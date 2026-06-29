/**
 * 인사이트 화면 — 웹(insight.html + insight.css)을 그대로 재현.
 * 그라데이션 배경 + 상단 문구 + 주간/월간 슬라이더 카드 + 패턴 카드 + 요약 카드.
 * 카드는 반투명 크림, 배지는 흰 pill(네이비 테두리), 부제는 우측정렬.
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
import { LinearGradient } from 'expo-linear-gradient';

import { emotionImages, ui } from '../assets';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { bgGradient, colors } from '../theme';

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
            ? `'${period.max_mood_label}'을 가장 많이 느끼셨어요`
            : emptyText}
        </Text>
      </View>
      {period.max_mood && (
        <View style={styles.slider}>
          {/* 슬라이더 바 위에 작은(적게,15%) + 큰(많이,75%) 아이콘 */}
          <Image source={ui.sliderBar} style={styles.sliderBar} resizeMode="stretch" />
          {period.min_mood && emotionImages[period.min_mood] && (
            <Image
              source={emotionImages[period.min_mood]}
              style={[styles.sliderIconSmall, { left: '15%' }]}
              resizeMode="cover"
            />
          )}
          <Image
            source={emotionImages[period.max_mood]}
            style={[styles.sliderIconBig, { left: '75%' }]}
            resizeMode="cover"
          />
        </View>
      )}
    </View>
  );
}

export default function InsightScreen() {
  const [insight, setInsight] = useState<api.Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const displayName = user?.nickname || user?.username || '○○○';

  useEffect(() => {
    api
      .getInsights()
      .then(setInsight)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <View style={styles.root}>
        <LinearGradient
          colors={bgGradient.colors}
          locations={bgGradient.locations}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.center}>
          <ActivityIndicator color={colors.coral} size="large" />
        </View>
      </View>
    );
  }

  const stats = insight?.stats;
  const hasPattern =
    stats && (stats.streak > 0 || stats.month_positive_ratio != null);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={bgGradient.colors}
        locations={bgGradient.locations}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 15 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* 웹 .top */}
        <Text style={styles.top}>
          {displayName}님의 무드 인사이트를{'\n'}MOOZY가 정리했어요.
        </Text>

        <PeriodCard badge="주간" period={insight!.week} emptyText="이번 주에는 아직 기록이 없어요" />
        <PeriodCard badge="월간" period={insight!.month} emptyText="이번 달에는 아직 기록이 없어요" />

        {hasPattern && (
          <View style={[styles.card, styles.statCard]}>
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
                <Text style={styles.patternLine}>{stats!.streak}일 연속 기록 중이에요</Text>
              )}
            </View>
          </View>
        )}

        {/* 요약 카드 (흰 박스) */}
        <View style={styles.summaryCard}>
          <Text style={styles.badge}>요약</Text>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryText}>
              {insight?.summary_message ??
                '아직 통계를 낼 만큼의 기록이 없어요. 조금만 더 기록해볼까요?'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  // 웹 .phone padding 좌우 25
  content: { paddingHorizontal: 25, paddingBottom: 40 },
  // 웹 .top: 코랄 18px 700
  top: {
    color: colors.coral,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 25,
    marginBottom: 35,
  },
  // 웹 .insight-card: rgba(255,244,241,0.6) radius24
  card: {
    backgroundColor: 'rgba(255,244,241,0.6)',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginBottom: 20,
    overflow: 'hidden',
  },
  statCard: {},
  // 웹 .card-header: gap 12
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // 웹 .badge: 흰 배경 + 네이비 테두리 pill
  badge: {
    color: colors.navyMid,
    backgroundColor: colors.cream,
    borderWidth: 1.5,
    borderColor: colors.navyMid,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 35,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
    minWidth: 56,
    textAlign: 'center',
  },
  // 웹 .card-subtext: 흰글씨, 우측정렬
  cardSubtext: {
    color: colors.textLight,
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
    textAlign: 'right',
  },
  // 웹 .mood-slider: height 80
  slider: { height: 80, marginTop: 4, justifyContent: 'center' },
  // 웹 .mood-track: height 20, 가운데
  sliderBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 20,
    marginTop: -10,
  },
  // 웹 .mood-icon-small: 48
  sliderIconSmall: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    top: '50%',
    marginTop: -24,
    marginLeft: -24,
  },
  // 웹 .mood-icon-big: 82
  sliderIconBig: {
    position: 'absolute',
    width: 82,
    height: 82,
    borderRadius: 41,
    top: '50%',
    marginTop: -41,
    marginLeft: -41,
  },
  patternList: { marginTop: 12, gap: 8 },
  // 웹 .stat-line: 좌측정렬
  patternLine: {
    color: colors.textLight,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    textAlign: 'left',
  },
  // 웹 .summary-card: 반투명 + 안에 흰 박스
  summaryCard: {
    backgroundColor: 'rgba(255,244,241,0.6)',
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
  },
  // 웹 .summary-box: 흰 박스
  summaryBox: {
    backgroundColor: colors.cream,
    borderRadius: 24,
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  summaryText: {
    color: colors.navyMid,
    fontSize: 13,
    lineHeight: 21,
  },
});
