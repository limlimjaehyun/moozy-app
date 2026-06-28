/**
 * 감정 선택 화면 — 6개 감정 아이콘 그리드. 웹 디자인(크림 배경 + 원형 아이콘).
 * 고르면 메모 작성 화면으로 이동한다.
 */
import {
  Image,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { emotionImages } from '../assets';
import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, emotions } from '../theme';

export default function SelectEmotionScreen({ date }: { date?: string }) {
  const { navigate, goHome } = useNav();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <TouchableOpacity onPress={goHome} style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>

        <Text style={styles.title}>오늘의 감정을 골라요</Text>

        <View style={styles.grid}>
          {emotions.map((e) => (
            <TouchableOpacity
              key={e}
              style={styles.item}
              onPress={() => navigate({ name: 'writeNote', emotion: e, date })}
            >
              <Image
                source={emotionImages[e]}
                style={styles.itemImg}
                resizeMode="contain"
              />
              <Text style={styles.itemLabel}>{emotionLabels[e]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.creamBg },
  inner: { flex: 1, padding: 24 },
  back: { paddingVertical: 8 },
  backText: { color: colors.navyMid, fontSize: 30, fontWeight: '700' },
  title: {
    color: colors.navyMid,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 32,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  item: {
    width: '30%',
    alignItems: 'center',
    marginBottom: 28,
  },
  itemImg: { width: 90, height: 90, marginBottom: 10 },
  itemLabel: { color: colors.navyMid, fontSize: 15, fontWeight: '600' },
});
