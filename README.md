# MOOZY 모바일 앱 (React Native + Expo)

MOOZY 백엔드(`../code`, Django REST API)를 사용하는 크로스플랫폼(iOS/Android) 앱.

## 구조

```
src/
  api/
    config.ts      # 백엔드 base URL (운영 기본, 환경변수로 로컬 전환)
    tokenStore.ts  # JWT 토큰 SecureStore 저장
    client.ts      # fetch 래퍼 (Bearer 자동첨부 + 401 refresh 재시도)
    moozy.ts       # API 호출 함수 (auth/mood/insight)
  auth/
    AuthContext.tsx # 로그인 상태 전역 관리
  screens/
    LoginScreen.tsx # 이메일/비번 로그인
    HomeScreen.tsx  # 내 정보 + 최근 무드 + 인사이트 요약
  theme.ts          # 색/감정 라벨 (웹 디자인 톤)
App.tsx             # AuthProvider + 로그인/홈 분기
```

## 실행 (실기기 테스트)

### 1) 운영 서버로 (가장 간단)
기본값이 `https://moozy.onrender.com` 이므로 그냥 실행하면 운영 API를 쓴다.
```
cd app
npx expo start
```
폰에 **Expo Go** 앱 설치 후 터미널 QR 스캔.
※ 이메일/비번 계정 필요 (카카오 유저는 비번이 없어 이메일 로그인 불가).

### 2) 로컬 백엔드로 (개발)
PC의 LAN IP 로 백엔드를 띄우고 환경변수로 가리킨다.
```
# 백엔드 (../code)
DJANGO_DEBUG=True DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,<PC_IP> \
  python manage.py runserver 0.0.0.0:8000

# 앱 (이 폴더)
EXPO_PUBLIC_API_BASE=http://<PC_IP>:8000 npx expo start
```
폰과 PC가 **같은 와이파이**여야 한다. `localhost` 는 폰에서 안 됨 → 반드시 PC IP.

## 구현 상태

- [x] API 클라이언트 (JWT, 자동 토큰갱신)
- [x] 이메일 로그인 + 인증 상태 관리
- [x] 홈: 내 정보 / 최근 무드 / 인사이트·패턴 요약
- [ ] 카카오 네이티브 로그인 (expo-auth-session 연동 필요)
- [ ] 무드 작성/수정/삭제 화면
- [ ] 캘린더 / 인사이트 상세 화면
- [ ] 앱 아이콘/스플래시 (MOOZY 브랜딩)
- [ ] EAS Build (스토어 출시용, iOS는 Mac 불필요)

## 백엔드 API 명세
`../docs/MOOZY_API_명세.md`
