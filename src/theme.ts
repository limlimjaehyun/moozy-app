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

export const emotionLabels: Record<string, string> = {
  angry: '짜증',
  excited: '신남',
  happy: '기쁨',
  tired: '피곤',
  sad: '슬픔',
  surprised: '당황',
};

export const emotions = Object.keys(emotionLabels);
