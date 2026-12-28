// ホームの見た目「白い出窓」の部品: 金のふちの板、見出し、推しの窓、背景の灯り。
// 窓と小物の絵は assets/home/*.webp（scripts/item3d/home.py で描いた自社制作の立体）。その場で3Dは描かないので、開くのは速いまま。
// 窓の壁と宝石は、推し色の上に白と黒の半透明の絵を重ねて染める
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Animated, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { gradientColors, lighten } from '@/lib/colors';

import { run } from './fx3d';
import { SoftGlow } from './gacha/card-frame';
import { useCycle, useLive3D } from './item3d';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export const HOME_ART = {
  window: require('../../assets/home/window.webp'),
  frame: require('../../assets/home/window-frame.webp'),
  clock: require('../../assets/home/clock.webp'),
  emblem: require('../../assets/home/emblem.webp'),
  corner: require('../../assets/home/corner.webp'),
} as const;

/** 金のふち（窓の金と同じ色） */
export const RIM: G = ['#FFF3C4', '#E6BE6A', '#A8762A', '#F9DE94', '#C79538', '#FFE9AE'];
const HOT: G = ['#FFD0E2', '#FF5C9A', '#D92B78', '#FF9CC2', '#FF5C9A'];
/** 板の白（上から光が当たる） */
export const IVORY: G = ['#FFFFFF', '#FFFBF5', '#F9F0E5'];

/** 金のふちの白い板。中の文字は、背景が明るくても暗くても T.text（濃い色）でよい */
export function HomePanel({ radius, rim = 2.4, hot, style, children }: { radius: number; rim?: number; /** 急ぎ（ふちをピンクにする） */ hot?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={{ borderRadius: radius, backgroundColor: '#E6BE6A', shadowColor: '#0A0828', shadowOpacity: 0.32, shadowRadius: 9, shadowOffset: { width: 0, height: 6 } }}>
      <LinearGradient colors={hot ? HOT : RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius, padding: rim }}>
        <LinearGradient colors={IVORY} style={[{ borderRadius: radius - rim, overflow: 'hidden' }, style]}>
          {children}
          {/* 内がわの細い金の線と、ふちの光 */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 2, left: 2, right: 2, bottom: 2, borderRadius: Math.max(0, radius - rim - 2), borderWidth: 0.7, borderColor: '#DDBB7A99' }} />
        </LinearGradient>
        <View pointerEvents="none" style={[fill, { borderRadius: radius, borderWidth: 0.8, borderTopColor: '#FFFFFFCC', borderLeftColor: '#FFFFFF88', borderRightColor: '#00000022', borderBottomColor: '#00000044' }]} />
      </LinearGradient>
    </View>
  );
}

/** 見出し。左に金のひし形、右に消えていく金の線 */
export function HomeTitle({ children, color, font }: { children: string; color: string; font?: TextStyle | null }) {
  const lit = color === '#FFFFFF';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <LinearGradient colors={RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 9, height: 9, marginLeft: 2, transform: [{ rotate: '45deg' }] }} />
      <Text accessibilityRole="header" style={[{ flexShrink: 1, fontSize: 18, fontWeight: '900', color, ...(lit ? { textShadowColor: '#00000088', textShadowRadius: 4 } : {}) }, font]}>
        {children}
      </Text>
      <LinearGradient colors={['#E6BE6A', '#E6BE6A00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, minWidth: 12, height: 1.4, borderRadius: 1 }} />
    </View>
  );
}

/** 丸い板（推しの切り替え・追加のボタン）の金のふち */
export function GoldRing({ size, width = 1.6 }: { size: number; width?: number }) {
  return (
    <View pointerEvents="none" style={[fill, { borderRadius: size, borderWidth: width, borderTopColor: '#FFF3C4', borderLeftColor: '#F3D489', borderRightColor: '#C79538', borderBottomColor: '#A8762A' }]} />
  );
}

