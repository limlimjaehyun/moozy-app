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
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { confirmAction, notify } from '../lib/dialog';
import { isFutureDate } from '../lib/entryRules';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { emotionImages } from '../assets';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { useNav } from '../nav/Navigator';
import { colors, emotionName } from '../theme';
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
  const [error, setError] = useState(false);
  // 날짜 탭 시 뜨는 상세 팝업(웹 diary-popup 재현). null=닫힘.
  const [selected, setSelected] = useState<string | null>(null);

  const todayStr = ymd(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const displayName = user?.nickname || user?.username || '○○○';

  useEffect(() => {
    // 달을 빠르게 넘길 때 늦게 도착한 이전 달 응답이 화면을 덮어쓰지 않게 한다.
    let alive = true;
    setLoading(true);
    setError(false);
    api
      .listMoods(year, month)
      .then((moods) => {
        if (!alive) return;
        const map: Record<string, api.Mood> = {};
        moods.forEach((m) => {
          map[m.date] = m;
        });
        setMoodMap(map);
      })
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [year, month]);

  // 월요일 시작 기준 앞 빈칸 계산 (JS getDay: 0=일).
  const jsFirst = new Date(year, month - 1, 1).getDay();
  const leading = (jsFirst + 6) % 7; // 월=0 ... 일=6
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < leading; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  // 빈 날 채우기: 이 달의 '지나간 날(오늘 포함)' 중 기록이 없는 날.
  //  미래 날짜/다음 달은 아직 안 왔으니 세지 않는다.
  const isPastOrToday = (day: number) => {
    const d = new Date(year, month - 1, day);
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return d <= t;
  };
  const emptyPastDays: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    if (isPastOrToday(d) && !moodMap[ymd(year, month, d)]) emptyPastDays.push(d);
  }
  const emptyCount = emptyPastDays.length;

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

  // 날짜 탭 → 상세 팝업을 연다(웹처럼 먼저 기록을 보여주고, 거기서 수정/작성).
  const onDayPress = (day: number) => {
    setSelected(ymd(year, month, day));
  };

  const reload = () => {
    setError(false);
    setLoading(true);
    api.listMoods(year, month).then((moods) => {
      const map: Record<string, api.Mood> = {};
      moods.forEach((m) => {
        map[m.date] = m;
      });
      setMoodMap(map);
    }).catch(() => setError(true)).finally(() => setLoading(false));
  };

  const selectedMood = selected ? moodMap[selected] : undefined;

  const onDeleteSelected = async () => {
    if (!selected) return;
    const target = selected;
    const ok = await confirmAction({ title: '기록 삭제', message: '이 날의 무드 기록을 삭제할까요?', confirmText: '삭제', destructive: true });
    if (!ok) return;
    try {
      await api.deleteMood(target);
      setSelected(null);
      reload();
    } catch {
      notify('삭제 실패', '잠시 후 다시 시도해주세요.');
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

        {/* 빈 날 채우기 안내 배너 (지나간 날 중 비어있는 게 있을 때만) */}
        {!loading && emptyCount > 0 && (
          <TouchableOpacity
            style={styles.emptyBanner}
            activeOpacity={0.85}
            onPress={() => setSelected(ymd(year, month, emptyPastDays[0]))}
          >
            <Text style={styles.emptyBannerText}>
              {year === now.getFullYear() && month === now.getMonth() + 1 ? '이번 달' : `${year}년 ${month}월`}, 아직 담지 못한 하루가 {emptyCount}일 있어요 🌙
            </Text>
          </TouchableOpacity>
        )}

        {/* 캘린더 카드 (웹 .calendar-container #FFE9E9) */}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>기록을 불러오지 못했어요.</Text>
            <Text style={styles.errorHint}>네트워크를 확인하고 다시 시도해주세요.</Text>
            <TouchableOpacity style={styles.retryButton} onPress={reload}>
              <Text style={styles.retryText}>다시 시도</Text>
            </TouchableOpacity>
          </View>
        )}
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
                // 지나간 날인데 기록이 없으면 '빈 날'(점선 표시로 채우기 유도).
                const isEmptyPast = !mood && isPastOrToday(day);
                const col = i % 7;
                return (
                  <TouchableOpacity
                    key={day}
                    style={styles.cell}
                    onPress={() => onDayPress(day)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.dayInner,
                        isToday && styles.todayInner,
                        isEmptyPast && !isToday && styles.emptyDayInner,
                      ]}
                    >
                      {mood ? (
                        emotionImages[mood.emotion] ? (
                          <Image
                            source={emotionImages[mood.emotion]}
                            style={styles.cellIcon}
                            resizeMode="cover"
                          />
                        ) : (
                          <Text style={styles.cellEmoji}>😌</Text>
                        )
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

      {/* 날짜 상세 팝업 (웹 diary-popup 재현) */}
      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSelected(null)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.popup}>
            <Text style={styles.popupDate}>{selected}</Text>

            {selectedMood ? (
              <>
                <View style={styles.popupRow}>
                  {emotionImages[selectedMood.emotion] ? (
                    <Image
                      source={emotionImages[selectedMood.emotion]}
                      style={styles.popupIcon}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.popupEmoji}>😌</Text>
                  )}
                  <View style={styles.popupNoteBox}>
                    <Text style={styles.popupEmotion}>
                      {emotionName(selectedMood.emotion, selectedMood.emotion_label)}
                    </Text>
                    <Text style={styles.popupNote}>{selectedMood.note}</Text>
                    {selectedMood.sync_status && selectedMood.sync_status !== 'synced' && (
                      <Text style={styles.popupSync}>
                        {selectedMood.sync_status === 'pending'
                          ? '이 기기에 저장됨 · 서버 전송 대기 중'
                          : selectedMood.sync_status === 'conflict'
                            ? '다른 기기와 충돌 · 수정에서 선택 필요'
                            : '서버가 저장하지 못함 · 수정에서 확인'}
                      </Text>
                    )}
                  </View>
                </View>
                <View style={styles.popupActions}>
                  <TouchableOpacity
                    style={[styles.popupBtn, styles.popupBtnGhost]}
                    onPress={onDeleteSelected}
                  >
                    <Text style={styles.popupBtnGhostText}>삭제</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.popupBtn, styles.popupBtnPrimary]}
                    onPress={() => {
                      const d = selected!;
                      const m = selectedMood;
                      setSelected(null);
                      navigate({
                        name: 'writeNote',
                        emotion: m.emotion,
                        date: d,
                        initialNote: m.note,
                        edit: true,
                      });
                    }}
                  >
                    <Text style={styles.popupBtnPrimaryText}>수정</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                {selected && isFutureDate(selected) ? (
                  // 서버 정책과 같이 미래 날짜는 기록할 수 없다. 작성 진입 자체를 막고 이유를 보여준다.
                  <Text style={styles.popupEmpty}>아직 오지 않은 날이에요. 오늘이나 지난 날짜에 기록할 수 있어요.</Text>
                ) : (
                  <>
                    <Text style={styles.popupEmpty}>작성된 기록이 없어요.</Text>
                    <TouchableOpacity
                      style={[styles.popupBtn, styles.popupBtnPrimary, { marginTop: 4 }]}
                      onPress={() => {
                        const d = selected!;
                        setSelected(null);
                        navigate({ name: 'selectEmotion', date: d });
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.popupBtnPrimaryText}>일기 작성하기</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navy },
  phone: { flex: 1, paddingHorizontal: 25 },
  errorBox: { backgroundColor: 'rgba(255,244,241,0.16)', borderRadius: 16, padding: 16, marginBottom: 14, alignItems: 'center' },
  errorText: { color: '#FFF4F1', fontSize: 15, fontWeight: '700' },
  errorHint: { color: '#E3E3E3', fontSize: 12, marginTop: 6 },
  retryButton: { marginTop: 12, backgroundColor: colors.coral, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 20 },
  retryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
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
  // 빈 날(지나간 날, 기록 없음): 점선 원 테두리로 '채우기' 유도
  emptyDayInner: {
    borderWidth: 1,
    borderColor: '#E5A48F',
    borderStyle: 'dashed',
  },
  cellDay: { color: '#1A2B4B', fontSize: 13 },
  cellIcon: { width: 34, height: 34, borderRadius: 17 },
  cellEmoji: { fontSize: 25 },

  // 빈 날 채우기 안내 배너
  emptyBanner: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  emptyBannerText: { color: '#FFF4F1', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  // 날짜 상세 팝업 (웹 .diary-popup 재현)
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  popup: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFDAC9',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  popupDate: { color: '#1A2B4B', fontSize: 16, fontWeight: '700', marginBottom: 12 },
  popupSync: { color: '#B5541F', fontSize: 12, marginTop: 6 },
  popupRow: { flexDirection: 'row', alignItems: 'flex-start' },
  popupIcon: { width: 56, height: 56, borderRadius: 28, marginRight: 12 },
  popupEmoji: { fontSize: 40, width: 56, textAlign: 'center', marginRight: 12 },
  popupNoteBox: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 56,
  },
  popupEmotion: { color: colors.coral, fontSize: 13, fontWeight: '700', marginBottom: 4 },
  popupNote: { color: '#1A2B4B', fontSize: 14, lineHeight: 20 },
  popupEmpty: {
    color: '#1A2B4B',
    fontSize: 14,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 18,
    textAlign: 'center',
  },
  popupActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  popupBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  popupBtnPrimary: { backgroundColor: colors.coral },
  popupBtnPrimaryText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  popupBtnGhost: { backgroundColor: 'rgba(255,255,255,0.9)' },
  popupBtnGhostText: { color: colors.coral, fontSize: 14, fontWeight: '700' },
});
