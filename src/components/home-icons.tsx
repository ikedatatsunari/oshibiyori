// ホームの「すぐできること」5つのボタン。金の額に、うるしのような色の板と立体の小物。
// 絵は assets/home/*.webp（scripts/item3d/home.py で描いた自社制作の立体）
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';

export type HomeIconKind = 'create' | 'goods' | 'live' | 'altar' | 'kisekae';

export const HOME_ICON_ART = {
  create: require('../../assets/home/create.webp'),
  goods: require('../../assets/home/goods.webp'),
  live: require('../../assets/home/live.webp'),
  altar: require('../../assets/home/altar.webp'),
  kisekae: require('../../assets/home/kisekae.webp'),
} as const;

/** 絵の中の、額の大きさ（まわりは透明） */
const TILE = 0.81;

/** 押すと少し沈み、軽く手ごたえがあるボタン。size は額の一辺 */
export function HomeIconButton({ kind, label, size = 58, onPress, children }: { kind: HomeIconKind; label: string; size?: number; onPress: () => void; children?: ReactNode }) {
  const [press] = useState(() => new Animated.Value(0));
  const to = (v: number) => Animated.timing(press, { toValue: v, duration: v ? 90 : 220, easing: v ? Easing.out(Easing.quad) : Easing.out(Easing.back(2)), useNativeDriver: true }).start();
  const art = size / TILE;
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
      <Animated.View style={{ width: size, height: size, transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }}>
        <View style={{ position: 'absolute', left: 1, top: 1, right: 1, bottom: 1, borderRadius: size * 0.32, backgroundColor: '#E6BE6A', shadowColor: '#0A0828', shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 5 } }} />
        <Image source={HOME_ICON_ART[kind]} contentFit="contain" style={{ position: 'absolute', left: (size - art) / 2, top: (size - art) / 2, width: art, height: art }} />
      </Animated.View>
      {children}
    </Pressable>
  );
}
