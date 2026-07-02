/**
 * 메모 작성 화면 — 웹(write_note.html + .css)을 그대로 재현.
 * 크림 배경, 코랄 원형 뒤로가기, 타이틀(위) → 원형 감정이미지 → 라벨 →
 * 밑줄 입력 → 하단 고정 '다음(저장)' 버튼. (저장/삭제는 API 로 처리)
 */
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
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
import { colors, emotionLabels, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

// 메모 최대 길이(캘린더 팝업/목록에서 깨지지 않게 상한을 둔다).
const MAX_NOTE = 200;

export default function WriteNoteScreen({
  emotion,
  date,
  initialNote,
}: {
  emotion: string;
  date?: string;
  initialNote?: string;
}) {
  const { navigate, goHome } = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [note, setNote] = useState(initialNote ?? '');
  const [busy, setBusy] = useState(false);
  const isEdit = initialNote !== undefined; // 기존 기록 편집 모드
  const displayName = user?.nickname || user?.username || '○○○';

  const onSave = async () => {
    if (!note.trim()) {
      Alert.alert('메모를 입력해주세요.');
      return;
    }
    setBusy(true);
    try {
      await api.saveMood(emotion, note.trim(), date);
      goHome();
    } catch {
      Alert.alert('저장에 실패했어요', '잠시 후 다시 시도해주세요.');
    } finally {
      setBusy(false);
    }
  };

  const onDelete = () => {
    if (!date) return;
    Alert.alert('기록을 삭제할까요?', '이 날의 무드 기록이 사라져요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await api.deleteMood(date);
            goHome();
          } catch {
            Alert.alert('삭제에 실패했어요', '잠시 후 다시 시도해주세요.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.inner,
          { paddingTop: insets.top + 15, paddingBottom: insets.bottom + 120 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* 뒤로가기 — 코랄 원형 */}
        <TouchableOpacity
          onPress={() => navigate({ name: 'selectEmotion', date })}
          style={styles.back}
          activeOpacity={0.8}
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        {/* 타이틀 */}
        <Text style={styles.title}>
          {displayName}님이 느낀 오늘의 감정을{'\n'}한줄/두줄로 짧게 써주세요!
        </Text>

        {/* 감정 이미지 (원형) */}
        <Image
          source={emotionImages[emotion]}
          style={styles.emotionImg}
          resizeMode="cover"
        />

        {/* 감정 라벨 (코랄 테두리 pill) */}
        <Text style={styles.emotionLabel}>{emotionLabels[emotion]}</Text>

        {/* 밑줄 입력 */}
        <TextInput
          style={styles.input}
          placeholder="입력해주세요"
          placeholderTextColor={p.textSecondary}
          value={note}
          onChangeText={setNote}
          autoFocus
          multiline
          maxLength={MAX_NOTE}
        />
        {/* 글자수 카운터 */}
        <Text style={[styles.counter, note.length >= MAX_NOTE && styles.counterMax]}>
          {note.length}/{MAX_NOTE}
        </Text>

        {/* 편집 모드면 삭제 링크 */}
        {isEdit && (
          <TouchableOpacity style={styles.deleteButton} onPress={onDelete} disabled={busy}>
            <Text style={styles.deleteText}>이 기록 삭제</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      {/* 하단 고정 '다음(저장)' 버튼 */}
      <TouchableOpacity
        style={[styles.nextBtn, { bottom: insets.bottom + 24 }, busy && styles.disabled]}
        activeOpacity={0.9}
        onPress={onSave}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.nextText}>{isEdit ? '수정' : '다음'}</Text>
        )}
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
  // 웹 .phone: #FFE8E3(라이트) / 다크 표면
  container: { flex: 1, backgroundColor: p.isDark ? p.surfaceAlt : colors.creamBg },
  inner: { paddingHorizontal: 25 },
  // 웹 .emotion-back: 40 원형 코랄 + 그림자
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
  // 웹 .emotion-title: 18px 700 #1A2B4B, line 1.4
  title: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 25,
    marginTop: 12,
  },
  // 웹 .emotion-img: 180 원형, margin 40 auto 70, 그림자
  emotionImg: {
    width: 180,
    height: 180,
    borderRadius: 90,
    alignSelf: 'center',
    marginTop: 40,
    marginBottom: 20,
    shadowColor: 'rgba(100,0,0,1)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 6,
  },
  // 웹 .emotion-label: 코랄 테두리 pill, 가운데
  emotionLabel: {
    alignSelf: 'center',
    fontSize: 18,
    fontWeight: '600',
    color: colors.coral,
    borderWidth: 2,
    borderColor: colors.coral,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 22,
    overflow: 'hidden',
  },
  // 웹 .note-input: 밑줄만, 16px
  input: {
    marginTop: 30,
    borderBottomWidth: 2,
    borderBottomColor: p.cardBorder,
    paddingVertical: 10,
    fontSize: 16,
    color: p.textPrimary,
  },
  counter: {
    alignSelf: 'flex-end',
    marginTop: 6,
    fontSize: 12,
    color: p.textSecondary,
  },
  counterMax: { color: colors.coral, fontWeight: '700' },
  deleteButton: { marginTop: 24, alignItems: 'center' },
  deleteText: { color: '#C0392B', fontSize: 14, fontWeight: '600' },
  // 웹 .emotion-next-btn: 하단 고정, 코랄, 80%, radius 22, 20px
  nextBtn: {
    position: 'absolute',
    left: '10%',
    right: '10%',
    backgroundColor: colors.coral,
    paddingVertical: 18,
    borderRadius: 22,
    alignItems: 'center',
  },
  disabled: { opacity: 0.6 },
  nextText: { color: '#fff', fontSize: 20, fontWeight: '600' },
});