/** 推し色のつやのある板（推し証の帯・当日のタイル・編集ボタン） */
export function GlossBand({ colors, radius = 0, children, style }: { colors: string[]; radius?: number; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = gradientColors(colors);
  return (
    <LinearGradient colors={[lighten(c[0], 0.12), c[0], c[c.length - 1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <LinearGradient pointerEvents="none" colors={['#FFFFFF55', '#FFFFFF05']} style={{ position: 'absolute', left: 3, right: 3, top: 2, height: '42%', borderRadius: Math.max(6, radius - 3) }} />
      {children}
    </LinearGradient>
  );
}

/** 背景の灯り。絵のない背景（推しカラー・パステルなど）には、奥行きの光の玉も足す */
export function HomeLight({ w, h, dark, plain, tint }: { w: number; h: number; dark: boolean; plain: boolean; tint: string }) {
  const orb = dark ? lighten(tint, 0.45) : '#FFFFFF';
  return (
    <View pointerEvents="none" style={[fill, { overflow: 'hidden' }]}>
      <SoftGlow color={dark ? '#FFE7BE' : '#FFFFFF'} style={{ left: -w * 0.35, top: -h * 0.3, width: w * 1.7, height: h * 0.85, opacity: dark ? 0.2 : 0.6 }} />
      {plain ? ORBS.map(([x, y, s, o], i) => <SoftGlow key={i} color={i % 3 === 2 ? lighten(tint, dark ? 0.1 : 0.55) : orb} style={{ left: x * w - (s * w) / 2, top: y * h - (s * w) / 2, width: s * w, height: s * w, opacity: dark ? o * 0.34 : o }} />) : null}
    </View>
  );
}
/** [横, 縦, 大きさ, 濃さ] */
const ORBS = [[0.05, 0.13, 0.5, 0.6], [0.95, 0.1, 0.36, 0.5], [0.9, 0.42, 0.62, 0.6], [0.04, 0.55, 0.42, 0.5], [0.16, 0.86, 0.7, 0.55], [0.88, 0.8, 0.46, 0.6], [0.55, 0.68, 0.3, 0.4]] as const;

/** 電飾の玉の場所（scripts/item3d/home.py の lamp_spots と同じ。窓の幅の半分を1とする） */
const LAMPS = Array.from({ length: 17 }, (_, i) => {
  const u = i / 16;
  const a = Math.PI * (1 - u);
  const r = 0.815 - 0.028 * Math.abs(Math.sin(u * Math.PI * 6));
  return { x: Math.cos(a) * r, y: 0.56 + Math.sin(a) * r - 0.02 };
});

/** 絵の中の高さ 0（窓の床）が、窓の下の端からどれだけ上か（窓の幅の半分を1とする） */
const FLOOR = 0.04;
/** 推しの足を置く高さ（窓の下の端から、窓の幅の半分を1として） */
export const STAND_Y = 0.12;

/**
 * 推しの窓（幅 w・高さ h の、下の端にそろえて置く）。hero があれば、窓いっぱいにその画像を出して窓枠だけを重ねる
 */
export function HomeWindow({ w, h, colors, hero, heroLabel, children }: { w: number; h: number; colors: string[]; hero?: string; heroLabel?: string; children?: ReactNode }) {
  const c = gradientColors(colors);
  const u = w / 2;
  const edge = w * 0.025;
  const base = [lighten(c[0], 0.2), c[0], c[c.length - 1]] as G;
  const gem = w * 0.056;
  const cycle = useCycle(5, useLive3D());
  const art = { position: 'absolute', left: -w * 0.05, bottom: -u * 0.06, width: w * 1.1, height: w * 0.9 } as const;
  return (
    <View style={{ width: w, height: h }}>
      <View style={{ position: 'absolute', left: w * 0.03, right: w * 0.03, top: w * 0.03, bottom: w * 0.02, borderTopLeftRadius: u, borderTopRightRadius: u, backgroundColor: base[1], shadowColor: '#0A0828', shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } }} />
      <LinearGradient colors={base} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ position: 'absolute', left: edge, right: edge, top: edge, bottom: w * 0.02, borderTopLeftRadius: u, borderTopRightRadius: u, overflow: 'hidden' }}>
        {hero ? <Image source={{ uri: hero }} style={fill} contentFit="cover" accessibilityLabel={heroLabel} /> : null}
      </LinearGradient>
      {([[-0.984, 0.061], [0.984, 0.061], [0, 1.534]] as const).map(([x, y], i) => (
        <View key={i} style={{ position: 'absolute', left: u + x * u - gem / 2, bottom: (y + FLOOR) * u - gem / 2, width: gem, height: gem, borderRadius: gem, backgroundColor: c[0] }} />
      ))}
      <Image source={hero ? HOME_ART.frame : HOME_ART.window} contentFit="fill" style={art} />
      {hero
        ? null
        : LAMPS.map((p, i) => {
            const s = w * 0.12;
            return (
              <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: u + p.x * u - s / 2, bottom: (p.y + FLOOR) * u - s / 2, width: s, height: s, opacity: run(cycle, (i % 4) / 4, [[0, 0.8], [0.35, 0.1], [0.7, 1], [1, 0.8]]) }}>
                <SoftGlow color="#FFB03A" style={{ left: 0, top: 0, width: s, height: s }} />
                <SoftGlow color="#FFF6D8" style={{ left: s * 0.27, top: s * 0.27, width: s * 0.46, height: s * 0.46 }} />
              </Animated.View>
            );
          })}
      {children}
    </View>
  );
}
