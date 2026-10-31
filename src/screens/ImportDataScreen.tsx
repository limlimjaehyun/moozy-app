/** JSON 백업을 미리 검증한 뒤 계정으로 복원하는 화면. */
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as api from '../api/moozy';
import { colors } from '../theme';

export default function ImportDataScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [raw, setRaw] = useState('');
  const [conflict, setConflict] = useState<'skip' | 'replace'>('skip');
  const [parsed, setParsed] = useState<api.ImportMoodItem[] | null>(null);
  const [result, setResult] = useState<api.ImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  const parseBackup = () => {
    try {
      const value = JSON.parse(raw);
      const moods = Array.isArray(value) ? value : value?.moods;
      if (!Array.isArray(moods) || moods.length === 0) throw new Error('moods 배열이 없어요.');
      // 상황/행동/결과도 함께 복원한다(빠뜨리면 '덮어쓰기'에서 기존 값까지 지워진다).
      const normalized: api.ImportMoodItem[] = moods.map((m) => ({
        date: String(m.date ?? ''),
        emotion: String(m.emotion ?? ''),
        note: String(m.note ?? ''),
        situation: String(m.situation ?? ''),
        coping_action: String(m.coping_action ?? ''),
        outcome: String(m.outcome ?? ''),
      }));
      setParsed(normalized);
      setBusy(true);
      api.importMoods(normalized, { conflict, dryRun: true })
        .then(setResult)
        .catch((e) => Alert.alert('검증 실패', e?.message ?? '백업 형식을 확인해주세요.'))
        .finally(() => setBusy(false));
    } catch (e) {
      Alert.alert('JSON을 읽을 수 없어요', e instanceof Error ? e.message : '백업 내용을 확인해주세요.');
    }
  };

  const restore = () => {
    if (!parsed || !result) return;
    Alert.alert(
      conflict === 'replace' ? '기존 기록을 덮어쓸까요?' : '기록을 복원할까요?',
      conflict === 'replace'
        ? '같은 날짜의 기록은 백업 내용으로 바뀝니다.'
        : '같은 날짜의 기존 기록은 건너뜁니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '복원하기',
          onPress: async () => {
            setBusy(true);
            try {
              const done = await api.importMoods(parsed, { conflict, dryRun: false });
              setResult(done);
              Alert.alert('복원 완료', `${done.created + done.replaced}건을 가져왔어요.`);
            } catch (e) {
              Alert.alert('복원 실패', e instanceof Error ? e.message : '잠시 후 다시 시도해주세요.');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  const styles = useMemo(() => makeStyles(), []);
  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <Text style={styles.title}>백업 복원</Text>
        <Text style={styles.help}>
          MOOZY에서 내보낸 JSON 파일의 내용을 붙여 넣으세요. 먼저 검증한 뒤 복원합니다.
        </Text>
        <TextInput
          value={raw}
          onChangeText={(value) => { setRaw(value); setParsed(null); setResult(null); }}
          style={styles.input}
          multiline
          placeholder={'{"moods":[{"date":"2026-01-01","emotion":"happy","note":"..."}]}' }
          placeholderTextColor="#9AA0A8"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Text style={styles.section}>같은 날짜가 이미 있으면</Text>
        <View style={styles.choiceRow}>
          {(['skip', 'replace'] as const).map((value) => (
            <TouchableOpacity
              key={value}
              style={[styles.choice, conflict === value && styles.choiceActive]}
              onPress={() => { setConflict(value); setResult(null); }}
            >
              <Text style={[styles.choiceText, conflict === value && styles.choiceTextActive]}>
                {value === 'skip' ? '건너뛰기' : '덮어쓰기'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity style={styles.primary} onPress={parseBackup} disabled={busy || !raw.trim()}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>먼저 검증하기</Text>}
        </TouchableOpacity>
        {result && (
          <View style={styles.result}>
            <Text style={styles.resultTitle}>{result.valid}건을 확인했어요</Text>
            <Text style={styles.resultLine}>새로 추가: {result.created} · 덮어쓰기: {result.replaced} · 건너뜀: {result.skipped}</Text>
            {result.errors.length > 0 && (
              <Text style={styles.errorLine}>문제 있는 항목 {result.errors.length}건은 가져오지 않아요.</Text>
            )}
            <TouchableOpacity style={styles.restore} onPress={restore} disabled={busy || result.errors.length === result.valid}>
              <Text style={styles.primaryText}>복원하기</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navy, paddingHorizontal: 25 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.textGray, fontSize: 16, fontWeight: '600' },
  title: { color: '#fff', fontSize: 23, fontWeight: '800', marginTop: 8 },
  help: { color: colors.textGray, fontSize: 13, lineHeight: 20, marginTop: 10 },
  input: { minHeight: 190, marginTop: 18, backgroundColor: '#fff', borderRadius: 14, padding: 14, color: colors.navyMid, textAlignVertical: 'top', fontSize: 13 },
  section: { color: colors.textGray, fontSize: 14, fontWeight: '700', marginTop: 18, marginBottom: 8 },
  choiceRow: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1, borderWidth: 1.5, borderColor: colors.coral, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  choiceActive: { backgroundColor: colors.coral },
  choiceText: { color: colors.coral, fontWeight: '700' },
  choiceTextActive: { color: '#fff' },
  primary: { backgroundColor: colors.coral, borderRadius: 14, alignItems: 'center', paddingVertical: 14, marginTop: 18 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  result: { backgroundColor: 'rgba(255,244,241,0.12)', borderRadius: 14, padding: 15, marginTop: 16 },
  resultTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  resultLine: { color: colors.textGray, fontSize: 13, marginTop: 7 },
  errorLine: { color: '#FFB7A6', fontSize: 12, marginTop: 7 },
  restore: { backgroundColor: colors.navyMid, borderRadius: 12, alignItems: 'center', paddingVertical: 12, marginTop: 14 },
});
