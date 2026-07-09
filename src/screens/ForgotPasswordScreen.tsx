/**
 * 비밀번호 찾기(로그인 전) — 2단계.
 *  1) 아이디(이메일) 입력 → 재설정 코드 요청(서버가 메일/로그로 uid+token 발급)
 *  2) 받은 코드(uid&token) + 새 비밀번호 입력 → 재설정 확정
 *
 * 이메일 인프라가 없을 수 있어, 코드 직접 입력 방식을 함께 제공한다.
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
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as api from '../api/moozy';
import { colors } from '../theme';

export default function ForgotPasswordScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState('');
  const [code, setCode] = useState(''); // "uid=..&token=.." 또는 링크 전체
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const requestReset = async () => {
    if (!username.trim()) {
      setErr('아이디(이메일)를 입력해주세요.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const r = await api.requestPasswordReset(username.trim());
      setMsg(r.detail || '재설정 안내를 보냈어요.');
      setStep(2);
    } catch {
      setErr('요청에 실패했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      setBusy(false);
    }
  };

  // "uid=xxx&token=yyy" 또는 링크에서 uid/token 추출.
  const parseCode = (raw: string): { uid: string; token: string } | null => {
    const s = raw.trim();
    const uid = s.match(/uid=([^&\s]+)/)?.[1];
    const token = s.match(/token=([^&\s]+)/)?.[1];
    if (uid && token) return { uid, token };
    return null;
  };

  const confirmReset = async () => {
    const parsed = parseCode(code);
    if (!parsed) {
      setErr('재설정 코드 형식이 올바르지 않아요. (uid=..&token=..)');
      return;
    }
    if (newPw.length < 8) {
      setErr('비밀번호는 8자 이상이어야 해요.');
      return;
    }
    if (newPw !== newPw2) {
      setErr('비밀번호가 일치하지 않아요.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      await api.confirmPasswordReset(parsed.uid, parsed.token, newPw);
      setMsg('비밀번호가 재설정되었어요. 새 비밀번호로 로그인해주세요.');
      setTimeout(onBack, 1200);
    } catch {
      setErr('재설정에 실패했어요. 코드가 만료되었을 수 있어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={[styles.inner, { paddingTop: insets.top + 40 }]}>
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title}>비밀번호 찾기</Text>

        {step === 1 ? (
          <>
            <Text style={styles.subtitle}>
              가입한 아이디(이메일)를 입력하면 재설정 안내를 보내드려요.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="아이디(이메일)"
              placeholderTextColor="#999"
              autoCapitalize="none"
              keyboardType="email-address"
              value={username}
              onChangeText={setUsername}
            />
            {err && <Text style={styles.error}>{err}</Text>}
            <TouchableOpacity
              style={[styles.button, busy && styles.disabled]}
              onPress={requestReset}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>재설정 코드 받기</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setStep(2)} style={styles.linkBtn}>
              <Text style={styles.link}>이미 코드가 있어요</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>
              메일로 받은 재설정 코드와 새 비밀번호를 입력해주세요.
            </Text>
            {msg && <Text style={styles.info}>{msg}</Text>}
            <Text style={styles.help}>
              메일이 오지 않나요? 스팸함을 확인하거나, 카카오 로그인으로 가입한
              계정은 비밀번호가 없어 재설정이 필요 없어요(카카오 버튼으로 로그인).
            </Text>
            <TextInput
              style={styles.input}
              placeholder="재설정 코드 (uid=..&token=..)"
              placeholderTextColor="#999"
              autoCapitalize="none"
              value={code}
              onChangeText={setCode}
            />
            <TextInput
              style={styles.input}
              placeholder="새 비밀번호 (8자 이상)"
              placeholderTextColor="#999"
              secureTextEntry
              value={newPw}
              onChangeText={setNewPw}
            />
            <TextInput
              style={styles.input}
              placeholder="새 비밀번호 확인"
              placeholderTextColor="#999"
              secureTextEntry
              value={newPw2}
              onChangeText={setNewPw2}
            />
            {err && <Text style={styles.error}>{err}</Text>}
            <TouchableOpacity
              style={[styles.button, busy && styles.disabled]}
              onPress={confirmReset}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>비밀번호 재설정</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navyMid },
  inner: { paddingHorizontal: 28, paddingBottom: 40 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.textGray, fontSize: 16, fontWeight: '600' },
  title: { color: colors.coral, fontSize: 26, fontWeight: '800', marginTop: 12 },
  subtitle: { color: colors.textGray, fontSize: 14, marginTop: 8, marginBottom: 24, lineHeight: 20 },
  input: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    marginBottom: 12,
  },
  error: { color: '#FF8A8A', marginBottom: 12, fontSize: 13 },
  info: { color: '#8FE3A6', marginBottom: 12, fontSize: 13, lineHeight: 18 },
  help: { color: colors.textGray, marginBottom: 16, fontSize: 12, lineHeight: 18 },
  button: {
    backgroundColor: colors.coral,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 4,
  },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  linkBtn: { alignItems: 'center', paddingVertical: 14 },
  link: { color: colors.textGray, fontSize: 14, textDecorationLine: 'underline' },
});
