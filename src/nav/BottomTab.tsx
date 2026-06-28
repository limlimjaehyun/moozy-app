/**
 * 하단 탭 바 — 홈 / 인사이트 전환.
 * 웹 네비바 톤(코랄 그라데이션 대신 단색 코랄)으로 단순화.
 */
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../theme';
import { Route, useNav } from './Navigator';

const TABS: { name: Route['name']; label: string; icon: string }[] = [
  { name: 'home', label: '홈', icon: '🏠' },
  { name: 'calendar', label: '캘린더', icon: '📅' },
  { name: 'insight', label: '인사이트', icon: '📊' },
  { name: 'mypage', label: '마이', icon: '👤' },
];

export default function BottomTab() {
  const { route, navigate } = useNav();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 10 }]}>
      {TABS.map((t) => {
        const active = route.name === t.name;
        return (
          <TouchableOpacity
            key={t.name}
            style={styles.tab}
            onPress={() => navigate({ name: t.name } as Route)}
          >
            <Text style={[styles.icon, !active && styles.dim]}>{t.icon}</Text>
            <Text style={[styles.label, !active && styles.dim]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.coral,
    borderTopWidth: 2,
    borderTopColor: colors.coralLight,
    paddingTop: 10,
    // paddingBottom 은 안전영역(홈인디케이터) inset 으로 동적 적용
  },
  tab: { flex: 1, alignItems: 'center' },
  icon: { fontSize: 22 },
  label: { color: colors.navyMid, fontSize: 12, fontWeight: '700', marginTop: 2 },
  dim: { opacity: 0.55 },
});
