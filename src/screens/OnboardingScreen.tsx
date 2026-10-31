/**
 * 온보딩 — 앱 첫 진입 시 3장을 좌우로 넘긴다(인디케이터 점).
 * Figma: 크림 배경.
 *   1) MOZY 로고
 *   2) "오늘의 감정을 골라요"
 *   3) "무-지 쉽게 / 한줄로 나의 무드를 표현해요"
 * 마지막에서 '시작하기' → onDone() 호출(로그인 화면으로).
 */
import { useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ui } from '../assets';
import { colors } from '../theme';

const { width } = Dimensions.get('window');
const CREAM = '#FFF7E9';

export default function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const p = Math.round(e.nativeEvent.contentOffset.x / width);
    if (p !== page) setPage(p);
  };

  const next = () => {
    if (page < 2) {
      scrollRef.current?.scrollTo({ x: (page + 1) * width, animated: true });
      // 웹(react-native-web)은 스크롤 끝 이벤트를 보내지 않아 페이지가 멈췄다. 직접 갱신한다.
      setPage(page + 1);
    } else {
      onDone();
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
      >
        {/* 1) 로고 */}
        <View style={[styles.page, { width }]}>
          <Image source={ui.logo} style={styles.logo} resizeMode="contain" />
        </View>

        {/* 2) 감정을 골라요 */}
        <View style={[styles.page, styles.copyPage, { width }]}>
          <Text style={styles.copy}>
            오늘의 감정을{'\n'}골라요.
          </Text>
        </View>

        {/* 3) 무-지 쉽게 */}
        <View style={[styles.page, styles.copyPage, { width }]}>
          <Text style={styles.copy}>
            <Text style={styles.coral}>무-지</Text> 쉽게{'\n'}
            한줄로 <Text style={styles.coral}>나의 무드</Text>를{'\n'}
            표현해요.
          </Text>
        </View>
      </ScrollView>

      {/* 인디케이터 */}
      <View style={[styles.dots, { bottom: insets.bottom + 90 }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.dot, page === i && styles.dotActive]} />
        ))}
      </View>

      {/* 다음/시작 버튼 */}
      <TouchableOpacity
        style={[styles.next, { bottom: insets.bottom + 30 }]}
        onPress={next}
      >
        <Text style={styles.nextText}>{page === 2 ? '시작하기' : '다음'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: CREAM },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  copyPage: { alignItems: 'flex-start' },
  logo: { width: 220, height: 80 },
  copy: {
    color: colors.navyMid,
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 44,
  },
  coral: { color: colors.coral },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D9CFc0',
  },
  dotActive: { backgroundColor: colors.coral, width: 22 },
  next: {
    position: 'absolute',
    right: 30,
    borderWidth: 1.5,
    borderColor: colors.navyMid,
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  nextText: { color: colors.navyMid, fontSize: 15, fontWeight: '700' },
});
