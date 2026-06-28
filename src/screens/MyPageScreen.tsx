/**
 * 마이페이지 — 닉네임/프리미엄 표시, 닉네임 변경, 로그아웃.
 * 웹 마이페이지 톤(크림 배경)을 따른다.
 */
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '../api/client';
import { characterImage } from '../assets';
import * as api from '../api/moozy';
import { useAuth } from '../auth/AuthContext';
import { colors } from '../theme';

export default function MyPageScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const insets = useSafeAreaInsets();

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [busy, setBusy] = useState(false);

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
    <View style={[styles.container, { paddingTop: insets.top + 24 }]}>
      <Text style={styles.title}>마이페이지</Text>

      {/* 프로필 카드 */}
      <View style={styles.profileCard}>
        <Image source={characterImage} style={styles.avatar} resizeMode="contain" />
        <View style={styles.profileBody}>
          {editing ? (
            <View style={styles.editRow}>
              <TextInput
                style={styles.input}
                value={nickname}
                onChangeText={setNickname}
                autoFocus
                maxLength={30}
              />
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={onSaveNickname}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>저장</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.nameRow}>
              <Text style={styles.nickname}>{user?.nickname ?? '○○○'}님</Text>
              <TouchableOpacity
                onPress={() => {
                  setNickname(user?.nickname ?? '');
                  setEditing(true);
                }}
              >
                <Text style={styles.editLink}>닉네임 변경</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={[styles.badge, user?.is_premium ? styles.badgePremium : styles.badgeFree]}>
            <Text style={[styles.badgeText, user?.is_premium && styles.badgeTextPremium]}>
              {user?.is_premium ? 'PREMIUM' : '무료 플랜'}
            </Text>
          </View>
        </View>
      </View>

      {/* 메뉴 */}
      <View style={styles.menu}>
        <MenuItem label="서비스 이용약관" onPress={() => Alert.alert('이용약관', '준비 중입니다.')} />
        <MenuItem label="개인정보 처리방침" onPress={() => Alert.alert('개인정보 처리방침', '준비 중입니다.')} />
        {!user?.is_premium && (
          <MenuItem
            label="프리미엄 구독하기"
            highlight
            onPress={() => Alert.alert('프리미엄', '구독은 준비 중이에요.')}
          />
        )}
      </View>

      <View style={styles.spacer} />

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={styles.logoutText}>로그아웃</Text>
      </TouchableOpacity>
    </View>
  );
}

function MenuItem({
  label,
  onPress,
  highlight,
}: {
  label: string;
  onPress: () => void;
  highlight?: boolean;
}) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <Text style={[styles.menuLabel, highlight && styles.menuHighlight]}>{label}</Text>
      <Text style={styles.menuChevron}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cream, paddingHorizontal: 24 },
  title: { color: colors.navyMid, fontSize: 24, fontWeight: '800', marginBottom: 24 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  avatar: { width: 64, height: 64, marginRight: 16 },
  profileBody: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nickname: { color: colors.navyMid, fontSize: 18, fontWeight: '700' },
  editLink: { color: colors.coral, fontSize: 13, fontWeight: '600' },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  saveBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 10,
  },
  badgeFree: { backgroundColor: colors.creamBg },
  badgePremium: { backgroundColor: colors.coral },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.navyMid },
  badgeTextPremium: { color: colors.white },
  menu: { marginTop: 24, backgroundColor: colors.white, borderRadius: 20, overflow: 'hidden' },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F0E6E2',
  },
  menuLabel: { color: colors.navyMid, fontSize: 15 },
  menuHighlight: { color: colors.coral, fontWeight: '700' },
  menuChevron: { color: '#C0B5B0', fontSize: 20 },
  spacer: { flex: 1 },
  logoutBtn: { alignItems: 'center', paddingVertical: 16, marginBottom: 16 },
  logoutText: { color: '#999', fontSize: 15, fontWeight: '600' },
});
