/**
 * 무드 검색 화면 — 메모 텍스트(q) + 감정(emotion) 필터로 전체 기록에서 찾는다.
 * 결과를 탭하면 해당 날짜 수정 화면으로 이동.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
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
import { useAuth } from '../auth/AuthContext';
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, emotionName, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

const EMOTION_ORDER = ['happy', 'sad', 'tired', 'angry', 'surprised', 'excited', 'lethargic', 'anxious', 'calm'];

// 검색 → 기록 수정 → 뒤로 왔을 때 검색어·필터·결과·스크롤을 되살린다.
// 메모리에만 두고, 계정이 바뀌면 버린다(다른 계정에 이전 계정의 검색 결과가 보이지 않게).
type SearchMemo = { account: string; q: string; emotion: string | null; results: api.Mood[] | null; offset: number; searchedQ: string };
let memo: SearchMemo | null = null;

function syncNote(status?: string): string | null {
  if (status === 'pending') return '이 기기에 저장됨 · 서버 전송 대기';
  if (status === 'conflict') return '다른 기기와 충돌 · 선택 필요';
  if (status === 'validation_error') return '서버가 저장하지 못함 · 열어서 확인';
  return null;
}

export default function SearchScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { navigate } = useNav();
  const { user } = useAuth();
  const account = user?.username ?? '';
  const restored = memo && memo.account === account ? memo : null;
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [q, setQ] = useState(restored?.q ?? '');
  const [emotion, setEmotion] = useState<string | null>(restored?.emotion ?? null);
  const [results, setResults] = useState<api.Mood[] | null>(restored?.results ?? null);
  const [loading, setLoading] = useState(false);
  const searchSeq = useRef(0);
  const offset = useRef(restored?.offset ?? 0);
  const searchedQ = useRef(restored?.searchedQ ?? '');
  const listRef = useRef<FlatList<api.Mood>>(null);
  const scrollRestored = useRef(false);

  useEffect(() => {
    memo = { account, q, emotion, results, offset: offset.current, searchedQ: searchedQ.current };
  });

  const runSearch = async (nextEmotion?: string | null, opts: { quiet?: boolean; query?: string } = {}) => {
    const em = nextEmotion !== undefined ? nextEmotion : emotion;
    const query = (opts.query ?? q).trim();
    if (!query && !em) {
      setResults([]);
      return;
    }
    if (!opts.quiet) setLoading(true);
    const seq = ++searchSeq.current;   // 늦게 도착한 이전 검색 결과가 덮어쓰지 않게
    try {
      const r = await api.searchMoods({
        q: query || undefined,
        emotion: em || undefined,
      });
      if (seq === searchSeq.current) { setResults(r); searchedQ.current = query; }
    } catch {
      if (seq === searchSeq.current && !opts.quiet) setResults([]);
    } finally {
      if (seq === searchSeq.current) setLoading(false);
    }
  };

  // 수정 화면에서 돌아왔다면, 보이던 결과를 그대로 두고 조용히 다시 조회해 바뀐 내용을 반영한다.
  useEffect(() => {
    if (restored?.results) void runSearch(restored.emotion, { quiet: true, query: restored.searchedQ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleEmotion = (e: string) => {
    const next = emotion === e ? null : e;
    setEmotion(next);
    runSearch(next);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로 가기">
        <Text style={styles.backText}>‹ 뒤로</Text>
      </TouchableOpacity>

      <Text style={styles.title} accessibilityRole="header">기록 검색</Text>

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
          accessibilityLabel="메모 내용으로 검색"
        />
        <TouchableOpacity style={styles.searchBtn} onPress={() => runSearch()} accessibilityRole="button" accessibilityLabel="검색">
          <Text style={styles.searchBtnText}>검색</Text>
        </TouchableOpacity>
      </View>

      {/* 감정 필터 칩 */}
      <View style={styles.chips} accessibilityLabel="감정 필터">
        {EMOTION_ORDER.map((e) => (
          <TouchableOpacity
            key={e}
            style={[styles.chip, emotion === e && styles.chipActive]}
            onPress={() => toggleEmotion(e)}
            accessibilityRole="button"
            accessibilityLabel={`${emotionLabels[e]} 감정만 보기`}
            accessibilityState={{ selected: emotion === e }}
            aria-pressed={emotion === e}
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
          ref={listRef}
          data={results}
          keyExtractor={(m) => m.date}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
          onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            // 돌아왔을 때 한 번만 이전 스크롤 위치로 옮긴다.
            if (scrollRestored.current || !offset.current) return;
            scrollRestored.current = true;
            listRef.current?.scrollToOffset({ offset: offset.current, animated: false });
          }}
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
              accessibilityRole="button"
              accessibilityLabel={`${item.date} ${emotionName(item.emotion, item.emotion_label)} 기록 열기`}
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
                  {item.date} · {emotionName(item.emotion, item.emotion_label)}
                </Text>
                <Text style={styles.rowNote} numberOfLines={1}>
                  {item.note}
                </Text>
                {!!syncNote(item.sync_status) && <Text style={styles.rowSync}>{syncNote(item.sync_status)}</Text>}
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
    rowSync: { color: colors.coral, fontSize: 12, fontWeight: '600', marginTop: 3 },
  });
