/**
 * 비밀번호 찾기(로그인 전) — 2단계.
 *  1) 아이디(이메일) 입력 → 재설정 코드 요청(서버가 메일/로그로 uid+token 발급)
 *  2) 받은 코드(uid&token) + 새 비밀번호 입력 → 재설정 확정
 *
 * 이메일 인프라가 없을 수 있어, 코드 직접 입력 방식을 함께 제공한다.
 */
import { useRef, useState } from 'react';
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

import { classifyError, describeFailure, fieldErrorsFrom } from '../api/errors';
import * as api from '../api/moozy';
import FormField from '../components/FormField';
import { SLOW_SERVER_NOTICE, useSlowFlag } from '../lib/useSlowFlag';
import { colors } from '../theme';

type Field = 'username' | 'code' | 'newPw' | 'newPw2';

/** "uid=xxx&token=yyy" 또는 그 내용이 든 링크에서 uid/token 을 꺼낸다. */
export function parseResetCode(raw: string): { uid: string; token: string } | null {
  const s = raw.trim();
  const uid = s.match(/uid=([^&\s]+)/)?.[1];
  const token = s.match(/token=([^&\s]+)/)?.[1];
  return uid && token ? { uid, token } : null;
}

export default function ForgotPasswordScreen({ onBack }: { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const [username, setUsername] = useState('');
  const [code, setCode] = useState(''); // "uid=..&token=.." 또는 링크 전체
  const [newPw, setNewPw] = useState('');
  const [newPw2, setNewPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const submitting = useRef(false);
  const slow = useSlowFlag(busy);
  const refs = {
    username: useRef<TextInput>(null),
    code: useRef<TextInput>(null),
    newPw: useRef<TextInput>(null),
    newPw2: useRef<TextInput>(null),
  };

  const showErrors = (next: Partial<Record<Field, string>>, order: Field[]) => {
    setErrors(next);
    const first = order.find((f) => next[f]);
    // Enter 로 제출하면 입력란이 잠깐 포커스를 잃으므로 다음 틱에 옮긴다.
    if (first) setTimeout(() => refs[first].current?.focus(), 0);
  };

  const run = async (work: () => Promise<void>, action: string) => {
    if (submitting.current) return;
    submitting.current = true;
    setFormError(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      if (classifyError(e).kind === 'client') {
        const fields = fieldErrorsFrom(e, ['username', 'new_password', 'uid', 'token']);
        const next: Partial<Record<Field, string>> = {
          username: fields.username,
          newPw: fields.new_password,
          code: fields.uid || fields.token ? '재설정 코드가 올바르지 않아요.' : undefined,
        };
        showErrors(next, ['username', 'code', 'newPw', 'newPw2']);
        // 서버의 detail(예: 링크 만료)은 폼 전체 안내로 보여준다.
        setFormError(fields._form ?? (Object.values(next).some(Boolean) ? null : `${action}하지 못했어요. 입력을 확인해주세요.`));
      } else {
        setFormError(describeFailure(e, action));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const requestReset = () => {
    if (!username.trim()) {
      showErrors({ username: '아이디(이메일)를 입력해주세요.' }, ['username']);
      return;
    }
    setErrors({});
    void run(async () => {
      const r = await api.requestPasswordReset(username.trim());
      setMsg(r.detail || '재설정 안내를 보냈어요.');
      setStep(2);
    }, '요청');
  };

  const confirmReset = () => {
    const next: Partial<Record<Field, string>> = {};
    if (!parseResetCode(code)) next.code = '재설정 코드를 그대로 붙여넣어 주세요. "uid=…&token=…" 형식이거나, 메일의 링크 전체여도 돼요.';
    if (newPw.length < 8) next.newPw = '새 비밀번호는 8자 이상이어야 해요.';
    if (!newPw2) next.newPw2 = '확인을 위해 새 비밀번호를 한 번 더 입력해주세요.';
    else if (newPw !== newPw2) next.newPw2 = '위에 입력한 새 비밀번호와 달라요. 두 칸을 똑같이 입력해주세요.';
    if (Object.keys(next).length) {
      showErrors(next, ['code', 'newPw', 'newPw2']);
      return;
    }
    setErrors({});
    const parsed = parseResetCode(code)!;
    void run(async () => {
      await api.confirmPasswordReset(parsed.uid, parsed.token, newPw);
      setDone(true);
      setMsg('비밀번호가 재설정됐어요. 새 비밀번호로 로그인해주세요.');
    }, '재설정');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingTop: insets.top + 40 }]}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로 가기, 로그인 화면으로">
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title} accessibilityRole="header">비밀번호 찾기</Text>

        {done ? (
          <>
            <Text style={styles.info} accessibilityRole="alert">{msg}</Text>
            <TouchableOpacity style={styles.button} onPress={onBack} accessibilityRole="button">
              <Text style={styles.buttonText}>로그인하러 가기</Text>
            </TouchableOpacity>
          </>
        ) : step === 1 ? (
          <>
            <Text style={styles.subtitle}>
              가입한 아이디(이메일)를 입력하면 재설정 안내를 보내드려요.
            </Text>
            <FormField
              ref={refs.username}
              id="forgot-username"
              label="아이디(이메일)"
              inputStyle={styles.input}
              error={errors.username}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="username"
              keyboardType="email-address"
              inputMode="email"
              returnKeyType="send"
              onSubmitEditing={requestReset}
              blurOnSubmit={false} // 오류가 나면 그 칸에 초점을 남긴다
              editable={!busy}
              value={username}
              onChangeText={(v) => { setUsername(v); if (errors.username) setErrors({}); }}
            />
            {formError && <Text style={styles.error} accessibilityRole="alert">{formError}</Text>}
            {busy && slow && <Text style={styles.help} accessibilityLiveRegion="polite">{SLOW_SERVER_NOTICE}</Text>}
            <TouchableOpacity
              style={[styles.button, busy && styles.disabled]}
              onPress={requestReset}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={busy ? '요청 중' : '재설정 코드 받기'}
              accessibilityState={{ disabled: busy, busy }}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>재설정 코드 받기</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setErrors({}); setFormError(null); setStep(2); }} style={styles.linkBtn} accessibilityRole="button">
              <Text style={styles.link}>이미 코드가 있어요</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.subtitle}>
              메일로 받은 재설정 코드와 새 비밀번호를 입력해주세요.
            </Text>
            {msg && <Text style={styles.info} accessibilityLiveRegion="polite">{msg}</Text>}
            <Text style={styles.help}>
              메일이 오지 않나요? 스팸함을 확인해주세요. 카카오로 가입한 계정은
              비밀번호가 없어 재설정할 필요가 없어요(휴대폰 앱에서 카카오로 로그인).
            </Text>
            <FormField
              ref={refs.code}
              id="reset-code"
              label="재설정 코드"
              placeholder="uid=…&token=… 또는 메일의 링크"
              inputStyle={styles.input}
              error={errors.code}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => refs.newPw.current?.focus()}
              editable={!busy}
              value={code}
              onChangeText={(v) => { setCode(v); if (errors.code) setErrors({ ...errors, code: undefined }); }}
            />
            <FormField
              ref={refs.newPw}
              id="reset-new-password"
              label="새 비밀번호"
              hint="8자 이상으로 입력해주세요."
              inputStyle={styles.input}
              error={errors.newPw}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => refs.newPw2.current?.focus()}
              editable={!busy}
              value={newPw}
              onChangeText={(v) => { setNewPw(v); if (errors.newPw) setErrors({ ...errors, newPw: undefined }); }}
            />
            <FormField
              ref={refs.newPw2}
              id="reset-new-password2"
              label="새 비밀번호 확인"
              hint="같은 비밀번호를 한 번 더 입력해주세요."
              inputStyle={styles.input}
              error={errors.newPw2}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={confirmReset}
              blurOnSubmit={false} // 오류가 나면 그 칸에 초점을 남긴다
              editable={!busy}
              value={newPw2}
              onChangeText={(v) => { setNewPw2(v); if (errors.newPw2) setErrors({ ...errors, newPw2: undefined }); }}
            />
            {formError && <Text style={styles.error} accessibilityRole="alert">{formError}</Text>}
            {busy && slow && <Text style={styles.help} accessibilityLiveRegion="polite">{SLOW_SERVER_NOTICE}</Text>}
            <TouchableOpacity
              style={[styles.button, busy && styles.disabled]}
              onPress={confirmReset}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={busy ? '재설정 중' : '비밀번호 재설정'}
              accessibilityState={{ disabled: busy, busy }}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>비밀번호 재설정</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setErrors({}); setFormError(null); setStep(1); }} style={styles.linkBtn} accessibilityRole="button">
              <Text style={styles.link}>코드를 다시 받을래요</Text>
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
