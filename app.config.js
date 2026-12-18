// 동적 앱 설정.
// app.json 의 정적 설정을 그대로 읽어오고, 빌드 시점의 환경변수(카카오 REST 키)를
// extra 에 주입한다. EXPO_PUBLIC_* 인라인이 EAS eager-bundle 단계에서 누락되는
// 문제가 있어, expo-constants(Constants.expoConfig.extra)로 런타임에 확실히
// 읽도록 한다. app.config.js 는 빌드 컨테이너의 Node 환경에서 실행되므로
// process.env 에 있는 값(eas.json env / EAS 환경변수)을 그대로 받을 수 있다.
const appJson = require('./app.json');

module.exports = ({ config }) => {
  const base = appJson.expo;
  // 웹 정적 호스팅(GitHub Pages 등)용 하위 경로. 설정했을 때만 적용하므로
  // 네이티브 빌드와 로컬 개발(expo start)에는 영향이 없다. 예: /moozy-app
  const webBaseUrl = (process.env.EXPO_WEB_BASE_URL || '').trim();
  return {
    ...config,
    ...base,
    ...(webBaseUrl
      ? { experiments: { ...(base.experiments || {}), baseUrl: webBaseUrl } }
      : {}),
    extra: {
      ...base.extra,
      // 카카오 REST API 키 (= client_id). 공개돼도 되는 값.
      kakaoRestKey:
        process.env.EXPO_PUBLIC_KAKAO_REST_KEY || base.extra?.kakaoRestKey || '',
      apiBase:
        process.env.EXPO_PUBLIC_API_BASE || base.extra?.apiBase || '',
    },
  };
};
