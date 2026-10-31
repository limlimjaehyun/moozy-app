/**
 * 무드 검색 화면 — 메모 텍스트(q) + 감정(emotion) 필터로 전체 기록에서 찾는다.
 * 결과를 탭하면 해당 날짜 수정 화면으로 이동.
 */
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { emotionImages } from '../assets';
import * as api from '../api/moozy';
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

const EMOTION_ORDER = ['happy', 'sad', 'tired', 'angry', 'surprised', 'excited', 'lethargic', 'anxious', 'calm'];

export default function SearchScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { navigate } = useNav();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [q, setQ] = useState('');
  const [emotion, setEmotion] = useState<string | null>(null);
  const [results, setResults] = useState<api.Mood[] | null>(null);
  const [loading, setLoading] = useState(false);
  const searchSeq = useRef(0);

  const runSearch = async (nextEmotion?: string | null) => {
    const em = nextEmotion !== undefined ? nextEmotion : emotion;
    if (!q.trim() && !em) {
      setResults([]);
      return;
    }
    setLoading(true);
    const seq = ++searchSeq.current;   // 늦게 도착한 이전 검색 결과가 덮어쓰지 않게
    try {
      const r = await api.searchMoods({
        q: q.trim() || undefined,
        emotion: em || undefined,
      });
      if (seq === searchSeq.current) setResults(r);
    } catch {
      if (seq === searchSeq.current) setResults([]);
    } finally {
      if (seq === searchSeq.current) setLoading(false);
    }
  };

  const toggleEmotion = (e: string) => {
    const next = emotion === e ? null : e;
    setEmotion(next);
    runSearch(next);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back}>
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>

      <Text style={styles.title}>기록 검색</Text>

      {/* 검색 입력 */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          placeholder="메모 내용으로 검색"
          placeholderTextColor={p.textSecondary}
          value={q}
          onChangeText={setQ}
          returnKeyType="search"
          onSubmitEditing={() => runSearch()}
        />
        <TouchableOpacity style={styles.searchBtn} onPress={() => runSearch()}>
          <Text style={styles.searchBtnText}>검색</Text>
        </TouchableOpacity>
      </View>

      {/* 감정 필터 칩 */}
      <View style={styles.chips}>
        {EMOTION_ORDER.map((e) => (
          <TouchableOpacity
            key={e}
            style={[styles.chip, emotion === e && styles.chipActive]}
            onPress={() => toggleEmotion(e)}
          >
            <Text style={[styles.chipText, emotion === e && styles.chipTextActive]}>
              {emotionLabels[e]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* 결과 */}
      {loading ? (
        <ActivityIndicator color={colors.coral} style={{ marginTop: 30 }} />
      ) : results === null ? (
        <Text style={styles.hint}>메모 내용이나 감정으로 지난 기록을 찾아보세요.</Text>
      ) : results.length === 0 ? (
        <Text style={styles.hint}>검색 결과가 없어요.</Text>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(m) => m.date}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() =>
                navigate({
                  name: 'writeNote',
                  emotion: item.emotion,
                  date: item.date,
                  initialNote: item.note,
                  edit: true,
                })
              }
            >
              {emotionImages[item.emotion] ? (
                <Image
                  source={emotionImages[item.emotion]}
                  style={styles.rowIcon}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.rowEmoji}>😌</Text>
              )}
              <View style={styles.rowBody}>
                <Text style={styles.rowDate}>
                  {item.date} · {item.emotion_label}
                </Text>
                <Text style={styles.rowNote} numberOfLines={1}>
                  {item.note}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: p.surface, paddingHorizontal: 25 },
    back: { paddingVertical: 8, alignSelf: 'flex-start' },
    backText: { color: p.textPrimary, fontSize: 16, fontWeight: '600' },
    title: { color: p.textPrimary, fontSize: 22, fontWeight: '700', marginTop: 8, marginBottom: 16 },
    searchRow: { flexDirection: 'row', gap: 8 },
    input: {
      flex: 1,
      backgroundColor: p.card,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 15,
      borderWidth: 1,
      borderColor: p.cardBorder,
      color: p.textPrimary,
    },
    searchBtn: {
      backgroundColor: colors.coral,
      borderRadius: 14,
      paddingHorizontal: 18,
      justifyContent: 'center',
    },
    searchBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 6 },
    chip: {
      borderWidth: 1.5,
      borderColor: colors.coral,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: 6,
    },
    chipActive: { backgroundColor: colors.coral },
    chipText: { color: colors.coral, fontSize: 13, fontWeight: '600' },
    chipTextActive: { color: '#fff' },
    hint: { color: p.textSecondary, marginTop: 40, textAlign: 'center', fontSize: 14 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: p.card,
      borderRadius: 14,
      padding: 12,
      marginTop: 10,
    },
    rowIcon: { width: 44, height: 44, borderRadius: 22 },
    rowEmoji: { width: 44, height: 44, borderRadius: 22, textAlign: 'center', textAlignVertical: 'center', backgroundColor: '#DDE4EA', fontSize: 25, paddingTop: 7 },
    rowBody: { flex: 1, marginLeft: 12 },
    rowDate: { color: p.textPrimary, fontSize: 13, fontWeight: '600' },
    rowNote: { color: p.textSecondary, fontSize: 14, marginTop: 3 },
  });
