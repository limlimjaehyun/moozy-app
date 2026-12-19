/**
 * 메모 작성 화면 — 웹(write_note.html + .css)을 그대로 재현.
 * 크림 배경, 코랄 원형 뒤로가기, 타이틀(위) → 원형 감정이미지 → 라벨 →
 * 밑줄 입력 → 하단 고정 '다음(저장)' 버튼. (저장/삭제는 API 로 처리)
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import { EntryRouteFields, useNav } from '../nav/Navigator';
import { entryDraft } from '../lib/entryDraft';
import { clearDraft, discardLocalChanges, getLocalMood, getOfflineState, persistDraft, resolveMoodConflict, retrySync, subscribeOffline } from '../lib/offline';
import { pendingSyncText } from '../lib/syncText';
import { charCount, isFutureDate, localYmd, MAX_CONTEXT, MAX_NOTE, validateEntry, type EntryErrors } from '../lib/entryRules';
import type { MoodDraft } from '../lib/offline';
import { Outcome, outcomeLabels } from '../types/reflection';
import { colors, emotionName, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';

// 저장 직후 서버 응답을 이만큼 기다린다. 넘기면 '이 기기에 저장됨 · 전송 대기'로 두고 홈으로 간다.
const SYNC_WAIT_MS = 8000;

/** 이 날 기록의 기기/서버 상태 문구. */
function syncLabel(status?: string): string | null {
  if (status === 'pending') return pendingSyncText(getOfflineState());
  if (status === 'conflict') return '다른 기기와 충돌 · 아래에서 선택 필요';
  if (status === 'validation_error') return '서버가 저장하지 못함 · 아래 안내 확인';
  return null;
}

