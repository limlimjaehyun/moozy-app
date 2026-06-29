/**
 * 캘린더 화면 — 월별 그리드에 날짜별 무드 이모지를 표시한다.
 * 날짜를 탭하면: 기록 있으면 수정 화면, 없으면 그 날짜로 감정 선택.
 */
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';

import { emotionImages } from '../assets';
import * as api from '../api/moozy';
import { useNav } from '../nav/Navigator';
import { bgGradient, colors } from '../theme';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function ymd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function CalendarScreen() {
  const { navigate } = useNav();
  const insets = useSafeAreaInsets();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1~12
  const [moodMap, setMoodMap] = useState<Record<string, api.Mood>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .listMoods(year, month)
      .then((moods) => {
        const map: Record<string, api.Mood> = {};
        moods.forEach((m) => {
          map[m.date] = m;
        });
        setMoodMap(map);
      })
      .finally(() => setLoading(false));
  }, [year, month]);

  const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0(일)~6
  const daysInMonth = new Date(year, month, 0).getDate();

  // 그리드 셀: 앞쪽 빈칸 + 날짜들
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const prevMonth = () => {
    if (month === 1) {
      setYear(year - 1);
      setMonth(12);
    } else setMonth(month - 1);
  };
  const nextMonth = () => {
    if (month === 12) {
      setYear(year + 1);
      setMonth(1);
    } else setMonth(month + 1);
  };

  const onDayPress = (day: number) => {
    const date = ymd(year, month, day);
    const mood = moodMap[date];
    if (mood) {
      navigate({
        name: 'writeNote',
        emotion: mood.emotion,
        date,
        initialNote: mood.note,
      });
    } else {
      navigate({ name: 'selectEmotion', date });
    }
  };

  return (
    <LinearGradient
      colors={bgGradient.colors}
      locations={bgGradient.locations}
      style={[styles.container, { paddingTop: insets.top + 16 }]}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={prevMonth} style={styles.navBtn}>
          <Text style={styles.navBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.monthLabel}>
          {year}년 {month}월
        </Text>
        <TouchableOpacity onPress={nextMonth} style={styles.navBtn}>
          <Text style={styles.navBtnText}>›</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS.map((w) => (
          <Text key={w} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={colors.coral} style={{ marginTop: 40 }} />
      ) : (
        <View style={styles.grid}>
          {cells.map((day, i) => {
            if (day === null) return <View key={`e${i}`} style={styles.cell} />;
            const mood = moodMap[ymd(year, month, day)];
            return (
              <TouchableOpacity
                key={day}
                style={styles.cell}
                onPress={() => onDayPress(day)}
              >
                {/* 아이콘 영역: 항상 같은 높이를 차지해 격자가 밀리지 않게 한다 */}
                <View style={styles.cellIconSlot}>
                  {mood && (
                    <Image
                      source={emotionImages[mood.emotion]}
                      style={styles.cellIcon}
                      resizeMode="contain"
                    />
                  )}
                </View>
                <Text style={[styles.cellDay, mood && styles.cellDayWithMood]}>
                  {day}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy, paddingHorizontal: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    gap: 24,
  },
  navBtn: { paddingHorizontal: 12, paddingVertical: 4 },
  navBtnText: { color: colors.coral, fontSize: 28, fontWeight: '700' },
  monthLabel: { color: colors.white, fontSize: 20, fontWeight: '800', minWidth: 120, textAlign: 'center' },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekday: {
    flex: 1,
    textAlign: 'center',
    color: colors.textGray,
    fontSize: 13,
    fontWeight: '600',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    height: 60, // 고정 높이로 모든 셀 정렬 통일
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 4,
  },
  cellIconSlot: { height: 36, justifyContent: 'center' },
  cellIcon: { width: 34, height: 34 },
  cellDay: { color: colors.textGray, fontSize: 14, marginTop: 2 },
  cellDayWithMood: { color: colors.white, fontWeight: '600', fontSize: 11 },
});
