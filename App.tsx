import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { isOnboarded, setOnboarded } from './src/api/tokenStore';
import { AuthProvider, useAuth } from './src/auth/AuthContext';
import BottomTab from './src/nav/BottomTab';
import { NavProvider, useNav } from './src/nav/Navigator';
import AccountScreen from './src/screens/AccountScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import HomeScreen from './src/screens/HomeScreen';
import ImportDataScreen from './src/screens/ImportDataScreen';
import InsightScreen from './src/screens/InsightScreen';
import MyPageScreen from './src/screens/MyPageScreen';
import LoginScreen from './src/screens/LoginScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import SearchScreen from './src/screens/SearchScreen';
import SelectEmotionScreen from './src/screens/SelectEmotionScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SubscribeScreen from './src/screens/SubscribeScreen';
import WriteNoteScreen from './src/screens/WriteNoteScreen';
import { colors } from './src/theme';
import { ThemeProvider } from './src/theme/ThemeContext';

function Screens() {
  const { route, navigate, back, previous } = useNav();

  // 하단 탭은 메인 화면(홈/캘린더/인사이트/마이)에서만 보인다.
  const showTab =
    route.name === 'home' ||
    route.name === 'calendar' ||
    route.name === 'insight' ||
    route.name === 'mypage';

  // 마이페이지에서 진입하는 화면들의 '뒤로'는 지나온 화면(보통 마이페이지)으로 돌아간다.
  const backToMypage = () => (previous ? back() : navigate({ name: 'mypage' }));

  let screen;
  switch (route.name) {
    case 'calendar':
      screen = <CalendarScreen />;
      break;
    case 'insight':
      screen = <InsightScreen />;
      break;
    case 'mypage':
      screen = <MyPageScreen />;
      break;
    case 'selectEmotion':
      screen = (
        <SelectEmotionScreen
          date={route.date}
          initialEmotion={route.initialEmotion}
          initialNote={route.initialNote}
          edit={route.edit}
        />
      );
      break;
    case 'writeNote':
      screen = (
        <WriteNoteScreen
          emotion={route.emotion}
          date={route.date}
          initialNote={route.initialNote}
          edit={route.edit}
        />
      );
      break;
    case 'account':
      screen = <AccountScreen onBack={backToMypage} />;
      break;
    case 'search':
      screen = <SearchScreen onBack={backToMypage} />;
      break;
    case 'subscribe':
      screen = <SubscribeScreen onBack={backToMypage} />;
      break;
    case 'settings':
      screen = <SettingsScreen onBack={backToMypage} />;
      break;
    case 'import':
      screen = <ImportDataScreen onBack={() => (previous ? back() : navigate({ name: 'settings' }))} />;
      break;
    case 'home':
    default:
      screen = <HomeScreen />;
  }

  return (
    <View style={styles.flex}>
      <View style={styles.flex}>{screen}</View>
      {showTab && <BottomTab />}
    </View>
  );
}

/** 시작 화면. 서버가 느리면(무료 서버가 깨는 중) 몇 초 뒤 이유를 알려 빈 화면에 갇힌 느낌이 없게 한다. */
function Splash() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 5_000);
    return () => clearTimeout(t);
  }, []);
  return (
    <View style={styles.splash} accessibilityLabel="불러오는 중" aria-busy>
      <ActivityIndicator color={colors.coral} size="large" />
      {slow && (
        <Text style={styles.splashText} accessibilityLiveRegion="polite">
          서버에 연결하는 중이에요.{'\n'}오랜만에 열면 최대 1분쯤 걸릴 수 있어요.
        </Text>
      )}
    </View>
  );
}

/** 저장된 로그인으로 시작했지만 서버에 닿지 못했고, 이 기기에 보여줄 기록도 없을 때. */
function BootError({ message, onRetry, onLogin }: { message: string; onRetry: () => void; onLogin: () => void }) {
  return (
    <View style={styles.splash}>
      <Text style={styles.bootTitle} accessibilityRole="header">연결하지 못했어요</Text>
      <Text style={styles.splashText} accessibilityRole="alert">{message}</Text>
      <TouchableOpacity style={styles.bootButton} onPress={onRetry} accessibilityRole="button" accessibilityLabel="다시 연결하기">
        <Text style={styles.bootButtonText}>다시 연결하기</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.bootLink} onPress={onLogin} accessibilityRole="button" accessibilityLabel="로그인 화면으로 가기">
        <Text style={styles.bootLinkText}>로그인 화면으로</Text>
      </TouchableOpacity>
    </View>
  );
}

function Root() {
  const { user, loading, bootError, retryBoot } = useAuth();
  const [skipBootError, setSkipBootError] = useState(false);
  // null = 확인 중, true/false = 온보딩 본 적 여부
  const [onboarded, setOnboardedState] = useState<boolean | null>(null);

  // user 가 바뀔 때(특히 로그아웃 시)마다 온보딩 여부를 다시 읽는다.
  // 로그아웃하면 resetOnboarded() 로 플래그가 지워져 온보딩이 다시 보인다.
  useEffect(() => {
    isOnboarded().then(setOnboardedState);
  }, [user]);

  if (loading || onboarded === null) {
    return <Splash />;
  }

  if (!user && bootError && !skipBootError) {
    return <BootError message={bootError} onRetry={retryBoot} onLogin={() => setSkipBootError(true)} />;
  }

  // 로그인 안 됐고 온보딩도 안 봤으면 → 온보딩 먼저
  if (!user && !onboarded) {
    return (
      <OnboardingScreen
        onDone={() => {
          setOnboarded();
          setOnboardedState(true);
        }}
      />
    );
  }

  if (!user) return <LoginScreen />;

  return (
    <NavProvider>
      <Screens />
    </NavProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <StatusBar style="light" />
          {/* 데스크톱 웹에서 화면이 가로로 지나치게 늘어나지 않게 휴대폰 폭으로 가운데 둔다. */}
          <View style={styles.frameOuter}>
            <View style={styles.frame}>
              <Root />
            </View>
          </View>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.navy },
  frameOuter: { flex: 1, backgroundColor: colors.navy },
  frame: Platform.OS === 'web'
    ? { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }
    : { flex: 1 },
  splash: {
    flex: 1,
    backgroundColor: colors.navy,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  splashText: { color: colors.textGray, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 18 },
  bootTitle: { color: colors.coral, fontSize: 22, fontWeight: '800' },
  bootButton: { marginTop: 24, backgroundColor: colors.coral, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
  bootButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  bootLink: { marginTop: 12, paddingVertical: 8 },
  bootLinkText: { color: colors.textGray, fontSize: 14, textDecorationLine: 'underline' },
});
