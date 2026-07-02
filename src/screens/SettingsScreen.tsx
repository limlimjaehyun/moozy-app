/**
 * 설정 화면 — 리마인더 알림(#3), 데이터 내보내기(#4), 화면 테마(#9).
 * 다크모드 대응(useThemedColors) + 리마인더 시각 자유 선택(시:분 피커) +
 * 실제 파일(.json/.csv) 백업.
 */
import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { exportCsvFile, exportJsonFile } from '../lib/exportData';
import {
  cancelReminder,
  getReminderSetting,
  scheduleDailyReminder,
} from '../lib/notifications';
import { colors, ThemePalette } from '../theme';
import { ThemeMode, useTheme, useThemedColors } from '../theme/ThemeContext';

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { mode, setMode } = useTheme();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);

  const [reminderOn, setReminderOn] = useState(false);
  const [reminderTime, setReminderTime] = useState({ hour: 21, minute: 0 });
  const [showPicker, setShowPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  useEffect(() => {
    getReminderSetting().then((s) => {
      setReminderOn(s.enabled);
      setReminderTime({ hour: s.hour, minute: s.minute });
    });
  }, []);

  const toggleReminder = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const ok = await scheduleDailyReminder(reminderTime.hour, reminderTime.minute);
        if (!ok) {
          Alert.alert('알림 권한 필요', '설정에서 MOOZY 알림을 허용해주세요.');
          setReminderOn(false);
          return;
        }
        setReminderOn(true);
      } else {
        await cancelReminder();
        setReminderOn(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const onPickTime = async (_e: unknown, date?: Date) => {
    // 안드로이드는 선택 즉시 닫힌다. iOS 는 인라인 스피너 유지.
    if (Platform.OS === 'android') setShowPicker(false);
    if (!date) return;
    const hour = date.getHours();
    const minute = date.getMinutes();
    setReminderTime({ hour, minute });
    if (reminderOn) {
      await scheduleDailyReminder(hour, minute);
    }
  };

  const onExport = (type: 'json' | 'csv') => {
    setExporting(type);
    (type === 'json' ? exportJsonFile() : exportCsvFile())
      .then((count) => {
        if (type === 'json' && typeof count === 'number') {
          // 성공 로그(공유 시트가 이미 떴으므로 별도 알림은 생략).
        }
      })
      .catch((e) => Alert.alert('내보내기 실패', String(e?.message ?? e)))
      .finally(() => setExporting(null));
  };

  const fmtTime = (h: number, m: number) =>
    `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`;

  const pickerValue = useMemo(() => {
    const d = new Date();
    d.setHours(reminderTime.hour, reminderTime.minute, 0, 0);
    return d;
  }, [reminderTime]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>
      <Text style={styles.title}>설정</Text>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
      >
        {/* 리마인더 */}
        <Text style={styles.section}>매일 기록 알림</Text>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.rowTitle}>리마인더</Text>
              <Text style={styles.rowSub}>
                {reminderOn
                  ? `${fmtTime(reminderTime.hour, reminderTime.minute)}에 알림`
                  : '꺼짐'}
              </Text>
            </View>
            {busy ? (
              <ActivityIndicator color={colors.coral} />
            ) : (
              <Switch
                value={reminderOn}
                onValueChange={toggleReminder}
                trackColor={{ true: colors.coral, false: p.cardBorder }}
                thumbColor="#fff"
              />
            )}
          </View>

          {reminderOn && (
            <>
              <TouchableOpacity style={styles.timeRow} onPress={() => setShowPicker(true)}>
                <Text style={styles.rowTitle}>알림 시각</Text>
                <Text style={styles.timeValue}>
                  {fmtTime(reminderTime.hour, reminderTime.minute)} ›
                </Text>
              </TouchableOpacity>
              {showPicker && (
                <DateTimePicker
                  value={pickerValue}
                  mode="time"
                  is24Hour={false}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={onPickTime}
                  themeVariant={p.isDark ? 'dark' : 'light'}
                />
              )}
              {Platform.OS === 'ios' && showPicker && (
                <TouchableOpacity style={styles.pickerDone} onPress={() => setShowPicker(false)}>
                  <Text style={styles.pickerDoneText}>완료</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        {/* 테마 */}
        <Text style={styles.section}>화면 테마</Text>
        <View style={styles.card}>
          {(['system', 'light', 'dark'] as ThemeMode[]).map((m, i) => (
            <TouchableOpacity
              key={m}
              style={[styles.themeRow, i === 2 && styles.themeRowLast]}
              onPress={() => setMode(m)}
            >
              <Text style={styles.rowTitle}>
                {m === 'system' ? '시스템 설정 따름' : m === 'light' ? '라이트' : '다크'}
              </Text>
              <Text style={styles.radio}>{mode === m ? '●' : '○'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 데이터 내보내기 */}
        <Text style={styles.section}>데이터 백업</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.rowBetween}
            onPress={() => onExport('json')}
            disabled={exporting !== null}
          >
            <View>
              <Text style={styles.rowTitle}>JSON 으로 내보내기</Text>
              <Text style={styles.rowSub}>전체 데이터 백업(앱 복원용)</Text>
            </View>
            {exporting === 'json' ? <ActivityIndicator color={colors.coral} /> : <Text style={styles.arrow}>›</Text>}
          </TouchableOpacity>
          <View style={styles.hr} />
          <TouchableOpacity
            style={styles.rowBetween}
            onPress={() => onExport('csv')}
            disabled={exporting !== null}
          >
            <View>
              <Text style={styles.rowTitle}>CSV 로 내보내기</Text>
              <Text style={styles.rowSub}>엑셀/구글시트에서 열기</Text>
            </View>
            {exporting === 'csv' ? <ActivityIndicator color={colors.coral} /> : <Text style={styles.arrow}>›</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: p.surface, paddingHorizontal: 25 },
    back: { paddingVertical: 8, alignSelf: 'flex-start' },
    backText: { color: p.textPrimary, fontSize: 16, fontWeight: '600' },
    title: { color: p.textPrimary, fontSize: 22, fontWeight: '700', marginTop: 8, marginBottom: 12 },
    section: { color: p.textPrimary, fontSize: 14, fontWeight: '700', marginTop: 20, marginBottom: 10, opacity: 0.7 },
    card: { backgroundColor: p.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
    rowBetween: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 14,
    },
    rowTitle: { color: p.textPrimary, fontSize: 16, fontWeight: '600' },
    rowSub: { color: p.textSecondary, fontSize: 13, marginTop: 3 },
    timeRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 14, borderTopWidth: 1, borderTopColor: p.cardBorder,
    },
    timeValue: { color: colors.coral, fontSize: 15, fontWeight: '700' },
    pickerDone: { alignItems: 'flex-end', paddingVertical: 8 },
    pickerDoneText: { color: colors.coral, fontSize: 15, fontWeight: '700' },
    themeRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: p.cardBorder,
    },
    themeRowLast: { borderBottomWidth: 0 },
    radio: { color: colors.coral, fontSize: 18 },
    arrow: { color: p.textPrimary, fontSize: 20 },
    hr: { height: 1, backgroundColor: p.cardBorder },
  });
