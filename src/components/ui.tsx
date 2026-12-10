import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { T } from '@/lib/theme';
import type { Oshi } from '@/lib/types';

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'primary' ? T.accent : kind === 'danger' ? '#FFF0F0' : T.accentSoft;
  const fg = kind === 'primary' ? '#FFFFFF' : kind === 'danger' ? T.danger : T.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}>
      <Text style={[s.btnText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#B9AFC2" style={s.input} {...props} />
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, selected ? { backgroundColor: T.accent, borderColor: T.accent } : null]}>
      <Text style={{ color: selected ? '#FFF' : T.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function OshiAvatar({ oshi, size = 56 }: { oshi: Pick<Oshi, 'name' | 'colors' | 'photoUri'>; size?: number }) {
  const colors = gradientColors(oshi.colors);
  return (
    <LinearGradient
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${oshi.name || '推し'}の写真`}
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: size, height: size, borderRadius: size / 2, padding: 3 }}>
      {oshi.photoUri ? (
        <Image source={{ uri: oshi.photoUri }} style={{ flex: 1, borderRadius: size / 2 }} contentFit="cover" />
      ) : (
        <View style={{ flex: 1, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: readableTextColor(colors[0]), fontSize: size * 0.4, fontWeight: '800' }}>
            {oshi.name.slice(0, 1) || '♡'}
          </Text>
        </View>
      )}
    </LinearGradient>
  );
}

export function ColorDots({ colors, size = 12 }: { colors: string[]; size?: number }) {
  return (
    <View accessible accessibilityLabel={`推しカラー ${colors.join('、')}`} style={{ flexDirection: 'row', gap: 4 }}>
      {colors.map((c, i) => (
        <View key={i} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, borderWidth: 1, borderColor: '#0001' }} />
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  content: { padding: 16, gap: 16, paddingBottom: 48 },
  card: {
    backgroundColor: T.card,
    borderRadius: T.radius,
    padding: 16,
    shadowColor: '#C9608F',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  btn: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, color: T.sub, fontWeight: '600' },
  input: {
    backgroundColor: T.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: T.text,
  },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: T.line, backgroundColor: T.card, paddingHorizontal: 14, paddingVertical: 8 },
  h1: { fontSize: 22, fontWeight: '800', color: T.text },
  h2: { fontSize: 17, fontWeight: '700', color: T.text },
  sub: { fontSize: 13, color: T.sub },
});
