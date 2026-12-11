import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { itemById } from '@/lib/items';
import type { Decor, Oshi } from '@/lib/types';

/** フレーム付きの推し写真。ステッカーとフレームの飾りを周りに置く */
export function DecoratedPhoto({ oshi, size, decor, round = true }: { oshi: Pick<Oshi, 'name' | 'colors' | 'photoUri'>; size: number; decor?: Decor; round?: boolean }) {
  const frame = itemById(decor?.frame);
  const ring = frame?.colors ?? ['#FFFFFF'];
  const ringColors = (ring.length >= 2 ? ring : [ring[0], ring[0]]) as [string, string, ...string[]];
  const pad = Math.max(4, size * 0.05);
  const radius = round ? size / 2 : size * 0.14;
  const inner = size - pad * 2;
  const stickers = (decor?.stickers ?? []).map((id) => itemById(id)?.icon).filter(Boolean) as string[];
  const orn = frame?.ornaments ?? [];
  const ornPos: StyleProp<ViewStyle>[] = [
    { top: -size * 0.06, left: size * 0.42 },
    { top: size * 0.42, right: -size * 0.08 },
    { bottom: -size * 0.06, left: size * 0.42 },
    { top: size * 0.42, left: -size * 0.08 },
  ];
  const stPos: StyleProp<ViewStyle>[] = [
    { top: -size * 0.08, right: -size * 0.04 },
    { bottom: -size * 0.04, left: -size * 0.06 },
    { top: -size * 0.06, left: -size * 0.04 },
  ];
  const fc = gradientColors(oshi.colors);
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={`${oshi.name}の写真`}>
      <LinearGradient colors={ringColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: radius, padding: pad }}>
        {oshi.photoUri ? (
          <Image source={{ uri: oshi.photoUri }} style={{ width: inner, height: inner, borderRadius: radius - pad }} contentFit="cover" />
        ) : (
          <LinearGradient colors={fc} style={{ width: inner, height: inner, borderRadius: radius - pad, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: readableTextColor(fc[0]), fontSize: inner * 0.4, fontWeight: '800' }}>{oshi.name.slice(0, 1) || '♡'}</Text>
          </LinearGradient>
        )}
      </LinearGradient>
      {orn.map((o, i) => (
        <Text key={`o${i}`} style={[{ position: 'absolute', fontSize: size * 0.14 }, ornPos[i % ornPos.length]]}>
          {o}
        </Text>
      ))}
      {stickers.slice(0, 3).map((st, i) => (
        <Text key={`s${i}`} style={[{ position: 'absolute', fontSize: size * 0.22 }, stPos[i]]}>
          {st}
        </Text>
      ))}
    </View>
  );
}

/** 背景アイテム（なければ推しカラー）＋エフェクトを敷く */
export function DecorBackdrop({ colors, decor, style, children }: { colors: string[]; decor?: Decor; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const bg = itemById(decor?.background);
  const fx = itemById(decor?.effect);
  const c = bg?.colors ? gradientColors(bg.colors) : gradientColors(colors);
  return (
    <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ overflow: 'hidden' }, style]}>
      <Scatter icons={[...(bg?.ornaments ?? []), ...(fx?.ornaments ?? [])]} />
      {children}
    </LinearGradient>
  );
}

const SPOTS = [
  { top: '6%', left: '8%' },
  { top: '12%', right: '10%' },
  { top: '38%', left: '4%' },
  { top: '30%', right: '6%' },
  { bottom: '22%', left: '12%' },
  { bottom: '10%', right: '14%' },
  { bottom: '36%', right: '30%' },
  { top: '20%', left: '40%' },
  { bottom: '4%', left: '46%' },
] as const;

export function Scatter({ icons, size = 18 }: { icons: string[]; size?: number }) {
  if (!icons.length) return null;
  return (
    <>
      {SPOTS.map((p, i) => (
        <Text key={i} style={{ position: 'absolute', ...p, fontSize: size * (i % 3 === 0 ? 1.2 : 0.85), opacity: 0.9 }} pointerEvents="none">
          {icons[i % icons.length]}
        </Text>
      ))}
    </>
  );
}
