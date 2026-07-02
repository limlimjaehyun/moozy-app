/**
 * 로그인 화면 — Figma(157:2681) 정확 재현.
 * 네이비 배경 + MOZY 로고 + 부제 + 캐릭터 + 노란 카카오 버튼.
 * 이메일 로그인은 카카오 키 설정 전 테스트용으로 '개발자 로그인' 토글에 숨겨둔다.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import { characterImage, ui } from '../assets';
import { useAuth } from '../auth/AuthContext';
import { useKakaoLogin } from '../auth/useKakaoLogin';
import { colors } from '../theme';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import RegisterScreen from './RegisterScreen';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [showRegister, setShowRegister] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const kakao = useKakaoLogin(setKakaoError);
  const [kakaoErr, setKakaoErrState] = useState<string | null>(null);
  function setKakaoError(msg: string) {
    setKakaoErrState(msg);
  }

  // 개발자(이메일) 로그인 — 카카오 활성화 전 테스트용
  const [devOpen, setDevOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    if (!username || !password) {
      setError('아이디와 비밀번호를 입력해주세요.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await signIn(username.trim(), password);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setError('아이디 또는 비밀번호가 올바르지 않습니다.');
      } else {
        setError('로그인에 실패했습니다. 잠시 후 다시 시도해주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (showRegister) {
    return <RegisterScreen onBack={() => setShowRegister(false)} />;
  }

  if (showForgot) {
    return <ForgotPasswordScreen onBack={() => setShowForgot(false)} />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* 로고 */}
      <Image source={ui.logo} style={styles.logo} resizeMode="contain" />

      {/* 부제 */}
      <Text style={styles.subtitle}>
        무지무지 쉬운-{'\n'}나만의 무드를 기록하는 일기장
      </Text>

      {/* 캐릭터 */}
      <Image source={characterImage} style={styles.character} resizeMode="contain" />

      <View style={styles.spacer} />

      {/* 개발자 로그인 (열렸을 때만) */}
      {devOpen && (
        <View style={styles.devBox}>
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
            placeholder="비밀번호"
            placeholderTextColor="#999"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {error && <Text style={styles.error}>{error}</Text>}
          <TouchableOpacity
            style={[styles.devButton, busy && styles.disabled]}
            onPress={onSubmit}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.devButtonText}>이메일로 로그인</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {kakaoErr && <Text style={styles.error}>{kakaoErr}</Text>}

      {/* 카카오 로그인 버튼 (Figma: 노란 이미지 버튼) */}
      <TouchableOpacity
        style={[styles.kakaoButton, { marginBottom: 12 }]}
        activeOpacity={0.9}
        onPress={() => {
          if (kakao.ready) {
            setKakaoErrState(null);
            kakao.login();
          } else {
            // 카카오 키 미설정 시: 개발자 로그인 토글
            setDevOpen((v) => !v);
          }
        }}
      >
        <Image source={ui.kakaoButton} style={styles.kakaoImg} resizeMode="stretch" />
      </TouchableOpacity>

      {/* 이메일 회원가입 / 비밀번호 찾기 */}
      <View style={[styles.linkRow, { marginBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.registerLink} onPress={() => setShowRegister(true)}>
          <Text style={styles.registerText}>이메일로 회원가입</Text>
        </TouchableOpacity>
        <Text style={styles.linkDivider}>·</Text>
        <TouchableOpacity style={styles.registerLink} onPress={() => setShowForgot(true)}>
          <Text style={styles.registerText}>비밀번호 찾기</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.navyMid, // #1A2B4B
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  logo: { width: 200, height: 70, marginTop: 150 },
  subtitle: {
    color: '#FFD8CF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 27,
    marginTop: 20,
  },
  character: { width: 210, height: 210, marginTop: 30 },
  spacer: { flex: 1 },
  devBox: { width: '100%', marginBottom: 12 },
  input: {
    backgroundColor: colors.white,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    marginBottom: 10,
  },
  error: { color: '#FF8A8A', marginBottom: 10, fontSize: 13 },
  devButton: {
    backgroundColor: colors.coral,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  devButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  kakaoButton: { width: 340, height: 51 },
  kakaoImg: { width: '100%', height: '100%', borderRadius: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  linkDivider: { color: colors.textGray, marginHorizontal: 10 },
  registerLink: { paddingVertical: 8 },
  registerText: {
    color: colors.textGray,
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
