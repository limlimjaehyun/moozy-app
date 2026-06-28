/**
 * 메모 작성 화면 — 선택한 감정에 메모를 달아 저장한다(POST /moods).
 * 저장 성공 시 홈으로 돌아간다. 같은 날짜면 백엔드가 덮어쓰기(upsert).
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { emotionImages } from '../assets';
import * as api from '../api/moozy';
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels } from '../theme';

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
  const [note, setNote] = useState(initialNote ?? '');
  const [busy, setBusy] = useState(false);
  const isEdit = initialNote !== undefined; // 기존 기록 편집 모드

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
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.inner}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity
          onPress={() => navigate({ name: 'selectEmotion', date })}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <View style={styles.emotionWrap}>
          <Image
            source={emotionImages[emotion]}
            style={styles.emotionImg}
            resizeMode="contain"
          />
          <Text style={styles.emotionLabel}>{emotionLabels[emotion]}</Text>
        </View>

        <Text style={styles.title}>오늘은 어떤 하루였나요?</Text>

        <TextInput
          style={styles.input}
          placeholder="오늘의 무드를 한 줄로 남겨보세요"
          placeholderTextColor="#999"
          value={note}
          onChangeText={setNote}
          multiline
          autoFocus
        />

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.button, busy && styles.buttonDisabled]}
            onPress={onSave}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.buttonText}>
                {isEdit ? '수정하기' : '저장하기'}
              </Text>
            )}
          </TouchableOpacity>

          {isEdit && (
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={onDelete}
              disabled={busy}
            >
              <Text style={styles.deleteText}>삭제</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.creamBg },
  inner: { flex: 1, padding: 24 },
  back: { paddingVertical: 8 },
  backText: { color: colors.navyMid, fontSize: 16, fontWeight: '600' },
  emotionWrap: { alignItems: 'center', marginTop: 8, marginBottom: 24 },
  emotionImg: { width: 120, height: 120, marginBottom: 10 },
  emotionLabel: {
    color: colors.coral,
    fontSize: 16,
    fontWeight: '700',
    borderWidth: 2,
    borderColor: colors.coral,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 4,
  },
  title: {
    color: colors.navyMid,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    fontSize: 16,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  actions: { marginTop: 'auto' },
  button: {
    backgroundColor: colors.coral,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: colors.white, fontSize: 18, fontWeight: '700' },
  deleteButton: { paddingVertical: 14, alignItems: 'center' },
  deleteText: { color: '#C0392B', fontSize: 15, fontWeight: '600' },
});
