/**
 * 카카오 OAuth 로그인 훅 (expo-auth-session, 인가코드 방식).
 *
 * 흐름:
 *   1) 카카오 인가 페이지를 띄워 사용자가 로그인
 *   2) 인가코드(code) + redirect_uri 를 받음
 *   3) 백엔드 /auth/kakao/ 로 보내면 서버가 code→token 교환 후 MOOZY JWT 발급
 *
 * Expo Go 에서 동작한다(네이티브 SDK 불필요).
 */
import { makeRedirectUri, useAuthRequest } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';

import { KAKAO_REST_KEY } from '../api/config';
import { useAuth } from './AuthContext';

WebBrowser.maybeCompleteAuthSession();

// 카카오 OAuth 엔드포인트(고정).
const discovery = {
  authorizationEndpoint: 'https://kauth.kakao.com/oauth/authorize',
  tokenEndpoint: 'https://kauth.kakao.com/oauth/token',
};

export function useKakaoLogin(onError?: (msg: string) => void) {
  const { signInKakaoCode } = useAuth();

  // Expo 프록시 없이 앱 스킴으로 리다이렉트(Expo Go: exp://..., 빌드: moozy://).
  const redirectUri = makeRedirectUri({ scheme: 'moozy' });

  const [request, response, promptAsync] = useAuthRequest(
    {
      clientId: KAKAO_REST_KEY,
      redirectUri,
      responseType: 'code',
      scopes: ['profile_nickname'],
      usePKCE: false,
    },
    discovery,
  );

  useEffect(() => {
    if (response?.type === 'success' && response.params.code) {
      signInKakaoCode(response.params.code, redirectUri).catch(() => {
        onError?.('카카오 로그인에 실패했어요. 다시 시도해주세요.');
      });
    } else if (response?.type === 'error') {
      onError?.('카카오 로그인이 취소되었어요.');
    }
    // redirectUri 는 매 렌더 동일하므로 의존성에서 제외해도 안전
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [response]);

  return {
    ready: !!request && !!KAKAO_REST_KEY,
    login: () => promptAsync(),
  };
}
