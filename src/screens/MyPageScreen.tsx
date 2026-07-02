/**
 * 마이페이지 — 웹(mypage.html + mypage.css)을 그대로 재현.
 * 크림 배경, 타이틀 → '○○○ 님' + 우상단 코랄 로그아웃 → 라인 구분 메뉴 리스트
 * (프리미엄/닉네임 변경/개인정보 처리방침/서비스 이용약관). 닉네임 변경은 인라인.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { useNav } from '../nav/Navigator';
import { colors } from '../theme';

export default function MyPageScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const { navigate } = useNav();
  const insets = useSafeAreaInsets();

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [busy, setBusy] = useState(false);

  const displayName = user?.nickname || user?.username || '○○○';

  const onSaveNickname = async () => {
    const name = nickname.trim();
    if (!name) {
      Alert.alert('닉네임을 입력해주세요.');
      return;
    }
    setBusy(true);
    try {
      await api.updateNickname(name);
      await refreshUser();
      setEditing(false);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        Alert.alert('이미 사용 중인 닉네임이에요.');
      } else {
        Alert.alert('변경에 실패했어요', '잠시 후 다시 시도해주세요.');
      }
    } finally {
      setBusy(false);
    }
  };

  const onLogout = () => {
    Alert.alert('로그아웃 할까요?', '', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 15 }]}>
      {/* 웹 .mypage-title */}
      <Text style={styles.title}>마이페이지</Text>

      {/* 이름 + 우상단 로그아웃 */}
      <View style={styles.nameRow}>
        <Text style={styles.userName}>{displayName} 님</Text>
        <TouchableOpacity style={styles.logoutBtn} onPress={onLogout} activeOpacity={0.85}>
          <Text style={styles.logoutText}>로그아웃</Text>
        </TouchableOpacity>
      </View>

      {/* 닉네임 인라인 편집 (편집 모드일 때만 노출) */}
      {editing && (
        <View style={styles.editRow}>
          <TextInput
            style={styles.input}
            value={nickname}
            onChangeText={setNickname}
            autoFocus
            maxLength={30}
            placeholder="새 닉네임"
            placeholderTextColor="#999"
          />
          <TouchableOpacity style={styles.saveBtn} onPress={onSaveNickname} disabled={busy}>
            {busy ? (
              <ActivityIndicator color={colors.white} size="small" />
            ) : (
              <Text style={styles.saveBtnText}>저장</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditing(false)}>
            <Text style={styles.cancelText}>취소</Text>
          </TouchableOpacity>
        </View>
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
        <MenuItem
          label="개인정보 처리방침"
          onPress={() => Alert.alert('개인정보 처리방침', '준비 중입니다.')}
        />
        <MenuItem
          label="서비스 이용약관"
          onPress={() => Alert.alert('서비스 이용약관', '준비 중입니다.')}
        />
      </View>
    </View>
  );
}

function MenuItem({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress} activeOpacity={0.7}>
      <Text style={styles.menuText}>{label}</Text>
      <Text style={styles.menuArrow}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // 웹 .phone: #FFF4F1, padding 15 25
  container: { flex: 1, backgroundColor: colors.cream, paddingHorizontal: 25 },
  // 웹 .mypage-title
  title: {
    color: colors.navyMid,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 28,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // 웹 .user-name
  userName: { color: colors.navyMid, fontSize: 16, fontWeight: '600' },
  // 웹 .logout-btn: 코랄 작은 pill
  logoutBtn: {
    backgroundColor: colors.coral,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  logoutText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  input: {
    flex: 1,
    borderBottomWidth: 2,
    borderBottomColor: colors.coral,
    fontSize: 16,
    paddingVertical: 4,
    color: colors.navyMid,
  },
  saveBtn: {
    backgroundColor: colors.coral,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  cancelBtn: { paddingHorizontal: 8, paddingVertical: 8 },
  cancelText: { color: '#999', fontSize: 13 },
  // 웹 .menu-list
  menuList: { marginTop: 30 },
  // 웹 .menu-item: 하단 라인, padding 18 0
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#FFD2C7',
  },
  menuText: { color: colors.navyMid, fontSize: 16, fontWeight: '500' },
  menuArrow: { color: colors.navyMid, fontSize: 20, fontWeight: '400' },
});
