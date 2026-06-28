/**
 * 정적 이미지 에셋 매핑.
 * RN 은 require() 로 번들 시점에 이미지를 포함해야 하므로 객체로 매핑한다.
 * (웹 PNG 를 그대로 복사해 와 웹과 동일한 그림을 쓴다)
 */
import { ImageSourcePropType } from 'react-native';

export const emotionImages: Record<string, ImageSourcePropType> = {
  angry: require('../assets/emotions/angry.png'),
  excited: require('../assets/emotions/excited.png'),
  happy: require('../assets/emotions/happy.png'),
  sad: require('../assets/emotions/sad.png'),
  surprised: require('../assets/emotions/surprised.png'),
  tired: require('../assets/emotions/tired.png'),
};

export const characterImage: ImageSourcePropType = require('../assets/emotions/character.png');

// UI 에셋 (로고, 카카오 버튼 등)
export const ui = {
  logo: require('../assets/ui/mozy-logo.png') as ImageSourcePropType,
  icon: require('../assets/ui/mozy_icon.png') as ImageSourcePropType,
  kakaoButton: require('../assets/ui/kakao_login_btn.png') as ImageSourcePropType,
  kakaoBubble: require('../assets/ui/kakao-bubble.png') as ImageSourcePropType,
  backBtn: require('../assets/ui/back_btn.png') as ImageSourcePropType,
  endIcon: require('../assets/ui/end_icon.png') as ImageSourcePropType,
};
