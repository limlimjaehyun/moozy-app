/**
 * 설정 화면 — 리마인더 알림(#3), 데이터 내보내기(#4), 화면 테마(#9).
 * 마이페이지에서 진입한다.
 */
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as api from '../api/moozy';
import {
  cancelReminder,
  getReminderSetting,
  scheduleDailyReminder,
} from '../lib/notifications';
import { useTheme } from '../theme/ThemeContext';
import { colors } from '../theme';

// 리마인더 시각 프리셋(시간 선택 UI 대체 — 간단/안정).
const TIME_PRESETS = [
  { label: '아침 9시', hour: 9, minute: 0 },
  { label: '점심 12시', hour: 12, minute: 0 },
  { label: '저녁 9시', hour: 21, minute: 0 },
  { label: '밤 11시', hour: 23, minute: 0 },
];

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { mode, setMode } = useTheme();

  const [reminderOn, setReminderOn] = useState(false);
  const [reminderTime, setReminderTime] = useState({ hour: 21, minute: 0 });
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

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

  const pickTime = async (hour: number, minute: number) => {
    setReminderTime({ hour, minute });
    if (reminderOn) {
      await scheduleDailyReminder(hour, minute);
    }
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const data = await api.exportMoodsJson();
      const text = JSON.stringify(data, null, 2);
      // 공유 시트로 내보내기(파일 저장/메일/메모 앱 등으로 전달).
      await Share.share({
        title: 'MOOZY 무드 백업',
        message: text,
      });
    } catch {
      Alert.alert('내보내기 실패', '잠시 후 다시 시도해주세요.');
    } finally {
      setExporting(false);
    }
  };

  const fmtTime = (h: number, m: number) =>
    `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>
      <Text style={styles.title}>설정</Text>

      <ScrollView showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        {/* 리마인더 */}
        <Text style={styles.section}>매일 기록 알림</Text>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.rowTitle}>리마인더</Text>
              <Text style={styles.rowSub}>
                {reminderOn ? `${fmtTime(reminderTime.hour, reminderTime.minute)}에 알림` : '꺼짐'}
              </Text>
            </View>
            {busy ? (
              <ActivityIndicator color={colors.coral} />
            ) : (
              <Switch
                value={reminderOn}
                onValueChange={toggleReminder}
                trackColor={{ true: colors.coral }}
                thumbColor="#fff"
              />
            )}
          </View>
          {reminderOn && (
            <View style={styles.presets}>
              {TIME_PRESETS.map((p) => {
                const active = p.hour === reminderTime.hour && p.minute === reminderTime.minute;
                return (
                  <TouchableOpacity
                    key={p.label}
                    style={[styles.preset, active && styles.presetActive]}
                    onPress={() => pickTime(p.hour, p.minute)}
                  >
                    <Text style={[styles.presetText, active && styles.presetTextActive]}>
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* 테마 */}
        <Text style={styles.section}>화면 테마</Text>
        <View style={styles.card}>
          {(['system', 'light', 'dark'] as const).map((m) => (
            <TouchableOpacity
              key={m}
              style={styles.themeRow}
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
        <Text style={styles.section}>데이터</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.rowBetween} onPress={onExport} disabled={exporting}>
            <View>
              <Text style={styles.rowTitle}>내 기록 내보내기</Text>
              <Text style={styles.rowSub}>JSON 백업 파일로 공유/저장</Text>
            </View>
            {exporting ? <ActivityIndicator color={colors.coral} /> : <Text style={styles.arrow}>›</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream, paddingHorizontal: 25 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.navyMid, fontSize: 16, fontWeight: '600' },
  title: { color: colors.navyMid, fontSize: 22, fontWeight: '700', marginTop: 8, marginBottom: 12 },
  section: { color: colors.navyMid, fontSize: 14, fontWeight: '700', marginTop: 20, marginBottom: 10, opacity: 0.7 },
  card: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 6 },
  rowBetween: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14,
  },
  rowTitle: { color: colors.navyMid, fontSize: 16, fontWeight: '600' },
  rowSub: { color: '#999', fontSize: 13, marginTop: 3 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 14, paddingTop: 4 },
  preset: {
    borderWidth: 1.5, borderColor: colors.coral, borderRadius: 18,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  presetActive: { backgroundColor: colors.coral },
  presetText: { color: colors.coral, fontSize: 13, fontWeight: '600' },
  presetTextActive: { color: '#fff' },
  themeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3E9E5',
  },
  radio: { color: colors.coral, fontSize: 18 },
  arrow: { color: colors.navyMid, fontSize: 20 },
});
