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

// 다크 모드용 그라데이션(코랄을 죽이고 전체를 더 어둡게).
export const bgGradientDark = {
  colors: ['#0A0F18', '#0A0F18', '#2A2226', '#3A2D2A', '#3A2D2A'] as const,
  locations: [0.13, 0.32, 0.51, 0.83, 0.95] as const,
};

/**
 * 테마 팔레트 — 화면들이 배경/카드/글자에 쓰는 '시맨틱 색'을 라이트/다크로 정의.
 * 코랄(브랜드색)은 두 테마 공통으로 유지하고, 크림/흰 표면 계열만 다크로 뒤집는다.
 * (그라데이션·네이비 화면은 원래 어두워서 다크에서도 톤만 살짝 낮춘다.)
 */
export type ThemePalette = {
  isDark: boolean;
  coral: string;
  // 크림 계열 화면(마이페이지/감정선택/작성/설정/계정/검색)의 표면.
  surface: string; // 화면 배경 (라이트=크림 / 다크=짙은 회남색)
  surfaceAlt: string; // 살짝 다른 표면 (감정선택/작성 배경)
  card: string; // 카드/입력 배경 (라이트=흰색 / 다크=어두운 카드)
  cardBorder: string; // 카드 테두리/구분선
  textPrimary: string; // 주요 글자 (라이트=네이비 / 다크=밝은 회색)
  textSecondary: string; // 보조 글자
  textOnGradient: string; // 그라데이션/네이비 위 글자(양 테마 공통 밝은색)
  // 그라데이션 화면 배경 (LinearGradient 는 최소 2색 튜플을 요구).
  gradient: {
    colors: readonly [string, string, ...string[]];
    locations: readonly [number, number, ...number[]];
  };
};

export const lightPalette: ThemePalette = {
  isDark: false,
  coral: colors.coral,
  surface: '#FFF4F1',
  surfaceAlt: '#FFE8E3',
  card: '#FFFFFF',
  cardBorder: '#FFD2C7',
  textPrimary: '#1A2B4B',
  textSecondary: '#8A8078',
  textOnGradient: '#FBF4F2',
  gradient: bgGradient,
};

export const darkPalette: ThemePalette = {
  isDark: true,
  coral: colors.coral,
  surface: '#15181E',
  surfaceAlt: '#1B1E25',
  card: '#232730',
  cardBorder: '#333842',
  textPrimary: '#ECEAE8',
  textSecondary: '#9AA0A8',
  textOnGradient: '#FBF4F2',
  gradient: bgGradientDark,
};

export const emotionLabels: Record<string, string> = {
  angry: '짜증',
  excited: '신남',
  happy: '기쁨',
  tired: '피곤',
  sad: '슬픔',
  surprised: '당황',
  lethargic: '무기력',
  anxious: '불안',
  calm: '평온·보통',
};

// 감정별 이모지 + 대표색 (정교한 캐릭터 PNG 는 추후 에셋으로 교체)
export const emotionEmoji: Record<string, string> = {
  angry: '😤',
  excited: '🤩',
  happy: '😊',
  tired: '😪',
  sad: '😢',
  surprised: '😲',
  lethargic: '🫥',
  anxious: '😰',
  calm: '😌',
};

export const emotionColor: Record<string, string> = {
  angry: '#FF8A7A',
  excited: '#FFB347',
  happy: '#FFD24C',
  tired: '#A7C4E0',
  sad: '#8FA8D8',
  surprised: '#C9A7E0',
  lethargic: '#9AA0A8',
  anxious: '#B0A4D8',
  calm: '#DDE4EA',
};

export const emotions = Object.keys(emotionLabels);

/**
 * 화면에 보일 감정 이름. 서버 기록·기기 임시 기록·동기화 실패 기록 모두 같은 규칙을 쓴다.
 * 코드(sad 등)로 한글 이름을 찾고, 모르는 코드면 서버가 준 한글 라벨, 그것도 없으면 대체 문구.
 * (기기 기록은 emotion_label 에 코드가 들어 있을 수 있어 라벨보다 코드를 먼저 본다.)
 */
export function emotionName(code?: string | null, label?: string | null): string {
  if (code && emotionLabels[code]) return emotionLabels[code];
  if (label && label !== code) return label;
  return '알 수 없는 감정';
}
