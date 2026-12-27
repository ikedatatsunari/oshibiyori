// ホームの「すぐできること」5つのボタン。祭壇やガチャ景品と同じ、金のふち・宝石のような地・光・つやで1組にそろえる。
// 中の絵は assets/home/*.png（scripts/gen-home-icons.py で作った自社制作の画像）
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';

import { Glint, SoftGlow } from '@/components/gacha/card-frame';

type G = [string, string, ...string[]];

export type HomeIconKind = 'create' | 'goods' | 'live' | 'altar' | 'itabag';

const ART = {
  create: require('../../assets/home/create.png'),
  goods: require('../../assets/home/goods.png'),
  live: require('../../assets/home/live.png'),
  altar: require('../../assets/home/altar.png'),
  itabag: require('../../assets/home/itabag.png'),
} as const;

/** 5つで共通の金のふち（祭壇の額縁と同じ金） */
const RIM: G = ['#FFF6C9', '#E2B65C', '#9A6A1E', '#FFE9A3', '#C9973A'];

/** ボタンごとの宝石の色（明るい → 深い）と、後ろの光の色 */
const GEM: Record<HomeIconKind, { gem: G; glow: string }> = {
  create: { gem: ['#FF7AB0', '#B0175A', '#5A0730'], glow: '#FF7AB0' },
  goods: { gem: ['#FFC85E', '#B8600A', '#5A2A00'], glow: '#FFC24A' },
  live: { gem: ['#B49BFF', '#5A2EC4', '#24105E'], glow: '#A98BFF' },
  altar: { gem: ['#7CC4FF', '#1D5FC4', '#08245E'], glow: '#6BB8FF' },
  itabag: { gem: ['#7FE8CF', '#138A72', '#05392E'], glow: '#5EE6C8' },
};

/** ボタンの絵（size は宝石の板の一辺） */
export function HomeIcon({ kind, size = 58, press }: { kind: HomeIconKind; size?: number; press?: Animated.Value }) {
  const { gem, glow } = GEM[kind];
  const r = size * 0.32;
  const rim = Math.max(2, size * 0.045);
  const scale = press ? press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) : 1;
  const lift = press ? press.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.06] }) : 0;
  const tilt = press ? press.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) : '-4deg';
  return (
    <View style={{ width: size, height: size }}>
      {/* 後ろの光（暗い背景でも、明るい背景でも浮いて見える） */}
      <SoftGlow color={glow} style={{ left: -size * 0.35, top: -size * 0.25, width: size * 1.7, height: size * 1.6, opacity: 0.55 }} />
      <Animated.View style={{ width: size, height: size, transform: [{ scale }] }}>
        {/* 金のふち */}
        <LinearGradient colors={RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: r }} />
        <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: r, borderWidth: 1, borderTopColor: '#FFFFFFE0', borderLeftColor: '#FFFFFFB0', borderRightColor: '#00000033', borderBottomColor: '#00000055' }} />
        {/* 宝石の地 */}
        <View style={{ position: 'absolute', left: rim, top: rim, width: size - rim * 2, height: size - rim * 2, borderRadius: r - rim, overflow: 'hidden' }}>
          <LinearGradient colors={gem} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
          {/* 絵の後ろの光（深い色の地の上で、明るい絵が浮かぶ） */}
          <SoftGlow color={glow} style={{ left: -size * 0.15, top: -size * 0.1, width: size * 1.1, height: size * 1.1, opacity: 0.9 }} />
          <SoftGlow color="#FFFFFF" style={{ left: -size * 0.2, top: -size * 0.55, width: size * 1.2, height: size * 0.95, opacity: 0.45 }} />
          {/* 上のつや */}
          <LinearGradient colors={['#FFFFFF88', '#FFFFFF00']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: 'absolute', left: size * 0.06, right: size * 0.06, top: size * 0.03, height: size * 0.36, borderRadius: r }} />
          {/* 下のくぼみの影 */}
          <LinearGradient colors={['#00000000', '#00000038']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: size * 0.3 }} />
          <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: r - rim, borderWidth: 1, borderColor: '#FFFFFF55' }} />
        </View>
      </Animated.View>
      {/* 中の絵は板から少し浮かせ、上へはみ出させて奥行きを出す */}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: size * 0.02, top: -size * 0.12, width: size * 0.96, height: size * 0.96, transform: [{ translateY: lift }, { rotate: tilt }, { scale }] }}>
        <Image source={ART[kind]} style={{ width: '100%', height: '100%' }} contentFit="contain" />
      </Animated.View>
      {/* きらめき（ガチャ景品と同じ、細く先が消える光） */}
      <Glint s={size * 0.36} color="#FFD86B" style={{ left: size * 0.7, top: -size * 0.16 }} />
      <Glint s={size * 0.18} color="#FFD86B" style={{ left: size * 0.88, top: size * 0.12 }} />
    </View>
  );
}

/** 押すと少し沈んで、絵が持ち上がり、軽く手ごたえがあるボタン */
export function HomeIconButton({ kind, label, size, onPress, children }: { kind: HomeIconKind; label: string; size?: number; onPress: () => void; children?: ReactNode }) {
  const [press] = useState(() => new Animated.Value(0));
  const to = (v: number) => Animated.timing(press, { toValue: v, duration: v ? 90 : 220, easing: v ? Easing.out(Easing.quad) : Easing.out(Easing.back(2)), useNativeDriver: true }).start();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => {
        to(1);
        Haptics.selectionAsync().catch(() => {});
      }}
      onPressOut={() => to(0)}
      onPress={onPress}
      style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <HomeIcon kind={kind} size={size} press={press} />
      {children}
    </Pressable>
  );
}
