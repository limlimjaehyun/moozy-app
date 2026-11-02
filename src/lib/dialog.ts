/**
 * 확인창·알림을 웹과 네이티브에서 모두 동작하게 한다.
 * react-native-web 의 Alert.alert 는 아무것도 표시하지 않아(버튼 콜백도 불리지 않음) 웹에서
 * 로그아웃·삭제 확인이 무반응이었다. 웹은 브라우저 기본 대화상자(포커스 진입·복귀·Esc 닫기를
 * 브라우저가 처리)를, 네이티브는 기존 Alert 를 쓴다.
 */
import { Alert, Platform } from 'react-native';

const isWeb = Platform.OS === 'web';

export function notify(title: string, message?: string): void {
  if (isWeb) {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

export function confirmAction(opts: {
  title: string;
  message?: string;
  confirmText: string;
  cancelText?: string;
  destructive?: boolean;
}): Promise<boolean> {
  const { title, message, confirmText, cancelText = '취소', destructive } = opts;
  if (isWeb) {
    return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message ?? '', [
      { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
