/**
 * 홈 화면 — 웹(moozy/templates/moozy/home.html + home.css)을 그대로 재현.
 * 구성: 상단 텍스트(타이틀/구분선/날짜/상태) → 캐릭터 → '일기쓰기' 버튼.
 * (웹 홈은 대시보드가 아니라 '오늘 무드 기록' 한 장 화면이다.)
 */
import { LinearGradient } from 'expo-linear-gradient';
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

import { characterImage, emotionImages } from '../assets';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { useNav } from '../nav/Navigator';
import { getLocalMood, getOfflineState, subscribeOffline } from '../lib/offline';
import { pendingSyncText } from '../lib/syncText';
import { SLOW_SERVER_NOTICE, useSlowFlag } from '../lib/useSlowFlag';
import { bgGradient, colors, emotionName } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

// 웹과 동일한 '2026년 06월 29일 일요일' 포맷.
function todayLabel(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const week = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
  return `${y}년 ${m}월 ${day}일 ${week}요일`;
}

export default function HomeScreen() {
  const { user } = useAuth();
  const { navigate } = useNav();
  const insets = useSafeAreaInsets();
  const grad = useThemedColors().gradient;
  const [todayMood, setTodayMood] = useState<api.Mood | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const slow = useSlowFlag(loading);
  // 기기 기록의 전송 상태가 바뀌면(보내기 완료·실패) 오늘 기록의 상태 문구를 바로 갱신한다.
  const [, setSyncTick] = useState(0);
  useEffect(() => subscribeOffline(() => {
    const local = getLocalMood(todayISO());
    if (local) setTodayMood(local);
    setSyncTick((n) => n + 1);
  }), []);

  // 화면 진입 시 오늘 무드 1건만 확인(있으면 캐릭터/상태문구/버튼이 바뀐다).
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    (async () => {
      try {
        // 오늘 기록만 필요하므로 이번 달만 받는다(예전엔 매번 전체 기록을 내려받았다).
        const now = new Date();
        const moods = await api.listMoods(now.getFullYear(), now.getMonth() + 1);
        if (!alive) return;
        const today = todayISO();
        setTodayMood(moods.find((m) => m.date === today) ?? null);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [retryToken]);

  if (loading) {
    return (
      <View style={styles.root}>
        <LinearGradient
          colors={grad.colors}
          locations={grad.locations}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.center} aria-busy accessibilityLabel="오늘 기록을 불러오는 중">
          <ActivityIndicator color={colors.coral} size="large" />
          {slow && <Text style={styles.slowText} accessibilityLiveRegion="polite">{SLOW_SERVER_NOTICE}</Text>}
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.root}>
        <LinearGradient colors={grad.colors} locations={grad.locations} style={StyleSheet.absoluteFill} />
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>오늘 기록을 불러오지 못했어요.</Text>
          <Text style={styles.errorHint}>네트워크를 확인하고 다시 시도해주세요.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => setRetryToken((n) => n + 1)}>
            <Text style={styles.retryText}>다시 시도</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const hasEntry = !!todayMood;
  const heroImage =
    todayMood && emotionImages[todayMood.emotion]
      ? emotionImages[todayMood.emotion]
      : characterImage;

  const nickname = user?.nickname || user?.username || '○○○';
  const statusText = hasEntry
    ? `오늘은 '${emotionName(todayMood!.emotion, todayMood!.emotion_label)}' 무드를 기록했어요.`
    : '오늘은 아직 무드를 기록하지 않았어요.';
  // 기기에만 저장되고 서버에 아직 없는 상태를 구분해 보여준다.
  const syncText = todayMood?.sync_status === 'pending'
    ? pendingSyncText(getOfflineState())
    : todayMood?.sync_status === 'conflict' || todayMood?.sync_status === 'validation_error'
      ? '서버에 저장되지 않았어요 · 일기 수정에서 확인해주세요'
      : '';

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={grad.colors}
        locations={grad.locations}
        style={StyleSheet.absoluteFill}
      />
      {/* 웹 .phone: 좌우 25px, space-between 으로 텍스트-캐릭터-버튼 분배 */}
      {/* 키가 작은 화면에서는 버튼이 하단 탭에 가려지지 않게 스크롤된다(큰 화면은 기존 배치 그대로). */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.phone,
          { paddingTop: insets.top + 15, paddingBottom: insets.bottom + 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 상단 텍스트 블록 */}
        <View style={styles.textWrap}>
          <Text style={styles.title}>
            {nickname}님! 오늘은 어떤 무드의{'\n'}하루를 보내셨나요?
          </Text>
          <View style={styles.divider} />
          <Text style={styles.date}>{todayLabel()}</Text>
          <Text style={styles.status}>{statusText}</Text>
          {!!syncText && <Text style={styles.sync}>{syncText}</Text>}
        </View>

        {/* 캐릭터 */}
        <View style={styles.characterWrap}>
          <Image source={heroImage} style={styles.character} resizeMode="contain" />
        </View>

        {/* 일기쓰기 버튼 */}
        <TouchableOpacity
          style={styles.writeButton}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel={hasEntry ? '오늘 일기 수정' : '오늘 일기쓰기'}
          onPress={() => {
            if (hasEntry && todayMood) {
              // 이미 기록 있으면 바로 수정 화면으로
              navigate({
                name: 'writeNote',
                emotion: todayMood.emotion,
                date: todayMood.date,
                initialNote: todayMood.note,
                edit: true,
              });
            } else {
              navigate({ name: 'selectEmotion', date: todayISO() });
            }
          }}
        >
          <Text style={styles.writeButtonText}>
            {hasEntry ? '일기 수정' : '일기쓰기'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  slowText: { color: colors.textGray, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 16, paddingHorizontal: 32 },
  errorBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  errorText: { color: colors.cream, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  errorHint: { color: colors.textGray, fontSize: 13, marginTop: 8, textAlign: 'center' },
  retryButton: { marginTop: 18, backgroundColor: colors.coral, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 26 },
  retryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  // 웹 .phone: padding 0 25px, flex column, space-between
  scroll: { flex: 1 },
  phone: {
    flexGrow: 1,
    paddingHorizontal: 25,
    justifyContent: 'space-between',
  },
  // 웹 .home-text-wrapper: color #FFB39B
  textWrap: {},
  // 웹 .home-title: 16px, weight 600, #EE8F78, line-height 1.4
  title: {
    color: colors.coral,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  // 웹 .home-divider: 100% x 2px, #fff, margin 16 0
  divider: {
    height: 2,
    backgroundColor: '#fff',
    marginVertical: 16,
  },
  // 웹 .home-date: #E3E3E3, 14px, weight 600, line-height 22
  date: {
    color: '#E3E3E3',
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 22,
  },
  // 웹 .home-status: #EE8F78, 14px, weight 800, line-height 22, margin-bottom 60
  status: {
    color: colors.coral,
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 60,
  },
  sync: { color: '#E3E3E3', fontSize: 13, fontWeight: '600', marginTop: -50, marginBottom: 50 },
  // 웹 .home-character: center, margin 20 0 60
  characterWrap: {
    alignItems: 'center',
    marginVertical: 20,
    marginBottom: 60,
  },
  // 웹 .home-character img: width 250 + drop-shadow
  character: {
    width: 250,
    height: 250,
    // 웹 drop-shadow(0 16 20 rgba(0,0,0,0.3)) 근사
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 12,
  },
  // 웹 .home-write-button: 80% 너비, padding 16 0, #EE8F78, radius 20, 19px weight 600
  writeButton: {
    width: '80%',
    alignSelf: 'center',
    paddingVertical: 16,
    backgroundColor: colors.coral,
    borderRadius: 20,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 40,
  },
  writeButtonText: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '600',
  },
});
