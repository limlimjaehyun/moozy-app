/**
 * 하단 탭 바 — 홈 / 캘린더 / 인사이트 / 마이.
 * 웹과 동일한 네비 아이콘(PNG, _n=선택 / _p=비활성) + 코랄 그라데이션 배경.
 */
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { navIcons } from '../assets';
import { colors } from '../theme';
import { Route, useNav } from './Navigator';

const TABS: { name: Route['name']; label: string; key: string }[] = [
  { name: 'home', label: '홈', key: 'home' },
  { name: 'calendar', label: '캘린더', key: 'calendar' },
  { name: 'insight', label: '인사이트', key: 'insight' },
  { name: 'mypage', label: '마이페이지', key: 'mypage' },
];

export default function BottomTab() {
  const { route, navigate } = useNav();
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={[colors.coral, colors.coralLight]}
      style={[styles.bar, { paddingBottom: insets.bottom + 8 }]}
      accessibilityRole="tablist"
    >
      {TABS.map((t) => {
        const active = route.name === t.name;
        const icon = navIcons[t.key];
        return (
          <TouchableOpacity
            key={t.name}
            style={styles.tab}
            activeOpacity={0.7}
            // 이미 보고 있는 탭을 다시 눌러도 뒤로 가기 기록이 쌓이지 않게 한다.
            onPress={() => { if (!active) navigate({ name: t.name } as Route); }}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: active }}
            aria-selected={active}
          >
            <Image
              source={active ? icon.active : icon.inactive}
              style={styles.icon}
              resizeMode="contain"
            />
            <Text style={[styles.label, !active && styles.dim]}>{t.label}</Text>
          </TouchableOpacity>
        );
      })}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 2,
    borderTopColor: '#FFD2C7',
    paddingTop: 10,
  },
  tab: { flex: 1, alignItems: 'center' },
  icon: { width: 30, height: 30, marginBottom: 4 },
  label: { color: colors.navyMid, fontSize: 11, fontWeight: '700' },
  dim: { opacity: 0.55 },
});
