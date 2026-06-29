/**
 * 이메일 회원가입 화면. 가입 성공 시 자동 로그인되어 홈으로 진입한다.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

export default function RegisterScreen({ onBack }: { onBack: () => void }) {
  const { signUp } = useAuth();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    if (!username || !password) {
      setError('아이디와 비밀번호를 입력해주세요.');
      return;
    }
    if (password.length < 4) {
      setError('비밀번호는 4자 이상이어야 해요.');
      return;
    }
    if (password !== password2) {
      setError('비밀번호가 일치하지 않아요.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await signUp(username.trim(), password, nickname.trim() || undefined);
      // 성공 시 AuthContext 가 user 를 세팅 → 자동으로 홈 진입
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        const detail = e.data?.username?.[0] || e.data?.password?.[0] || '입력을 확인해주세요.';
        setError(detail);
      } else {
        setError('회원가입에 실패했어요. 잠시 후 다시 시도해주세요.');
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
      <View style={[styles.inner, { paddingTop: insets.top + 40 }]}>
        <TouchableOpacity onPress={onBack} style={styles.back}>
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title}>회원가입</Text>
        <Text style={styles.subtitle}>MOOZY와 함께 무드를 기록해요</Text>

        <TextInput
          style={styles.input}
          placeholder="아이디(이메일)"
          placeholderTextColor="#999"
          autoCapitalize="none"
          keyboardType="email-address"
          value={username}
          onChangeText={setUsername}
        />
        <TextInput
          style={styles.input}
          placeholder="닉네임 (선택)"
          placeholderTextColor="#999"
          value={nickname}
          onChangeText={setNickname}
          maxLength={30}
        />
        <TextInput
          style={styles.input}
          placeholder="비밀번호 (4자 이상)"
          placeholderTextColor="#999"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        <TextInput
          style={styles.input}
          placeholder="비밀번호 확인"
          placeholderTextColor="#999"
          secureTextEntry
          value={password2}
          onChangeText={setPassword2}
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity
          style={[styles.button, busy && styles.disabled]}
          onPress={onSubmit}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.buttonText}>가입하고 시작하기</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.navyMid },
  inner: { flex: 1, paddingHorizontal: 28 },
  back: { paddingVertical: 8, alignSelf: 'flex-start' },
  backText: { color: colors.textGray, fontSize: 16, fontWeight: '600' },
  title: { color: colors.coral, fontSize: 28, fontWeight: '800', marginTop: 12 },
  subtitle: { color: colors.textGray, fontSize: 14, marginTop: 6, marginBottom: 32 },
  input: {
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    marginBottom: 12,
  },
  error: { color: '#FF8A8A', marginBottom: 12, fontSize: 14 },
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
