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
