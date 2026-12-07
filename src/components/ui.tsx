import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { colors, fonts, radius } from '../theme';

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H({ children }: { children: React.ReactNode }) {
  return <Text style={s.h}>{children}</Text>;
}

export function Body({ children, dim, style }: { children: React.ReactNode; dim?: boolean; style?: object }) {
  return <Text style={[s.body, dim && { color: colors.dim }, style]}>{children}</Text>;
}

type BtnProps = {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};
export function Button({ label, onPress, kind = 'primary', disabled, small, style }: BtnProps) {
  const bg = kind === 'primary' ? colors.blue : 'transparent';
  const border = kind === 'danger' ? colors.err : kind === 'ghost' ? colors.line : colors.blue;
  const fg = kind === 'primary' ? '#021021' : kind === 'danger' ? colors.err : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, small && s.btnSmall, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}
    >
      <Text style={[s.btnText, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, tone = 'dim' }: { label: string; tone?: 'ok' | 'warn' | 'err' | 'blue' | 'dim' }) {
  const c = { ok: colors.ok, warn: colors.warn, err: colors.err, blue: colors.cyan, dim: colors.dim }[tone];
  return (
    <View style={[s.pill, { borderColor: c }]}>
      <Text style={[s.pillText, { color: c }]}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={[s.fill, { width: `${Math.max(2, Math.round(value * 100))}%` }]} />
    </View>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.dim} {...props} style={[s.field, props.style]} />;
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <View style={{ alignItems: 'center', padding: 28, gap: 6 }}>
      <Text style={[s.h, { fontSize: 16 }]}>{title}</Text>
      <Text style={[s.body, { color: colors.dim, textAlign: 'center' }]}>{hint}</Text>
    </View>
  );
}

export function ErrorBanner({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Pressable onPress={onClose} accessibilityRole="alert" accessibilityHint="Kapatmak için dokunun" style={s.banner}>
      <Text style={[s.body, { color: colors.text, flex: 1 }]}>{text}</Text>
      <Text style={[s.body, { color: colors.err }]}>Kapat</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.panel, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  h: { color: colors.text, fontFamily: fonts.semi, fontSize: 18, letterSpacing: 0.2 },
  body: { color: colors.text, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  btn: { borderWidth: 1, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnSmall: { paddingVertical: 8, paddingHorizontal: 12, minHeight: 36 },
  btnText: { fontFamily: fonts.semi, fontSize: 15 },
  pill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  pillText: { fontFamily: fonts.semi, fontSize: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.navy, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.cyan, borderRadius: 3 },
  field: { color: colors.text, fontFamily: fonts.regular, fontSize: 15, backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, minHeight: 44 },
  banner: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#2A0F18', borderWidth: 1, borderColor: colors.err, borderRadius: radius.md, padding: 12 },
});
