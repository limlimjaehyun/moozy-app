/**
 * 감정 선택 화면 — 웹(select_emotion.html + .css)을 그대로 재현.
 * 크림(#FFE8E3) 배경, 코랄 원형 뒤로가기, 2열 원형 아이콘 그리드,
 * 선택(active) 시 라벨 채움, 하단 고정 '다음' 버튼.
 */
import { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { emotionImages } from '../assets';
import { useAuth } from '../auth/AuthContext';
import { readDraft } from '../lib/offline';
import { isFutureDate, localYmd } from '../lib/entryRules';
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, emotionName, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

// 웹과 동일한 순서.
const EMOTION_ORDER = ['happy', 'sad', 'tired', 'angry', 'surprised', 'excited', 'lethargic', 'anxious', 'calm'];

export default function SelectEmotionScreen({
  date,
  initialEmotion,
  initialNote,
  edit = false,
}: {
  date?: string;
  initialEmotion?: string;
  initialNote?: string;
  edit?: boolean;
}) {
  const { navigate, back, previous } = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  // 웹과 같은 기존 정책: 처음엔 기쁨(happy)이 선택돼 있다. 이 날의 임시보관에 감정이 있으면 그것을 이어간다.
  const [selected, setSelected] = useState<string>(() => {
    if (initialEmotion) return initialEmotion;
    try { return (date && readDraft(date)?.emotion) || 'happy'; } catch { return 'happy'; }
  });
  const draftNote = initialNote;

  const displayName = user?.nickname || user?.username || '○○○';
  const targetDate = date ?? localYmd();
  const isToday = targetDate === localYmd();
  const future = isFutureDate(targetDate);
  const [, m, d] = targetDate.split('-').map(Number);
  const dayLabel = isToday ? '오늘' : `${m}월 ${d}일`;

  const onNext = () => {
    if (future) return;
    // 기록 수정 중 감정만 바꾸러 왔다면: 그 수정 화면을 새 감정으로 바꾼다(뒤로 가기는 원래 출발 화면).
    if (previous?.name === 'writeNote' && previous.date === targetDate) {
      navigate({ ...previous, emotion: selected }, { pop: 2 });
      return;
    }
    // 작성 화면에서 뒤로 돌아오면 고른 감정이 그대로 보이도록 지금 화면 정보를 갱신해 둔다.
    navigate({ name: 'selectEmotion', date, initialEmotion: selected, initialNote: draftNote, edit }, { replace: true });
    navigate({ name: 'writeNote', emotion: selected, date, initialNote: draftNote, edit });
  };

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + 15, paddingBottom: insets.bottom + 15 },
        ]}
      >
        {/* 뒤로가기 — 코랄 원형 */}
        <TouchableOpacity onPress={back} style={styles.back} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel="뒤로 가기">
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.title} accessibilityRole="header">
          {displayName}님이 느낀 {dayLabel}의 감정을 골라주세요!
        </Text>
        {future ? (
          <Text accessibilityRole="alert" style={styles.futureText}>
            {targetDate}은(는) 아직 오지 않은 날이라 기록할 수 없어요. 오늘이나 지난 날짜를 골라주세요.
          </Text>
        ) : (
          <Text style={styles.selectedText}>선택한 감정: {emotionName(selected)}</Text>
        )}

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
          accessibilityRole="radiogroup"
          accessibilityLabel={`${dayLabel}의 감정`}
        >
          {EMOTION_ORDER.map((e) => {
            const active = selected === e;
            return (
              <TouchableOpacity
                key={e}
                style={[styles.item, !active && styles.itemInactive]}
                activeOpacity={0.9}
                onPress={() => setSelected(e)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                aria-checked={active}
                accessibilityLabel={emotionLabels[e]}
              >
                {emotionImages[e] ? (
                  <Image
                    source={emotionImages[e]}
                    style={[styles.itemImg, active && styles.itemImgActive]}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.itemImg, styles.neutralImg, active && styles.itemImgActive]}>
                    <Text style={styles.neutralEmoji}>😌</Text>
                  </View>
                )}
                <Text style={[styles.itemLabel, active && styles.itemLabelActive]}>
                  {emotionLabels[e]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* 하단 고정 '다음' 버튼 */}
      <TouchableOpacity
        style={[styles.nextBtn, { bottom: insets.bottom + 24 }, future && styles.disabled]}
        activeOpacity={0.9}
        onPress={onNext}
        disabled={future}
        accessibilityRole="button"
        accessibilityLabel="다음"
        accessibilityState={{ disabled: future }}
        aria-disabled={future}
      >
        <Text style={styles.nextText}>다음</Text>
      </TouchableOpacity>
    </View>
  );
}

const COL_GAP = 12;

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
  // 웹 .phone background #FFE8E3(라이트) / 다크 표면
  container: { flex: 1, backgroundColor: p.isDark ? p.surfaceAlt : colors.creamBg },
  inner: { flex: 1, paddingHorizontal: 25 },
  // 웹 .emotion-back: 40원형 코랄 + 그림자
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
  },
  backIcon: { color: '#fff', fontSize: 26, fontWeight: '700', marginTop: -2 },
  // 웹 .emotion-title: 18px 700 #1A2B4B, line 1.4, 2줄 높이
  title: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 25,
    minHeight: 50,
    marginTop: 12,
  },
  // 웹 .emotion-grid: 2열, gap 12, margin 16 0 / 하단 버튼 공간 확보
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingBottom: 110,
  },
  // 웹 .emotion-item: 2열 (gap 고려해 48%)
  item: {
    width: '48%',
    alignItems: 'center',
    marginBottom: COL_GAP + 8,
  },
  // 웹 .emotion-item:not(.active) opacity 0.7
  itemInactive: { opacity: 0.7 },
  // 웹 .emotion-img: width 30vw, max 130px, 원형, 그림자
  //  (앱은 max-width 가 없어 아이콘이 과도하게 커지던 버그 → 고정 120)
  itemImg: {
    width: 120,
    height: 120,
    borderRadius: 60,
    shadowColor: 'rgba(100,0,0,1)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 6,
  },
  // 웹 active: 코랄 그림자
  itemImgActive: {
    shadowColor: colors.coral,
    shadowOpacity: 0.8,
    shadowOffset: { width: 0, height: 13 },
    shadowRadius: 13,
  },
  neutralImg: { backgroundColor: '#DDE4EA', alignItems: 'center', justifyContent: 'center' },
  neutralEmoji: { fontSize: 54 },
  // 웹 .emotion-label: 코랄 테두리 pill
  itemLabel: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '600',
    color: colors.coral,
    borderWidth: 2,
    borderColor: colors.coral,
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  // 웹 active: 코랄 채움 + 흰 글씨
  itemLabelActive: {
    backgroundColor: colors.coral,
    color: '#fff',
  },
  // 웹 .emotion-next-btn: 하단 고정, 코랄, radius 22, 20px
  nextBtn: {
    position: 'absolute',
    left: 25,
    right: 25,
    backgroundColor: colors.coral,
    paddingVertical: 18,
    borderRadius: 22,
    alignItems: 'center',
    shadowColor: colors.coral,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
  nextText: { color: '#fff', fontSize: 20, fontWeight: '600' },
  disabled: { opacity: 0.5 },
  selectedText: { color: p.textSecondary, fontSize: 14, marginTop: 4 },
  futureText: { color: p.isDark ? '#FF9A8F' : '#B32C28', fontSize: 14, lineHeight: 21, marginTop: 4 },
});
