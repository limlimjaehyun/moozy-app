/**
 * 로그인 화면 — Figma(157:2681) 정확 재현.
 * 네이비 배경 + MOZY 로고 + 부제 + 캐릭터 + 노란 카카오 버튼.
 * 이메일 로그인은 소셜 로그인 설정과 무관하게 항상 제공한다.
 * 카카오 버튼은 지원 환경(네이티브 앱 + 카카오 키 설정)에서만 보인다(useKakaoLogin.supported).
 */
import { useEffect, useRef, useState } from 'react';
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
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { loginFailureMessage } from '../api/errors';
import { characterImage, ui } from '../assets';
import { useAuth } from '../auth/AuthContext';
import { useKakaoLogin } from '../auth/useKakaoLogin';
import { SLOW_SERVER_NOTICE, useSlowFlag } from '../lib/useSlowFlag';
import { colors } from '../theme';
import ForgotPasswordScreen from './ForgotPasswordScreen';
import RegisterScreen from './RegisterScreen';

export default function LoginScreen() {
  const { signIn, notice, clearNotice } = useAuth();
  const insets = useSafeAreaInsets();
  // 키가 작은 화면(예: iPhone SE 667px)에서는 위 여백·캐릭터를 줄이고, 그래도 넘치면 스크롤한다.
  // 예전엔 고정 배치(약 800px)라 아래 '이메일로 회원가입' 줄이 화면 밖으로 밀려 보이지 않았다.
  const { height } = useWindowDimensions();
  const compact = height < 820;
  const [showRegister, setShowRegister] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const usernameRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  // 카카오가 취소·실패하면 이유를 보여주고 이메일 로그인 칸으로 초점을 옮긴다.
  const kakao = useKakaoLogin((msg) => {
    setError(msg);
    setErrorField(null);
    usernameRef.current?.focus();
  });

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<'username' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  // 상태 갱신은 비동기라 빠른 연속 클릭·Enter 에도 요청이 한 번만 가게 ref 로 막는다.
  const submitting = useRef(false);
  const slow = useSlowFlag(busy);

  // 세션 만료 등으로 로그인 화면에 돌아왔을 때 안내를 한 번 보여준다.
  const [shownNotice, setShownNotice] = useState<string | null>(null);
  useEffect(() => {
    if (notice) {
      setShownNotice(notice);
      clearNotice();
    }
  }, [notice, clearNotice]);

  const fail = (message: string, field: 'username' | 'password' | null) => {
    setError(message);
    setErrorField(field);
    // Enter 로 제출하면 입력란이 잠깐 포커스를 잃으므로 다음 틱에 옮긴다.
    setTimeout(() => {
      if (field === 'username') usernameRef.current?.focus();
      if (field === 'password') passwordRef.current?.focus();
    }, 0);
  };

  const onSubmit = async () => {
    if (submitting.current) return;
    if (!username.trim()) return fail('아이디(이메일)를 입력해주세요.', 'username');
    if (!password) return fail('비밀번호를 입력해주세요.', 'password');
    submitting.current = true;
    setError(null);
    setErrorField(null);
    setBusy(true);
    try {
      await signIn(username.trim(), password);
    } catch (e) {
      const message = loginFailureMessage(e);
      // 아이디·비밀번호 불일치면 비밀번호 칸으로 돌아가 다시 입력하게 한다.
      fail(message, message.startsWith('아이디(이메일) 또는 비밀번호') ? 'password' : null);
    } finally {
      submitting.current = false;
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
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
      {/* 로고 */}
      <Image source={ui.logo} style={[styles.logo, compact && { marginTop: Math.max(insets.top + 24, height * 0.08) }]} resizeMode="contain" />

      {/* 부제 */}
      <Text style={styles.subtitle}>
        무지무지 쉬운-{'\n'}나만의 무드를 기록하는 일기장
      </Text>

      {/* 캐릭터 */}
      <Image source={characterImage} style={[styles.character, compact && styles.characterCompact]} resizeMode="contain" />

      <View style={styles.spacer} />

      {shownNotice && (
        <Text style={styles.notice} accessibilityRole="alert">{shownNotice}</Text>
      )}

      {/* 이메일 로그인 (Figma 화면이라 라벨은 화면에 띄우지 않고 입력란 이름으로 붙인다) */}
      <View style={styles.devBox} role="form" aria-label="이메일 로그인">
        <TextInput
          ref={usernameRef}
          nativeID="login-username"
          style={[styles.input, errorField === 'username' && styles.inputError]}
          placeholder="아이디(이메일)"
          placeholderTextColor="#999"
          accessibilityLabel="아이디(이메일)"
          aria-invalid={errorField === 'username'}
          aria-describedby={error ? 'login-error' : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          inputMode="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          blurOnSubmit={false}
          editable={!busy}
          value={username}
          onChangeText={(v) => { setUsername(v); if (errorField === 'username') setErrorField(null); }}
        />
        <TextInput
          ref={passwordRef}
          nativeID="login-password"
          style={[styles.input, errorField === 'password' && styles.inputError]}
          placeholder="비밀번호"
          placeholderTextColor="#999"
          accessibilityLabel="비밀번호"
          aria-invalid={errorField === 'password'}
          aria-describedby={error ? 'login-error' : undefined}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          blurOnSubmit={false} // 오류가 나면 그 칸에 초점을 남긴다
          editable={!busy}
          value={password}
          onChangeText={(v) => { setPassword(v); if (errorField === 'password') setErrorField(null); }}
        />
        {error && <Text nativeID="login-error" style={styles.error} accessibilityRole="alert">{error}</Text>}
        {busy && slow && <Text style={styles.slow} accessibilityLiveRegion="polite">{SLOW_SERVER_NOTICE}</Text>}
        <TouchableOpacity
          style={[styles.devButton, busy && styles.disabled]}
          onPress={onSubmit}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="이메일로 로그인"
          aria-busy={busy}
        >
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.devButtonText}>이메일로 로그인</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* 카카오 로그인 버튼 (Figma: 노란 이미지 버튼). 지원 환경에서만 보인다. */}
      {kakao.supported && (
        <TouchableOpacity
          style={[styles.kakaoButton, { marginBottom: 12 }, (busy || kakao.busy) && styles.disabled]}
          activeOpacity={0.9}
          accessibilityRole="button"
          accessibilityLabel={kakao.busy ? '카카오 로그인 진행 중' : '카카오 로그인'}
          accessibilityState={{ disabled: busy || kakao.busy, busy: kakao.busy }}
          disabled={busy || kakao.busy}
          onPress={() => {
            setError(null);
            setErrorField(null);
            void kakao.login();
          }}
        >
          <Image source={ui.kakaoButton} style={styles.kakaoImg} resizeMode="stretch" />
        </TouchableOpacity>
      )}

      {/* 이메일 회원가입 / 비밀번호 찾기 */}
      <View style={[styles.linkRow, { marginBottom: insets.bottom + 16 }]}>
        <TouchableOpacity style={styles.registerLink} onPress={() => setShowRegister(true)} accessibilityRole="button">
          <Text style={styles.registerText}>이메일로 회원가입</Text>
        </TouchableOpacity>
        <Text style={styles.linkDivider}>·</Text>
        <TouchableOpacity style={styles.registerLink} onPress={() => setShowForgot(true)} accessibilityRole="button">
          <Text style={styles.registerText}>비밀번호 찾기</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.navyMid },
  container: {
    flexGrow: 1,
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
  characterCompact: { width: 150, height: 150, marginTop: 16 },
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
  error: { color: '#FF8A8A', marginBottom: 10, fontSize: 13, lineHeight: 19 },
  inputError: { borderWidth: 2, borderColor: '#FF8A8A' },
  slow: { color: colors.textGray, marginBottom: 10, fontSize: 12, lineHeight: 18 },
  notice: {
    color: '#FFD8CF',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
    textAlign: 'center',
  },
  devButton: {
    backgroundColor: colors.coral,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  devButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  kakaoButton: { width: '100%', maxWidth: 340, height: 51 },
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
