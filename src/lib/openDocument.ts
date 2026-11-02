/**
 * 개인정보 처리방침·이용약관 열기. 문서는 백엔드 웹 화면(moozy/templates/moozy/privacy_policy.html,
 * terms.html)을 그대로 쓴다. 웹은 새 탭, 네이티브는 앱 안 브라우저로 연다. 실패하면 안내한다.
 */
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { API_BASE } from '../api/config';
import { notify } from './dialog';

export const DOCUMENTS = {
  privacy: { title: '개인정보 처리방침', path: '/calendar/mypage/privacy/' },
  terms: { title: '서비스 이용약관', path: '/calendar/mypage/terms/' },
} as const;

export async function openDocument(kind: keyof typeof DOCUMENTS): Promise<void> {
  const { title, path } = DOCUMENTS[kind];
  const url = `${API_BASE}${path}`;
  try {
    if (Platform.OS === 'web') {
      // 'noopener' 기능 문자열을 주면 성공해도 null 이 와서 차단 여부를 알 수 없다. 대신 열린 뒤 opener 를 끊는다.
      const opened = window.open(url, '_blank');
      if (!opened) {
        notify(`${title}을(를) 새 탭에서 열지 못했어요`, `브라우저의 팝업 차단을 확인해주세요.\n주소: ${url}`);
        return;
      }
      opened.opener = null;
      return;
    }
    await WebBrowser.openBrowserAsync(url);
  } catch {
    notify(`${title}을(를) 열지 못했어요`, `네트워크를 확인하고 다시 시도해주세요.\n주소: ${url}`);
  }
}
