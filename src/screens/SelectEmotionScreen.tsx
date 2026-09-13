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
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, ThemePalette } from '../theme';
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
  const { navigate, goHome } = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  // 웹은 기본 happy 가 active.
  const [selected, setSelected] = useState<string>(initialEmotion ?? 'happy');
  const draftNote = initialNote;

  const displayName = user?.nickname || user?.username || '○○○';

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.inner,
          { paddingTop: insets.top + 15, paddingBottom: insets.bottom + 15 },
        ]}
      >
        {/* 뒤로가기 — 코랄 원형 */}
        <TouchableOpacity onPress={goHome} style={styles.back} activeOpacity={0.8}>
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.title}>
          {displayName}님이 느낀 오늘의 감정을 골라주세요!
        </Text>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
        >
          {EMOTION_ORDER.map((e) => {
            const active = selected === e;
            return (
              <TouchableOpacity
                key={e}
                style={[styles.item, !active && styles.itemInactive]}
                activeOpacity={0.9}
                onPress={() => setSelected(e)}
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
        style={[styles.nextBtn, { bottom: insets.bottom + 24 }]}
        activeOpacity={0.9}
        onPress={() => navigate({ name: 'writeNote', emotion: selected, date, initialNote: draftNote, edit })}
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
});
