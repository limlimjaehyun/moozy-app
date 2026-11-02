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
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { emotionImages, ui } from '../assets';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { bgGradient, colors, emotionColor, emotionName } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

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
            : period.count > 0
              ? `기록 ${period.count}건 · 분석까지 ${period.remaining}건 더 필요해요`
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
          {emotionImages[period.max_mood] ? (
            <Image
              source={emotionImages[period.max_mood]}
              style={[styles.sliderIconBig, { left: '75%' }]}
              resizeMode="cover"
            />
          ) : (
            <Text style={[styles.sliderIconBig, styles.neutralIcon, { left: '75%' }]}>😌</Text>
          )}
        </View>
      )}
    </View>
  );
}

// 감정별 대표색(theme.emotionColor 재사용) + 한글 라벨로 월별 분포 막대 차트.
function MonthChart({ counts }: { counts: Record<string, number> }) {
  const entries = Object.entries(counts).filter(([, v]) => v > 0);
  if (entries.length === 0) return null;
  const max = Math.max(...entries.map(([, v]) => v));

  return (
    <View style={[styles.card, styles.chartCard]}>
      <View style={styles.cardHeader}>
        <Text style={styles.badge}>이번 달</Text>
        <Text style={styles.cardSubtext}>감정별 기록 분포</Text>
      </View>
      <View style={styles.chartBody}>
        {entries
          .sort((a, b) => b[1] - a[1])
          .map(([emotion, count]) => (
            <View key={emotion} style={styles.chartRow}>
              <Text style={styles.chartLabel}>{emotionName(emotion)}</Text>
              <View style={styles.chartBarTrack}>
                <View
                  style={[
                    styles.chartBarFill,
                    {
                      width: `${Math.max(8, (count / max) * 100)}%`,
                      backgroundColor: emotionColor[emotion] ?? colors.coral,
                    },
                  ]}
                />
              </View>
              <Text style={styles.chartCount}>{count}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

// 요일별 긍정 비율 패턴 — "무슨 요일이 좋은 편인지" 를 세로 막대로.
const WD_LABELS = ['월', '화', '수', '목', '금', '토', '일'];
function WeekdayChart({ data, periodLabel }: { data: api.WeekdayStat[]; periodLabel: string }) {
  const hasAny = data.some((d) => d.count > 0);
  if (!hasAny) return null;

  return (
    <View style={[styles.card, styles.chartCard]}>
      <View style={styles.cardHeader}>
        <Text style={styles.badge}>요일</Text>
        <Text style={styles.cardSubtext}>요일별 긍정 기분 비율</Text>
      </View>
      <Text style={styles.basisText}>{periodLabel} 기록 기준 · 그 요일 기록 중 기쁨·신남의 비율</Text>
      <View style={styles.wdRow}>
        {data.map((d) => {
          const r = d.ratio; // null=기록없음
          const h = r == null ? 4 : Math.max(4, (r / 100) * 70);
          return (
            <View key={d.weekday} style={styles.wdCol}>
              <View style={styles.wdBarArea}>
                <View
                  style={[
                    styles.wdBar,
                    {
                      height: h,
                      backgroundColor:
                        r == null ? 'rgba(255,255,255,0.2)' : colors.coral,
                    },
                  ]}
                />
              </View>
              <Text style={styles.wdPct}>{r == null ? '-' : `${r}%`}</Text>
              <Text style={styles.wdLabel}>{WD_LABELS[d.weekday]}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export default function InsightScreen() {
  const [insight, setInsight] = useState<api.Insight | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const grad = useThemedColors().gradient;
  const displayName = user?.nickname || user?.username || '○○○';

  useEffect(() => {
    setLoading(true);
    setError(false);
    api
      .getInsights()
      .then(setInsight)
      .catch(() => {
        setInsight(null);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, [retryToken]);

  if (loading) {
    return (
      <View style={styles.root}>
        <LinearGradient
          colors={grad.colors}
          locations={grad.locations}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.center}>
          <ActivityIndicator color={colors.coral} size="large" />
        </View>
      </View>
    );
  }

  if (error || !insight) {
    return (
      <View style={styles.root}>
        <LinearGradient
          colors={grad.colors}
          locations={grad.locations}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>인사이트를 불러오지 못했어요.</Text>
          <Text style={styles.errorHint}>네트워크를 확인하고 다시 시도해주세요.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => setRetryToken((n) => n + 1)}>
            <Text style={styles.retryText}>다시 시도</Text>
          </TouchableOpacity>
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
        colors={grad.colors}
        locations={grad.locations}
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

        <PeriodCard badge="주간" period={insight.week} emptyText="이번 주에는 아직 기록이 없어요" />
        <PeriodCard badge="월간" period={insight.month} emptyText="이번 달에는 아직 기록이 없어요" />

        {hasPattern && (
          <View style={[styles.card, styles.statCard]}>
            <View style={styles.cardHeader}>
              <Text style={styles.badge}>패턴</Text>
            </View>
            <View style={styles.patternList}>
              {stats!.month_positive_ratio != null && (
                <>
                  <Text style={styles.patternLine}>
                    이번 달 긍정 비율 {stats!.month_positive_ratio}%
                  </Text>
                  <Text style={styles.basisText}>
                    {stats!.analysis_days ? `이번 달 중 최근 ${stats!.analysis_days}일 안의 기록` : '이번 달 1일부터 오늘까지의 기록'}
                    {stats!.month_record_count != null ? ` ${stats!.month_record_count}건` : ''} 중 기쁨·신남의 비율이에요.
                    {' '}평온·보통{stats!.month_neutral_count != null ? `(${stats!.month_neutral_count}건)` : ''}은 중립으로 세어 긍정·부정 어느 쪽에도 넣지 않아요.
                  </Text>
                </>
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

        {/* 월별 감정 분포 막대 차트 */}
        <MonthChart counts={insight!.month.counts} />

        {/* 요일별 긍정 패턴 차트 */}
        {insight!.stats.weekday_pattern && (
          <WeekdayChart
            data={insight!.stats.weekday_pattern}
            periodLabel={insight!.stats.analysis_days ? `최근 ${insight!.stats.analysis_days}일` : '전체 기간'}
          />
        )}

        {/* 번아웃 보조 힌트 (message 있을 때만, 확언 아님) */}
        {insight!.stats.burnout?.message && (
          <View
            style={[
              styles.card,
              styles.burnoutCard,
              {
                borderColor:
                  insight!.stats.burnout.level === 'high' ? colors.coral : '#FFD2C7',
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.badge}>체크</Text>
              <Text style={styles.cardSubtext}>
                {insight!.stats.burnout.level === 'high' ? '잠깐 쉬어가요' : '가볍게 살펴봐요'}
              </Text>
            </View>
            <Text style={styles.burnoutText}>{insight!.stats.burnout.message}</Text>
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
          {!!insight?.summary_message && (
            <Text style={styles.basisText}>
              근거: {insight.stats.analysis_days ? `최근 ${insight.stats.analysis_days}일` : '전체 기간'} 기록 {insight.stats.record_count}건
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  errorText: { color: colors.cream, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorHint: { color: colors.textGray, fontSize: 13, marginTop: 8, textAlign: 'center' },
  retryButton: { marginTop: 18, backgroundColor: colors.coral, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 26 },
  retryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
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
  neutralIcon: {
    textAlign: 'center',
    fontSize: 42,
    lineHeight: 82,
    backgroundColor: '#DDE4EA',
    overflow: 'hidden',
  },
  // 월별 분포 차트
  chartCard: {},
  chartBody: { marginTop: 14, gap: 10 },
  chartRow: { flexDirection: 'row', alignItems: 'center' },
  chartLabel: { color: colors.textLight, fontSize: 13, width: 44 },
  chartBarTrack: {
    flex: 1,
    height: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 7,
    overflow: 'hidden',
    marginHorizontal: 8,
  },
  chartBarFill: { height: '100%', borderRadius: 7 },
  chartCount: { color: colors.textLight, fontSize: 13, width: 20, textAlign: 'right' },
  // 요일별 세로 막대
  wdRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  wdCol: { flex: 1, alignItems: 'center' },
  wdBarArea: { height: 70, justifyContent: 'flex-end' },
  wdBar: { width: 14, borderRadius: 7 },
  wdPct: { color: colors.textLight, fontSize: 10, marginTop: 4 },
  wdLabel: { color: colors.textLight, fontSize: 12, fontWeight: '600', marginTop: 2 },
  patternList: { marginTop: 12, gap: 8 },
  // 웹 .stat-line: 좌측정렬
  basisText: { color: colors.textLight, opacity: 0.85, fontSize: 12, lineHeight: 18, marginTop: 6 },
  patternLine: {
    color: colors.textLight,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 21,
    textAlign: 'left',
  },
  // 번아웃 힌트 카드 (테두리 강조)
  burnoutCard: { borderWidth: 1.5 },
  burnoutText: {
    color: colors.textLight,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 22,
    marginTop: 12,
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
