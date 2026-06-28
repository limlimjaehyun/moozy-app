import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/auth/AuthContext';
import BottomTab from './src/nav/BottomTab';
import { NavProvider, useNav } from './src/nav/Navigator';
import HomeScreen from './src/screens/HomeScreen';
import InsightScreen from './src/screens/InsightScreen';
import LoginScreen from './src/screens/LoginScreen';
import SelectEmotionScreen from './src/screens/SelectEmotionScreen';
import WriteNoteScreen from './src/screens/WriteNoteScreen';
import { colors } from './src/theme';

function Screens() {
  const { route } = useNav();

  // 하단 탭은 메인 화면(홈/인사이트)에서만 보인다.
  const showTab = route.name === 'home' || route.name === 'insight';

  let screen;
  switch (route.name) {
    case 'insight':
      screen = <InsightScreen />;
      break;
    case 'selectEmotion':
      screen = <SelectEmotionScreen date={route.date} />;
      break;
    case 'writeNote':
      screen = (
        <WriteNoteScreen
          emotion={route.emotion}
          date={route.date}
          initialNote={route.initialNote}
        />
      );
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

function Root() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.coral} size="large" />
      </View>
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
      <AuthProvider>
        <StatusBar style="light" />
        <Root />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.navy },
  splash: {
    flex: 1,
    backgroundColor: colors.navy,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
