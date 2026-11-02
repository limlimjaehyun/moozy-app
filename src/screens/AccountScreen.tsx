/**
 * 계정 관리 화면(로그인 상태) — 비밀번호 변경 + 회원 탈퇴.
 * 마이페이지에서 진입한다. 탈퇴 시 계정과 모든 무드 기록이 삭제된다.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { confirmAction, notify } from '../lib/dialog';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../api/client';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { eraseOfflineAccount } from '../lib/offline';
import { colors, ThemePalette } from '../theme';
import { useThemedColors } from '../theme/ThemeContext';
import { useMemo } from 'react';

export default function AccountScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [busy, setBusy] = useState(false);

  const onChangePw = async () => {
    if (newPw.length < 8) {
      notify('비밀번호는 8자 이상이어야 해요.');
      return;
    }
    if (newPw !== newPw2) {
      notify('새 비밀번호가 일치하지 않아요.');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(curPw, newPw);
      notify('완료', '비밀번호가 변경되었어요.');
      setCurPw('');
      setNewPw('');
      setNewPw2('');
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        notify('변경 실패', '현재 비밀번호가 올바르지 않아요.');
      } else {
        notify('변경 실패', '잠시 후 다시 시도해주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async () => {
    // 확인 다이얼로그 후, 아래 '현재 비밀번호' 칸(curPw)으로 본인 확인해 삭제한다.
    // (플랫폼 공통 동작: Alert.prompt 는 iOS 전용이라 쓰지 않는다. 웹은 브라우저 확인창.)
    const ok = await confirmAction({
      title: '회원 탈퇴',
      message: '계정과 모든 무드 기록이 영구 삭제돼요. 정말 진행할까요?\n(아래 "현재 비밀번호" 칸에 비밀번호를 입력한 상태여야 해요.)',
      confirmText: '탈퇴',
      destructive: true,
    });
    if (ok) await doDelete(curPw);
  };

  const doDelete = async (pw: string) => {
    setBusy(true);
    try {
      await api.deleteAccount(pw || undefined);
      // 서버에서 계정이 지워졌으면 이 기기에 남은 일기·임시저장·대기 작업도 지운다.
      // (남겨두면 같은 이메일로 다시 가입했을 때 예전 기록이 새 계정에 올라간다.)
      if (user?.username) {
        try { eraseOfflineAccount(user.username); } catch { /* 기기 저장소 오류는 탈퇴를 막지 않는다 */ }
      }
      notify('탈퇴 완료', '그동안 이용해주셔서 감사해요.');
      await signOut();
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        notify('탈퇴 실패', '비밀번호가 올바르지 않아요. (아래 현재 비밀번호 칸에 입력 후 다시 시도)');
      } else {
        notify('탈퇴 실패', '잠시 후 다시 시도해주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={[styles.inner, { paddingTop: insets.top + 15 }]}>
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title}>계정 관리</Text>
        <Text style={styles.userLine}>{user?.nickname || user?.username}</Text>

        {/* 비밀번호 변경 */}
        <Text style={styles.sectionTitle}>비밀번호 변경</Text>
        <TextInput
          style={styles.input}
          placeholder="현재 비밀번호"
          placeholderTextColor={p.textSecondary}
          secureTextEntry
          value={curPw}
          onChangeText={setCurPw}
        />
        <TextInput
          style={styles.input}
          placeholder="새 비밀번호 (8자 이상)"
          placeholderTextColor={p.textSecondary}
          secureTextEntry
          value={newPw}
          onChangeText={setNewPw}
        />
        <TextInput
          style={styles.input}
          placeholder="새 비밀번호 확인"
          placeholderTextColor={p.textSecondary}
          secureTextEntry
          value={newPw2}
          onChangeText={setNewPw2}
        />
        <TouchableOpacity
          style={[styles.button, busy && styles.disabled]}
          onPress={onChangePw}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>비밀번호 변경</Text>}
        </TouchableOpacity>

        <View style={styles.divider} />

        {/* 회원 탈퇴 */}
        <Text style={styles.sectionTitle}>회원 탈퇴</Text>
        <Text style={styles.warnText}>
          탈퇴하면 계정과 지금까지의 모든 무드 기록이 영구히 삭제되며 복구할 수 없어요.
        </Text>
        <TouchableOpacity style={styles.deleteBtn} onPress={onDelete} disabled={busy}>
          <Text style={styles.deleteText}>회원 탈퇴</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: p.surface },
    inner: { paddingHorizontal: 25, paddingBottom: 40 },
    back: { paddingVertical: 8, alignSelf: 'flex-start' },
    backText: { color: p.textPrimary, fontSize: 16, fontWeight: '600' },
    title: { color: p.textPrimary, fontSize: 22, fontWeight: '700', marginTop: 8 },
    userLine: { color: colors.coral, fontSize: 15, fontWeight: '600', marginTop: 6, marginBottom: 20 },
    sectionTitle: { color: p.textPrimary, fontSize: 16, fontWeight: '700', marginTop: 16, marginBottom: 12 },
    input: {
      backgroundColor: p.card,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 14,
      fontSize: 15,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: p.cardBorder,
      color: p.textPrimary,
    },
    button: {
      backgroundColor: colors.coral,
      borderRadius: 16,
      paddingVertical: 15,
      alignItems: 'center',
      marginTop: 4,
    },
    disabled: { opacity: 0.6 },
    buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
    divider: { height: 1, backgroundColor: p.cardBorder, marginVertical: 28 },
    warnText: { color: p.isDark ? '#E88' : '#B56', fontSize: 13, lineHeight: 19, marginBottom: 16 },
    deleteBtn: {
      borderWidth: 1.5,
      borderColor: '#D9534F',
      borderRadius: 16,
      paddingVertical: 15,
      alignItems: 'center',
    },
    deleteText: { color: '#D9534F', fontSize: 16, fontWeight: '700' },
  });
