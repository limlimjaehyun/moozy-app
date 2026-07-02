/**
 * 캘린더 화면 — 웹(calendar.html + style.css)을 그대로 재현.
 * 그라데이션 배경 + 상단 안내문구 + 흰 카드(#FFE9E9) 안에 월 캘린더.
 * 월 타이틀은 검은 pill, 오늘 날짜는 코랄 배경 강조. 날짜 탭 → 기록 있으면
 * 수정, 없으면 그 날짜로 감정 선택.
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
import { useAuth } from '../auth/AuthContext';
import { useNav } from '../nav/Navigator';
import { bgGradient, colors } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

// 웹과 동일: 월요일 시작 Mo Tu We Th Fr Sa Su
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function ymd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function CalendarScreen() {
  const { navigate } = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const grad = useThemedColors().gradient;

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [moodMap, setMoodMap] = useState<Record<string, api.Mood>>({});
  const [loading, setLoading] = useState(true);

  const todayStr = ymd(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const displayName = user?.nickname || user?.username || '○○○';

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

  // 월요일 시작 기준 앞 빈칸 계산 (JS getDay: 0=일).
  const jsFirst = new Date(year, month - 1, 1).getDay();
  const leading = (jsFirst + 6) % 7; // 월=0 ... 일=6
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < leading; i++) cells.push(null);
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
      navigate({ name: 'writeNote', emotion: mood.emotion, date, initialNote: mood.note });
    } else {
      navigate({ name: 'selectEmotion', date });
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={grad.colors}
        locations={grad.locations}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.phone, { paddingTop: insets.top + 15 }]}>
        {/* 상단 안내 (웹 .top) */}
        <Text style={styles.top}>
          {displayName}님이 남긴 나만의 무드를{'\n'}돌아보아요.
        </Text>

        {/* 캘린더 카드 (웹 .calendar-container #FFE9E9) */}
        <View style={styles.card}>
          {/* 월 헤더 */}
          <View style={styles.header}>
            <TouchableOpacity onPress={prevMonth} style={styles.arrow} hitSlop={8}>
              <Text style={styles.arrowText}>‹</Text>
            </TouchableOpacity>
            <View style={styles.monthPill}>
              <Text style={styles.monthText}>
                {year}년 {month}월
              </Text>
            </View>
            <TouchableOpacity onPress={nextMonth} style={styles.arrow} hitSlop={8}>
              <Text style={styles.arrowText}>›</Text>
            </TouchableOpacity>
          </View>

          {/* 요일 */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text
                key={w}
                style={[styles.weekday, i >= 5 && styles.weekend]}
              >
                {w}
              </Text>
            ))}
          </View>

          {/* 날짜 그리드 */}
          {loading ? (
            <ActivityIndicator color={colors.coral} style={{ marginTop: 30 }} />
          ) : (
            <View style={styles.grid}>
              {cells.map((day, i) => {
                if (day === null) return <View key={`e${i}`} style={styles.cell} />;
                const date = ymd(year, month, day);
                const mood = moodMap[date];
                const isToday = date === todayStr;
                const col = i % 7;
                return (
                  <TouchableOpacity
                    key={day}
                    style={styles.cell}
                    onPress={() => onDayPress(day)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.dayInner, isToday && styles.todayInner]}>
                      {mood ? (
                        <Image
                          source={emotionImages[mood.emotion]}
                          style={styles.cellIcon}
                          resizeMode="cover"
                        />
                      ) : (
                        <Text style={[styles.cellDay, col >= 5 && styles.weekend]}>
                          {day}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  phone: { flex: 1, paddingHorizontal: 25 },
  // 웹 .top: 코랄 20px 600
  top: {
    color: colors.coral,
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 29,
    marginBottom: 18,
  },
  // 웹 .calendar-container: #FFE9E9, radius 24
  card: {
    backgroundColor: '#FFE9E9',
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingBottom: 20,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 360,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    gap: 20,
  },
  // 웹 .month-arrow: 회색
  arrow: { paddingHorizontal: 8, paddingVertical: 4 },
  arrowText: { color: '#BBBBBB', fontSize: 22, fontWeight: '700' },
  // 웹 .month-title: 검은 pill 흰 글씨
  monthPill: {
    backgroundColor: '#000',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
    minWidth: 110,
    alignItems: 'center',
  },
  monthText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  // 웹 .calendar-weekdays: 12px
  weekday: {
    flex: 1,
    textAlign: 'center',
    color: '#1A2B4B',
    fontSize: 12,
    fontWeight: '600',
    marginVertical: 6,
  },
  // 웹 주말 파란색 #17A1FA
  weekend: { color: '#17A1FA' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  dayInner: {
    width: 36,
    height: 36,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 웹 .day.today: #FFD7C9 배경
  todayInner: { backgroundColor: '#FFD7C9' },
  cellDay: { color: '#1A2B4B', fontSize: 13 },
  cellIcon: { width: 34, height: 34, borderRadius: 17 },
});
