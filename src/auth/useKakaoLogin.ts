/**
 * 카카오 OAuth 로그인 훅 (인가코드 방식, 백엔드 콜백 브리지 경유).
 *
 * 카카오는 Redirect URI 로 커스텀 스킴(moozy://)을 허용하지 않고 http/https
 * 만 받는다. 그래서:
 *   1) 카카오 인가 페이지를 redirect_uri = 백엔드 https 콜백으로 띄움
 *   2) 카카오 → 백엔드 /auth/kakao/app-callback/?code=XXX 로 리다이렉트
 *   3) 그 브리지 페이지가 moozy://kakao?code=XXX 딥링크로 앱에 복귀
 *   4) 앱이 code 를 받아 백엔드 /api/v1/auth/kakao/ 로 보내 MOOZY JWT 발급
 *
 * WebBrowser.openAuthSessionAsync 로 앱 내장 브라우저(SFSafariViewController /
 * Custom Tabs)를 열어 처리한다. Expo Go·빌드 모두 동작.
 */
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';

import { KAKAO_REDIRECT_URI, KAKAO_REST_KEY } from '../api/config';
import { describeFailure } from '../api/errors';
import { useAuth } from './AuthContext';

WebBrowser.maybeCompleteAuthSession();

const KAKAO_AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize';

// 브리지가 code 를 되돌려주는 앱 딥링크.
const APP_RETURN_URL = 'moozy://kakao';

function buildAuthorizeUrl(): string {
  // scope 는 명시하지 않는다. 콘솔의 동의항목 설정에 profile_nickname 이
  // '선택/미설정'이면 강제 scope 요청이 오히려 에러를 낸다. scope 를 비우면
  // 카카오가 앱에 설정된 기본 동의항목대로 처리하고, 닉네임은 백엔드 allauth
  // 어댑터가 가져온다(없으면 username 폴백).
  const params = new URLSearchParams({
    client_id: KAKAO_REST_KEY,
    redirect_uri: KAKAO_REDIRECT_URI,
    response_type: 'code',
  });
  return `${KAKAO_AUTHORIZE_URL}?${params.toString()}`;
}

/**
 * 카카오 로그인을 쓸 수 있는 환경인가.
 * - 웹: 서버 브리지가 앱 딥링크(moozy://)로만 돌려주므로 웹 페이지로는 돌아올 수 없다 → 미지원.
 *   (웹을 지원하려면 웹 주소를 카카오 콘솔 Redirect URI 에 등록하고 웹 전용 콜백을 만들어야 한다.)
 * - 네이티브: 빌드에 카카오 REST 키가 들어 있어야 한다.
 */
export const KAKAO_SUPPORTED = Platform.OS !== 'web' && !!KAKAO_REST_KEY;

export function useKakaoLogin(onError?: (msg: string) => void) {
  const { signInKakaoCode } = useAuth();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const login = async () => {
    if (running.current || !KAKAO_SUPPORTED) return;
    running.current = true;
    setBusy(true);
    try {
      const result = await WebBrowser.openAuthSessionAsync(
        buildAuthorizeUrl(),
        APP_RETURN_URL,
      );

      if (result.type !== 'success' || !result.url) {
        // 사용자가 창을 닫았거나 취소.
        if (result.type === 'cancel' || result.type === 'dismiss') {
          onError?.('카카오 로그인이 취소됐어요. 이메일로 로그인하거나 다시 시도해주세요.');
        } else {
          onError?.('카카오 로그인에 실패했어요. 이메일로 로그인하거나 다시 시도해주세요.');
        }
        return;
      }

      // moozy://kakao?code=XXX (또는 ?error=XXX) 파싱.
      const query = result.url.split('?')[1] ?? '';
      const params = new URLSearchParams(query);
      const code = params.get('code');
      const error = params.get('error');

      if (error || !code) {
        onError?.('카카오 로그인이 취소됐어요. 이메일로 로그인하거나 다시 시도해주세요.');
        return;
      }

      // 백엔드가 code→token 교환할 때 쓸 redirect_uri 는 인가요청과 동일해야 한다.
      await signInKakaoCode(code, KAKAO_REDIRECT_URI);
    } catch (e) {
      onError?.(`${describeFailure(e, '카카오 로그인')} 이메일로도 로그인할 수 있어요.`);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return {
    supported: KAKAO_SUPPORTED,
    ready: KAKAO_SUPPORTED,
    busy,
    login,
  };
}
