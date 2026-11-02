/**
 * 마이페이지 — 웹(mypage.html + mypage.css) 재현 + 다크모드 대응.
 * 타이틀 → '○○○ 님' + 우상단 코랄 로그아웃 → 라인 구분 메뉴 리스트.
 * 색은 테마 팔레트(useThemedColors)로 라이트/다크 전환된다.
 */
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../api/client';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { confirmAction, notify } from '../lib/dialog';
import { openDocument } from '../lib/openDocument';
import { useNav } from '../nav/Navigator';
import { colors, ThemePalette } from '../theme';

// 서버 규칙(NicknameUpdateSerializer): 앞뒤 공백 제거 후 1~30자.
const MAX_NICKNAME = 30;
import { useThemedColors } from '../theme/ThemeContext';

export default function MyPageScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const { navigate } = useNav();
  const insets = useSafeAreaInsets();
  const p = useThemedColors();
  const styles = useMemo(() => makeStyles(p), [p]);

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [nicknameError, setNicknameError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  const displayName = user?.nickname || user?.username || '○○○';

  const onSaveNickname = async () => {
    const name = nickname.trim();
    if (!name) {
      setNicknameError('닉네임을 입력해주세요. 공백만으로는 만들 수 없어요.');
      return;
    }
    if ([...name].length > MAX_NICKNAME) {
      setNicknameError(`닉네임은 ${MAX_NICKNAME}자까지 쓸 수 있어요. 지금 ${[...name].length}자예요.`);
      return;
    }
    setNicknameError('');
    setBusy(true);
    try {
      await api.updateNickname(name);
      await refreshUser();
      setEditing(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setNicknameError('이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해주세요.');
      } else if (e instanceof ApiError && Array.isArray(e.data?.nickname)) {
        setNicknameError(String(e.data.nickname[0]));
      } else {
        setNicknameError('변경에 실패했어요. 잠시 후 다시 시도해주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  const onLogout = async () => {
    const ok = await confirmAction({
      title: '로그아웃 할까요?',
      message: '아직 서버로 보내지 못한 기록은 이 기기에 남아 있다가 같은 계정으로 다시 로그인하면 이어서 보내요.',
      confirmText: '로그아웃',
      destructive: true,
    });
    if (!ok) return;
    setLoggingOut(true);
    try {
      await signOut(); // 성공하면 로그인 화면으로 바뀌어 이 화면은 사라진다.
    } catch {
      setLoggingOut(false);
      notify('로그아웃하지 못했어요', '기기 저장소에 접근하지 못했어요. 앱을 다시 열고 시도해주세요.');
    }
  };

  const MenuItem = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}
      accessibilityRole="button" accessibilityLabel={label}>
      <Text style={styles.menuText}>{label}</Text>
      <Text style={styles.menuArrow}>›</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      <Text style={styles.title} accessibilityRole="header">마이페이지</Text>

      {/* 이름 + 우상단 로그아웃 */}
      <View style={styles.nameRow}>
        <Text style={styles.userName}>{displayName} 님</Text>
        <TouchableOpacity style={[styles.logoutBtn, loggingOut && styles.dim]} onPress={onLogout} activeOpacity={0.85}
          disabled={loggingOut} accessibilityRole="button" accessibilityLabel="로그아웃"
          accessibilityState={{ busy: loggingOut, disabled: loggingOut }}>
          {loggingOut ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.logoutText}>로그아웃</Text>}
        </TouchableOpacity>
      </View>

      {/* 닉네임 인라인 편집 */}
      {editing && (
        <>
          <View style={styles.editRow}>
            <TextInput
              style={styles.input}
              value={nickname}
              onChangeText={(v) => { setNickname(v); if (nicknameError) setNicknameError(''); }}
              onSubmitEditing={onSaveNickname}
              autoFocus
              placeholder="새 닉네임"
              placeholderTextColor={p.textSecondary}
              accessibilityLabel={`새 닉네임 (${MAX_NICKNAME}자까지)`}
            />
            <TouchableOpacity style={styles.saveBtn} onPress={onSaveNickname} disabled={busy}
              accessibilityRole="button" accessibilityLabel="닉네임 저장">
              {busy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>저장</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => { setEditing(false); setNicknameError(''); }}
              accessibilityRole="button" accessibilityLabel="닉네임 변경 취소">
              <Text style={styles.cancelText}>취소</Text>
            </TouchableOpacity>
          </View>
          {!!nicknameError && <Text style={styles.fieldError} accessibilityRole="alert">{nicknameError}</Text>}
        </>
      )}

      {/* 메뉴 리스트 */}
      <View style={styles.menuList}>
        <MenuItem
          label={user?.is_premium ? '프리미엄 이용중 ✨' : 'MOOZY 프리미엄'}
          onPress={() => navigate({ name: 'subscribe' })}
        />
        <MenuItem label="기록 검색" onPress={() => navigate({ name: 'search' })} />
        <MenuItem
          label="닉네임 변경"
          onPress={() => {
            setNickname(user?.nickname ?? '');
            setEditing((v) => !v);
          }}
        />
        <MenuItem label="설정 (알림·테마·백업)" onPress={() => navigate({ name: 'settings' })} />
        <MenuItem label="계정 관리 (비밀번호·탈퇴)" onPress={() => navigate({ name: 'account' })} />
        <MenuItem label="개인정보 처리방침" onPress={() => void openDocument('privacy')} />
        <MenuItem label="서비스 이용약관" onPress={() => void openDocument('terms')} />
      </View>
    </View>
  );
}

const makeStyles = (p: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: p.surface, paddingHorizontal: 25 },
    title: { color: p.textPrimary, fontSize: 22, fontWeight: '700', marginBottom: 28 },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    userName: { color: p.textPrimary, fontSize: 16, fontWeight: '600' },
    logoutBtn: {
      backgroundColor: colors.coral,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    logoutText: { color: '#fff', fontSize: 12, fontWeight: '600' },
    dim: { opacity: 0.6 },
    fieldError: { color: p.isDark ? '#FF9A8F' : '#B32C28', fontSize: 13, lineHeight: 20, marginTop: 8 },
    editRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
    input: {
      flex: 1,
      borderBottomWidth: 2,
      borderBottomColor: colors.coral,
      fontSize: 16,
      paddingVertical: 4,
      color: p.textPrimary,
    },
    saveBtn: {
      backgroundColor: colors.coral,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
    cancelBtn: { paddingHorizontal: 8, paddingVertical: 8 },
    cancelText: { color: p.textSecondary, fontSize: 13 },
    menuList: { marginTop: 30 },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 18,
      borderBottomWidth: 1,
      borderBottomColor: p.cardBorder,
    },
    menuText: { color: p.textPrimary, fontSize: 16, fontWeight: '500' },
    menuArrow: { color: p.textPrimary, fontSize: 20, fontWeight: '400' },
  });
