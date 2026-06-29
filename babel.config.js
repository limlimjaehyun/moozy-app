// Expo 기본 babel 설정.
// babel-preset-expo 가 EXPO_PUBLIC_* 환경변수를 빌드 시점에 실제 값으로
// 인라인(치환)해 준다. 이 설정이 없으면 process.env.EXPO_PUBLIC_KAKAO_REST_KEY
// 등이 치환되지 않아 런타임에 undefined 가 되고, 카카오 client_id 가 비어
// KOE101(invalid_client) 이 발생한다.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
