/**
 * MOOZY 색/스타일 토큰 — 웹 디자인 톤과 맞춘다.
 * (웹 CSS 의 코랄/네이비/크림 팔레트 재사용)
 */
export const colors = {
  navy: '#111C2C',
  navyMid: '#1A2B4B',
  coral: '#EE8F78',
  coralLight: '#FFC4AE',
  cream: '#FFF4F1',
  creamBg: '#FFE8E3',
  textLight: '#FBF4F2',
  textGray: '#E3E3E3',
  white: '#FFFFFF',
};

// 웹 home.css 의 배경 그라데이션(네이비→브라운→코랄)을 그대로 옮긴 색 스톱.
// expo-linear-gradient 의 colors/locations 로 사용한다.
export const bgGradient = {
  colors: ['#111C2C', '#111C2C', '#644748', '#EE8F78', '#EE8F78'] as const,
  locations: [0.13, 0.32, 0.51, 0.83, 0.95] as const,
};

export const emotionLabels: Record<string, string> = {
  angry: '짜증',
  excited: '신남',
  happy: '기쁨',
  tired: '피곤',
  sad: '슬픔',
  surprised: '당황',
};

// 감정별 이모지 + 대표색 (정교한 캐릭터 PNG 는 추후 에셋으로 교체)
export const emotionEmoji: Record<string, string> = {
  angry: '😤',
  excited: '🤩',
  happy: '😊',
  tired: '😪',
  sad: '😢',
  surprised: '😲',
};

export const emotionColor: Record<string, string> = {
  angry: '#FF8A7A',
  excited: '#FFB347',
  happy: '#FFD24C',
  tired: '#A7C4E0',
  sad: '#8FA8D8',
  surprised: '#C9A7E0',
};

export const emotions = Object.keys(emotionLabels);