export default function WriteNoteScreen(props: EntryRouteFields & { emotion: string }) {
  const { navigate, back, goHome } = useNav();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);
  const [draft, setDraft] = useState(() => entryDraft(props));
  const { date, emotion, note } = draft;
  const [saveError, setSaveError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [localMood, setLocalMood] = useState(() => getLocalMood(date));
  // 전송 상태(보내는 중·오프라인 등)가 바뀌어도 문구를 다시 그리도록 상태 묶음도 구독한다.
  const [, setSyncTick] = useState(0);
  useEffect(() => subscribeOffline(() => {
    setLocalMood(getLocalMood(date));
    setSyncTick((n) => n + 1);
  }), [date]);
  const [busy, setBusy] = useState(false);
  // 상태 갱신은 비동기라, 빠른 연속 클릭에도 저장이 한 번만 돌게 ref 로 막는다.
  const saving = useRef(false);
  const [errors, setErrors] = useState<EntryErrors>({});
  const isEdit = draft.edit ?? false;
  const displayName = user?.nickname || user?.username || '○○○';
  const future = isFutureDate(date);
  const noteCount = charCount(note);

  const update = (changes: Partial<MoodDraft>) => {
    const next = { ...draft, ...changes, updatedAt: Date.now() };
    setDraft(next);
    // 고치는 중에는 오류를 다시 계산해, 고친 칸의 안내가 바로 사라지게 한다.
    if (Object.keys(errors).length) {
      setErrors(validateEntry({ date: next.date, note: next.note, situation: next.situation, coping_action: next.coping_action }));
    }
    try {
      persistDraft(next);
      setSaveError('');
    } catch {
      setSaveError('기기 저장 공간을 확인해주세요. 지금 입력한 내용은 아직 이 기기에 보관되지 않았어요.');
    }
  };

  const onSave = async () => {
    if (saving.current) return;
    // 서버와 같은 규칙으로 먼저 확인한다. 입력은 자르지 않고 그대로 두고, 고칠 곳만 알려준다.
    const found = validateEntry({ date, note, situation: draft.situation, coping_action: draft.coping_action });
    setErrors(found);
    if (Object.keys(found).length) {
      // 칸별 안내는 각 입력란 아래에 있다. 여기서는 날짜처럼 칸이 없는 이유만 덧붙인다.
      setSaveError(found.date ?? '저장하지 못했어요. 위 입력란의 안내를 확인해 고쳐주세요. 입력한 내용은 그대로 있어요.');
      return;
    }
    saving.current = true;
    setBusy(true);
    setSaveError('');
    try {
      try { persistDraft(draft); } catch { /* 임시보관 실패는 저장을 막지 않는다(아래 저장이 기기 기록을 남긴다) */ }
      const saved = await api.saveMood(emotion, note.trim(), date, {
        situation: draft.situation?.trim() ?? '',
        coping_action: draft.coping_action?.trim() ?? '',
        outcome: draft.outcome ?? '',
      }, { baseUpdatedAt: draft.base_updated_at });
      // 기기 저장은 끝났다. 서버 결과를 잠시 기다려, 거절되면 이 화면에 남아 이유를 보여준다.
      if (saved.sync_status === 'pending') {
        await Promise.race([retrySync(), new Promise((r) => setTimeout(r, SYNC_WAIT_MS))]);
      }
      const after = getLocalMood(date) ?? saved;
      if (after.sync_status === 'conflict' || after.sync_status === 'validation_error') {
        setSaveError(after.sync_error ?? '저장 상태를 확인해주세요. 입력 내용은 이 기기에 보관돼 있어요.');
        return; // 임시보관을 지우지 않는다 → 입력 내용 보존
      }
      // synced, 또는 pending(네트워크 대기): 내용은 기기 기록·전송 대기열에 안전하게 있다.
      clearDraft(date);
      goHome();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '저장하지 못했어요. 입력 내용을 남겨두고 다시 시도해주세요.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const onRetry = async () => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await Promise.race([retrySync(), new Promise((r) => setTimeout(r, SYNC_WAIT_MS))]);
      if (getLocalMood(date)?.sync_status === 'pending') {
        setSaveError(`아직 서버에 보내지 못했어요. 기록은 이 기기에 안전하게 있어요. (${pendingSyncText(getOfflineState()).replace('이 기기에 저장됨 · ', '')})`);
      } else {
        setSaveError('');
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const onDelete = async () => {
    setBusy(true);
    try {
      await api.deleteMood(date);
      clearDraft(date);
      goHome();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '삭제하지 못했어요. 다시 시도해주세요.');
    } finally { setBusy(false); }
  };

  const resolve = async (choice: 'local' | 'server') => {
    setBusy(true);
    try {
      if (choice === 'local') {
        await api.saveMood(emotion, note, date, draft, { baseUpdatedAt: draft.base_updated_at });
      }
      await resolveMoodConflict(date, choice);
      clearDraft(date);
      goHome();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '선택을 저장하지 못했어요. 다시 시도해주세요.');
    } finally { setBusy(false); }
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
        {/* 뒤로가기 — 코랄 원형. 출발 화면(감정 선택·검색·캘린더·홈)으로 돌아간다. 입력은 임시보관에 남는다. */}
        <TouchableOpacity
          onPress={back}
          disabled={busy}
          style={styles.back}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        {/* 타이틀 */}
        <Text style={styles.title} accessibilityRole="header">
          {displayName}님의 {date === localYmd() ? `오늘(${date})` : date} 기록
        </Text>
        <Text style={styles.help}>감정만 남겨도 괜찮아요. 입력한 내용은 이 기기에 자동 보관돼요.</Text>
        {!!syncLabel(localMood?.sync_status) && (
          <View style={styles.statusRow}>
            <Text style={styles.statusText} accessibilityLiveRegion="polite">{syncLabel(localMood?.sync_status)}</Text>
            {localMood?.sync_status === 'pending' && (
              <TouchableOpacity onPress={onRetry} disabled={busy} accessibilityRole="button" accessibilityLabel="서버로 다시 보내기">
                <Text style={styles.retryText}>다시 보내기</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        {future && (
          <Text accessibilityRole="alert" style={styles.error}>
            아직 오지 않은 날짜예요. 이 날에는 기록할 수 없어요. 이 기기에 남은 변경이 있다면 아래에서 버릴 수 있어요.
          </Text>
        )}

        {/* 감정 이미지 (원형) */}
        {emotionImages[emotion] ? (
          <Image
            source={emotionImages[emotion]}
            style={styles.emotionImg}
            resizeMode="cover"
          />
        ) : (
          <View style={[styles.emotionImg, styles.neutralImg]}>
            <Text style={styles.neutralEmoji}>😌</Text>
          </View>
        )}

        {/* 감정 라벨 (코랄 테두리 pill) — 눌러서 감정을 바꿀 수 있다 */}
        <TouchableOpacity
          onPress={() => navigate({ name: 'selectEmotion', date, initialEmotion: emotion, initialNote: note, edit: isEdit })}
          disabled={busy}
          style={styles.emotionLabelWrap}
          accessibilityRole="button"
          accessibilityLabel={`감정: ${emotionName(emotion)}. 눌러서 바꾸기`}
        >
          <Text style={styles.emotionLabel}>{emotionName(emotion)}</Text>
        </TouchableOpacity>

        {/* 밑줄 입력 */}
        <TextInput
          style={styles.input}
          placeholder="무슨 일이 있었나요? 자유롭게 남겨주세요."
          placeholderTextColor={p.textSecondary}
          value={note}
          onChangeText={(value) => update({ note: value })}
          editable={!busy}
          multiline
          textAlignVertical="top"
          accessibilityLabel={`메모 (선택, ${MAX_NOTE}자까지)`}
        />
        {/* 글자수 카운터 — 서버와 같은 기준(코드포인트). 넘어도 자르지 않고 줄이도록 안내한다. */}
        <Text style={[styles.counter, noteCount > MAX_NOTE && styles.counterMax]}>
          {noteCount.toLocaleString()}/{MAX_NOTE.toLocaleString()}
        </Text>
        {!!errors.note && <Text style={styles.error}>{errors.note}</Text>}

        <Text style={styles.fieldTitle}>조금 더 돌아보기 · 선택</Text>
        <Text style={styles.help}>직접 남긴 상황과 행동을 모아, 반복되는 경험과 도움이 됐다고 느낀 시도를 인사이트에서 찾아볼 수 있어요.</Text>
        <Text style={styles.fieldLabel}>어떤 상황이었나요?</Text>
        <TextInput style={styles.contextInput} value={draft.situation ?? ''}
          onChangeText={(value) => update({ situation: value })} editable={!busy}
          accessibilityLabel={`어떤 상황이었나요? (선택, ${MAX_CONTEXT}자까지)`}
          placeholder="예: 퇴근 후, 시험 준비, 혼자 있는 시간" placeholderTextColor={p.textSecondary} />
        {!!errors.situation && <Text style={styles.error}>{errors.situation}</Text>}
        <Text style={styles.fieldLabel}>무엇을 해봤나요?</Text>
        <TextInput style={styles.contextInput} value={draft.coping_action ?? ''}
          onChangeText={(value) => update({ coping_action: value })} editable={!busy}
          accessibilityLabel={`무엇을 해봤나요? (선택, ${MAX_CONTEXT}자까지)`}
          placeholder="예: 10분 산책, 친구와 통화" placeholderTextColor={p.textSecondary} />
        {!!errors.coping_action && <Text style={styles.error}>{errors.coping_action}</Text>}
        <Text style={styles.fieldLabel}>그 뒤에는 어땠나요?</Text>
        <View style={styles.outcomes} accessibilityRole="radiogroup" accessibilityLabel="그 뒤에는 어땠나요?">
          {(Object.keys(outcomeLabels) as Outcome[]).map((value) => (
            <TouchableOpacity key={value} accessibilityRole="radio"
              accessibilityState={{ checked: (draft.outcome ?? '') === value }} disabled={busy}
              aria-checked={(draft.outcome ?? '') === value}
              accessibilityLabel={outcomeLabels[value]}
              onPress={() => update({ outcome: value })}
              style={[styles.outcome, (draft.outcome ?? '') === value && styles.outcomeActive]}>
              <Text style={[styles.outcomeText, (draft.outcome ?? '') === value && styles.outcomeTextActive]}>{outcomeLabels[value]}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.help}>결과는 나중에 돌아와서 남겨도 돼요.</Text>

        {localMood?.sync_status === 'conflict' && (
          <View style={styles.conflictBox}>
            <Text style={styles.fieldTitle}>다른 기기에서 바뀐 기록이 있어요</Text>
            <Text style={styles.help}>위 입력창은 이 기기의 내용이에요. 서버 기록과 비교해서 남길 내용을 선택해주세요.</Text>
            <Text style={styles.fieldLabel}>서버 기록</Text>
            <Text style={styles.help}>{localMood.conflict_current
              ? `${emotionName(localMood.conflict_current.emotion, localMood.conflict_current.emotion_label)} · ${localMood.conflict_current.note}\n상황: ${localMood.conflict_current.situation || '없음'}\n시도: ${localMood.conflict_current.coping_action || '없음'}\n결과: ${outcomeLabels[localMood.conflict_current.outcome ?? '']}`
              : '서버에서는 이 기록이 삭제됐어요.'}</Text>
            <TouchableOpacity onPress={() => resolve('local')} disabled={busy} style={styles.conflictButton}><Text style={styles.outcomeText}>이 기기의 내용으로 저장</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => resolve('server')} disabled={busy} style={styles.conflictButton}><Text style={styles.outcomeText}>서버 내용 사용 · 이 기기 변경 버리기</Text></TouchableOpacity>
          </View>
        )}
        {localMood?.sync_status === 'validation_error' && (
          <View style={styles.conflictBox}>
            <Text style={styles.fieldTitle}>서버가 이 기록을 저장하지 못했어요</Text>
            <Text style={styles.help}>{localMood.sync_error ?? '내용을 고쳐 다시 저장하거나, 이 기기의 변경을 버릴 수 있어요.'}</Text>
            <Text style={styles.help}>위 내용을 고친 뒤 '기록 저장'을 누르면 다시 보내요.</Text>
            <TouchableOpacity
              onPress={() => { discardLocalChanges(date); clearDraft(date); goHome(); }}
              disabled={busy}
              style={styles.conflictButton}
              accessibilityRole="button"
            >
              <Text style={styles.outcomeText}>이 기기 변경 버리기 · 서버 내용 사용</Text>
            </TouchableOpacity>
          </View>
        )}
        {!!saveError && <Text accessibilityRole="alert" style={styles.error}>{saveError}</Text>}

        {/* 편집 모드면 삭제 링크 */}
        {isEdit && (
          <TouchableOpacity style={styles.deleteButton} onPress={() => setDeleteConfirm(true)} disabled={busy}>
            <Text style={styles.deleteText}>이 기록 삭제</Text>
          </TouchableOpacity>
        )}
        {deleteConfirm && <View style={styles.conflictBox}>
          <Text style={styles.help}>이 날의 기록을 삭제할까요? 연결되면 서버에도 반영돼요.</Text>
          <TouchableOpacity onPress={onDelete} disabled={busy}><Text style={styles.deleteText}>삭제하기</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setDeleteConfirm(false)} disabled={busy}><Text style={styles.fieldLabel}>취소</Text></TouchableOpacity>
        </View>}
      </ScrollView>

      {/* 하단 고정 '다음(저장)' 버튼 */}
      <TouchableOpacity
        style={[styles.nextBtn, { bottom: insets.bottom + 24 }, (busy || future) && styles.disabled]}
        activeOpacity={0.9}
        onPress={onSave}
        disabled={busy || future}
        accessibilityRole="button"
        accessibilityLabel={busy ? '저장 중' : '기록 저장'}
        accessibilityState={{ disabled: busy || future, busy }}
        aria-disabled={busy || future}
        aria-busy={busy}
      >
        {busy ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.nextText}>기록 저장</Text>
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
  help: { fontSize: 13, lineHeight: 21, color: p.textSecondary, marginTop: 8 },
  fieldTitle: { fontSize: 17, fontWeight: '700', color: p.textPrimary, marginTop: 24 },
  fieldLabel: { fontSize: 14, fontWeight: '600', color: p.textPrimary, marginTop: 18, marginBottom: 8 },
  contextInput: { padding: 12, borderWidth: 1, borderColor: p.cardBorder, borderRadius: 12, color: p.textPrimary, fontSize: 15 },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  outcome: { paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: colors.coral, borderRadius: 20 },
  outcomeActive: { backgroundColor: colors.coral },
  outcomeText: { color: p.textPrimary, fontSize: 13 },
  outcomeTextActive: { color: '#fff' },
  conflictBox: { marginTop: 20, padding: 14, borderWidth: 1, borderColor: colors.coral, borderRadius: 12 },
  conflictButton: { padding: 12, marginTop: 10, borderWidth: 1, borderColor: colors.coral, borderRadius: 10 },
  error: { color: p.isDark ? '#FF9A8F' : '#B32C28', marginTop: 16, fontSize: 14, lineHeight: 21 },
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
  neutralImg: { backgroundColor: '#DDE4EA', alignItems: 'center', justifyContent: 'center' },
  neutralEmoji: { fontSize: 74 },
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
  // 웹 .note-input: 밑줄만, 16px. 좁은 화면에서도 여러 줄이 보이게 최소 높이를 둔다.
  input: {
    marginTop: 30,
    minHeight: 132,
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
  emotionLabelWrap: { alignSelf: 'center' },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 10 },
  statusText: { color: p.textPrimary, fontSize: 13, fontWeight: '600' },
  retryText: { color: colors.coral, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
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
