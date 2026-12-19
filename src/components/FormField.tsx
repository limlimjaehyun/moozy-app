/**
 * 라벨·오류 안내가 붙은 입력란(로그인 전 폼: 가입·비밀번호 찾기·코드 재설정).
 * - 화면에 보이는 라벨을 입력란 이름으로 연결한다(보조기술이 '아이디(이메일), 편집 가능'처럼 읽는다).
 * - 오류가 있으면 입력란 바로 아래에 이유를 보여주고, aria-invalid·aria-describedby 로 연결한다.
 * - 바깥에서 ref 로 focus() 할 수 있다(제출 시 첫 오류 칸으로 초점 이동).
 */
import { forwardRef } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';

import { colors } from '../theme';

type Props = TextInputProps & {
  id: string;
  label: string;
  /** 입력란 아래 작은 도움말(예: '8자 이상'). */
  hint?: string;
  error?: string | null;
  inputStyle?: StyleProp<TextStyle>;
};

const FormField = forwardRef<TextInput, Props>(function FormField(
  { id, label, hint, error, inputStyle, ...input },
  ref,
) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <View style={styles.wrap}>
      <Text nativeID={`${id}-label`} style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        nativeID={id}
        accessibilityLabel={label}
        aria-labelledby={`${id}-label`}
        aria-invalid={!!error}
        aria-describedby={describedBy}
        placeholderTextColor="#999"
        style={[inputStyle, styles.inputSpacing, !!error && styles.inputError]}
        {...input}
      />
      {!!hint && !error && <Text nativeID={hintId} style={styles.hint}>{hint}</Text>}
      {!!error && (
        <Text nativeID={errorId} style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
});

export default FormField;

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  label: { color: colors.textGray, fontSize: 13, fontWeight: '700', marginBottom: 6 },
  inputSpacing: { marginBottom: 6 },
  inputError: { borderWidth: 2, borderColor: '#FF8A8A' },
  hint: { color: colors.textGray, fontSize: 12, lineHeight: 17 },
  error: { color: '#FF8A8A', fontSize: 13, lineHeight: 18 },
});
