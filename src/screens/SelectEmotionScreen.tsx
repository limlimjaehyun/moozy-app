/**
 * 감정 선택 화면 — 6개 감정 중 하나를 고른다.
 * 고르면 메모 작성 화면으로 이동한다.
 */
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { useNav } from '../nav/Navigator';
import { colors, emotionLabels, emotions } from '../theme';

export default function SelectEmotionScreen({ date }: { date?: string }) {
  const { navigate, goHome } = useNav();

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <TouchableOpacity onPress={goHome} style={styles.back}>
          <Text style={styles.backText}>‹ 뒤로</Text>
        </TouchableOpacity>

        <Text style={styles.title}>오늘의 감정을 골라요</Text>

        <View style={styles.grid}>
          {emotions.map((e) => (
            <TouchableOpacity
              key={e}
              style={styles.item}
              onPress={() => navigate({ name: 'writeNote', emotion: e, date })}
            >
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
  backText: { color: colors.navyMid, fontSize: 16, fontWeight: '600' },
  title: {
    color: colors.navyMid,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 12,
    marginBottom: 28,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  item: {
    width: '48%',
    aspectRatio: 1.6,
    backgroundColor: colors.white,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: colors.coralLight,
  },
  itemLabel: { color: colors.coral, fontSize: 20, fontWeight: '700' },
});
