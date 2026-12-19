/**
 * 이메일 회원가입 화면. 가입 성공 시 자동 로그인되어 홈으로 진입한다.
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
import { useAuth } from '../auth/AuthContext';
import FormField from '../components/FormField';
import { SLOW_SERVER_NOTICE, useSlowFlag } from '../lib/useSlowFlag';
import { colors } from '../theme';

type Field = 'username' | 'nickname' | 'password' | 'password2';
const ORDER: Field[] = ['username', 'nickname', 'password', 'password2'];

export default function RegisterScreen({ onBack }: { onBack: () => void }) {
  const { signUp } = useAuth();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [nickname, setNickname] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const slow = useSlowFlag(busy);
  const refs = {
    username: useRef<TextInput>(null),
    nickname: useRef<TextInput>(null),
    password: useRef<TextInput>(null),
    password2: useRef<TextInput>(null),
  };

  /** 칸별 오류를 보여주고 첫 오류 칸으로 초점을 옮긴다. */
  const showErrors = (next: Partial<Record<Field, string>>) => {
    setErrors(next);
    const first = ORDER.find((f) => next[f]);
    // Enter 로 제출하면 입력란이 잠깐 포커스를 잃으므로 다음 틱에 옮긴다.
    if (first) setTimeout(() => refs[first].current?.focus(), 0);
  };

  const validate = (): Partial<Record<Field, string>> => {
    const next: Partial<Record<Field, string>> = {};
    // 형식 검사는 서버 규칙(빈 값만 거절)을 따른다. 이메일 형식을 앱에서 새로 강제하지 않는다.
    if (!username.trim()) next.username = '아이디(이메일)를 입력해주세요.';
    if (password.length < 8) next.password = '비밀번호는 8자 이상이어야 해요.';
    if (!password2) next.password2 = '확인을 위해 비밀번호를 한 번 더 입력해주세요.';
    else if (password !== password2) next.password2 = '위에 입력한 비밀번호와 달라요. 두 칸을 똑같이 입력해주세요.';
    return next;
  };

  const onSubmit = async () => {
    if (submitting.current) return;
    setFormError(null);
    const found = validate();
    if (Object.keys(found).length) {
      showErrors(found);
      return;
    }
    submitting.current = true;
    setErrors({});
    setBusy(true);
    try {
      await signUp(username.trim(), password, nickname.trim() || undefined);
      // 성공 시 AuthContext 가 user 를 세팅 → 자동으로 홈 진입
    } catch (e) {
      if (classifyError(e).kind === 'client') {
        const fields = fieldErrorsFrom(e, ['username', 'password', 'nickname']);
        showErrors({ username: fields.username, password: fields.password, nickname: fields.nickname });
        setFormError(fields._form ?? (Object.keys(fields).length ? null : '입력을 확인해주세요.'));
      } else {
        setFormError(describeFailure(e, '가입'));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity onPress={onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로 가기, 로그인 화면으로">
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title} accessibilityRole="header">회원가입</Text>
        <Text style={styles.subtitle}>MOOZY와 함께 무드를 기록해요</Text>

        <FormField
          ref={refs.username}
          id="register-username"
          label="아이디(이메일)"
          placeholder="moozy@example.com"
          inputStyle={styles.input}
          error={errors.username}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          inputMode="email"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => refs.nickname.current?.focus()}
          editable={!busy}
          value={username}
          onChangeText={(v) => { setUsername(v); if (errors.username) setErrors({ ...errors, username: undefined }); }}
        />
        <FormField
          ref={refs.nickname}
          id="register-nickname"
          label="닉네임 (선택)"
          hint="비워두면 아이디로 표시돼요. 30자까지."
          inputStyle={styles.input}
          error={errors.nickname}
          autoComplete="nickname"
          textContentType="nickname"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => refs.password.current?.focus()}
          editable={!busy}
          value={nickname}
          onChangeText={setNickname}
          maxLength={30}
        />
        <FormField
          ref={refs.password}
          id="register-password"
          label="비밀번호"
          hint="8자 이상으로 입력해주세요."
          inputStyle={styles.input}
          error={errors.password}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => refs.password2.current?.focus()}
          editable={!busy}
          value={password}
          onChangeText={(v) => { setPassword(v); if (errors.password) setErrors({ ...errors, password: undefined }); }}
        />
        <FormField
          ref={refs.password2}
          id="register-password2"
          label="비밀번호 확인"
          hint="같은 비밀번호를 한 번 더 입력해주세요."
          inputStyle={styles.input}
          error={errors.password2}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          blurOnSubmit={false} // 오류가 나면 그 칸에 초점을 남긴다
          editable={!busy}
          value={password2}
          onChangeText={(v) => { setPassword2(v); if (errors.password2) setErrors({ ...errors, password2: undefined }); }}
        />

        {formError && <Text style={styles.error} accessibilityRole="alert">{formError}</Text>}
        {busy && slow && <Text style={styles.slow} accessibilityLiveRegion="polite">{SLOW_SERVER_NOTICE}</Text>}

        <TouchableOpacity
          style={[styles.button, busy && styles.disabled]}
          onPress={onSubmit}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={busy ? '가입 처리 중' : '가입하고 시작하기'}
          accessibilityState={{ disabled: busy, busy }}
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.buttonText}>가입하고 시작하기</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navyMid },
  inner: { flexGrow: 1, paddingHorizontal: 28 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.textGray, fontSize: 16, fontWeight: '600' },
  title: { color: colors.coral, fontSize: 28, fontWeight: '800', marginTop: 12 },
  subtitle: { color: colors.textGray, fontSize: 14, marginTop: 6, marginBottom: 24 },
  input: {
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  error: { color: '#FF8A8A', marginBottom: 12, fontSize: 14, lineHeight: 20 },
  slow: { color: colors.textGray, marginBottom: 12, fontSize: 12, lineHeight: 18 },
  button: {
    backgroundColor: colors.coral,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  disabled: { opacity: 0.6 },
  buttonText: { color: colors.white, fontSize: 18, fontWeight: '700' },
});
