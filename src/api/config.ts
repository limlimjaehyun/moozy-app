/**
 * 백엔드 API 설정.
 *
 * 운영 서버(Render)를 기본으로 한다. 로컬 백엔드로 테스트하려면
 * EXPO_PUBLIC_API_BASE 환경변수로 덮어쓴다(예: http://192.168.0.10:8000).
 *   - 실기기에서 로컬 테스트 시 'localhost'는 안 되고 PC의 LAN IP 를 써야 한다.
 */
export const API_BASE =
  process.env.EXPO_PUBLIC_API_BASE?.replace(/\/$/, '') ||
  'https://moozy.onrender.com';

export const API_V1 = `${API_BASE}/api/v1`;

/**
 * 카카오 REST API 키(client_id). 공개돼도 되는 값이라 앱에 둔다.
 * (실제 비밀은 client_secret 이고, 그건 백엔드만 보유)
 * EXPO_PUBLIC_KAKAO_REST_KEY 환경변수로 주입한다.
 */
export const KAKAO_REST_KEY = process.env.EXPO_PUBLIC_KAKAO_REST_KEY || '';

/**
 * 카카오 로그인 redirect_uri.
 * 카카오는 커스텀 스킴(moozy://)을 Redirect URI 로 허용하지 않으므로,
 * 백엔드의 앱 전용 콜백 브리지(https)를 쓴다. 이 페이지가 인가코드를
 * moozy://kakao?code=... 딥링크로 앱에 되돌려준다.
 * 카카오 콘솔의 'Redirect URI' 에 이 값과 정확히 같은 주소가 등록돼 있어야 한다.
 */
export const KAKAO_REDIRECT_URI = `${API_BASE}/auth/kakao/app-callback/`;
