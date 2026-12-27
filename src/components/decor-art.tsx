// 背景アイテムとエフェクトアイテムの絵。画像ファイルを増やさず、グラデーションと図形（と同梱の Fluent 絵文字）で描く
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Animated, Text, View, type LayoutChangeEvent } from 'react-native';

import { BACK3D_IDS, FX3D_IDS, isBack3D, isFx3D, phaseTable } from '@/lib/item3d';
import { useReduceMotion } from '@/lib/reduce-motion';

import { Back3D } from './backs3d';
import { Fx3D } from './fx3d';
import { useCycle } from './item3d';
import { STUDIO_BACKGROUNDS, STUDIO_EFFECTS, StudioBackground, StudioEffect } from './studio/art';

export { useReduceMotion };

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 決まった並びの乱数（同じ i なら毎回同じ値） */
function rnd(i: number, k = 1) {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** 自分の大きさを測ってから描く */
function useSize() {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!size || Math.abs(size.w - width) > 1 || Math.abs(size.h - height) > 1) setSize({ w: width, h: height });
  };
  return { size, onLayout };
}

/** 四方に光る星（✦）。まわりにぼんやりした光をつける */
function Star4({ s, color = '#FFFFFF', glow = '#FFFFFF' }: { s: number; color?: string; glow?: string }) {
  return (
    <Text allowFontScaling={false} style={{ width: s * 1.4, textAlign: 'center', fontSize: s, lineHeight: s * 1.25, color, textShadowColor: glow, textShadowRadius: s * 0.5 }}>
      ✦
    </Text>
  );
}

/* ───────── 背景 ───────── */

export const ART_BACKGROUNDS: readonly string[] = ['bg-pastel', 'bg-sky', ...BACK3D_IDS, ...STUDIO_BACKGROUNDS];

/** 背景アイテムの絵（描けない id は null）。colors は推し色（推し色で染まる背景だけが使う） */
export function BackgroundArt({ id, colors }: { id?: string; colors?: string[] }) {
  const { size, onLayout } = useSize();
  if (!id || !ART_BACKGROUNDS.includes(id)) return null;
  return (
    <View pointerEvents="none" onLayout={onLayout} style={fill}>
      {size ? isBack3D(id) ? <Back3D id={id} colors={colors} w={size.w} h={size.h} /> : STUDIO_BACKGROUNDS.includes(id) ? <StudioBackground id={id} colors={colors} w={size.w} h={size.h} /> : <BackgroundBody id={id} w={size.w} h={size.h} /> : null}
    </View>
  );
}

function BackgroundBody({ id, w, h }: { id: string; w: number; h: number }) {
  const m = Math.min(w, h);
  if (id === 'bg-pastel') {
    // ゆめかわ: ピンク〜ラベンダーに、光の玉（ボケ）と斜めの光の帯
    return (
      <>
        <LinearGradient colors={['#FFD6E8', '#F6DDF6', '#E3D9FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
        <LinearGradient colors={['#FFFFFF00', '#FFFFFF55', '#FFFFFF00']} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={fill} />
        {Array.from({ length: 14 }, (_, i) => {
          const d = m * (0.08 + rnd(i) * 0.22);
          return (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: rnd(i, 2) * w - d / 2,
                top: rnd(i, 3) * h - d / 2,
                width: d,
                height: d,
                borderRadius: d,
                backgroundColor: i % 3 ? '#FFFFFF' : '#FFC2DC',
                opacity: 0.16 + rnd(i, 4) * 0.22,
                borderWidth: i % 2 ? 1 : 0,
                borderColor: '#FFFFFFAA',
              }}
            />
          );
        })}
        {Array.from({ length: 6 }, (_, i) => (
          <View key={`s${i}`} style={{ position: 'absolute', left: rnd(i, 7) * w * 0.9, top: rnd(i, 8) * h * 0.9 }}>
            <Star4 s={m * (0.04 + (i % 3) * 0.015)} glow="#FF9CC2" />
          </View>
        ))}
      </>
    );
  }
  if (id === 'bg-sky') {
    // そらいろ: 上が濃い空、右上に日の光、ふわふわの雲
    const cloud = (cx: number, cy: number, s: number, k: number) => (
      <View key={k} style={{ position: 'absolute', left: cx - s, top: cy - s * 0.5, width: s * 2, height: s, opacity: 0.95 }}>
        <View style={{ position: 'absolute', left: s * 0.05, bottom: 0, width: s * 1.9, height: s * 0.42, borderRadius: s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', left: s * 0.3, bottom: s * 0.12, width: s * 0.7, height: s * 0.7, borderRadius: s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', left: s * 0.8, bottom: s * 0.15, width: s * 0.85, height: s * 0.85, borderRadius: s, backgroundColor: '#FFFFFF' }} />
        <View style={{ position: 'absolute', left: s * 0.05, bottom: 0, width: s * 1.9, height: s * 0.16, borderRadius: s, backgroundColor: '#D8ECFA' }} />
      </View>
    );
    return (
      <>
        <LinearGradient colors={['#7EC8FF', '#BDE3FF', '#EAF6FF', '#FFFFFF']} locations={[0, 0.35, 0.75, 1]} style={fill} />
        {[0.9, 0.62, 0.4, 0.22].map((r, i) => (
          <View key={`sun${i}`} style={{ position: 'absolute', right: -m * r * 0.5 + m * 0.12, top: -m * r * 0.5 + m * 0.1, width: m * r, height: m * r, borderRadius: m, backgroundColor: '#FFFFFF', opacity: 0.12 + i * 0.12 }} />
        ))}
        {cloud(w * 0.22, h * 0.24, m * 0.2, 1)}
        {cloud(w * 0.78, h * 0.46, m * 0.16, 2)}
        {cloud(w * 0.35, h * 0.7, m * 0.24, 3)}
        {cloud(w * 0.86, h * 0.86, m * 0.18, 4)}
      </>
    );
  }
  return null;
}

/* ───────── エフェクト ───────── */

export const ART_EFFECTS: readonly string[] = ['fx-sparkle', ...FX3D_IDS, ...STUDIO_EFFECTS];

/**
 * エフェクトアイテムの絵。立体のもの（fx3d.tsx）は <Live3D> の中でだけ動く。animated=false は「キラキラ」を止める（画像に書き出すときなど）。
 * 画像づくりコレクションのエフェクト（studio/art.tsx）はいつも止めた絵。layer で写真の後ろと手前に分けられる。
 * 描けない id は null
 */
export function EffectArt({ id, animated = true, colors, layer, focus = 0.45 }: { id?: string; animated?: boolean; colors?: string[]; layer?: 'back' | 'front'; focus?: number }) {
  const { size, onLayout } = useSize();
  const reduce = useReduceMotion();
  if (!id || !ART_EFFECTS.includes(id)) return null;
  // キラキラは写真の後ろだけ
  if (id === 'fx-sparkle' && layer === 'front') return null;
  const at = { w: size?.w ?? 0, h: size?.h ?? 0, colors, layer };
  return (
    <View pointerEvents="none" onLayout={onLayout} style={[fill, { overflow: 'hidden' }]}>
      {!size ? null : isFx3D(id) ? <Fx3D id={id} {...at} focus={focus} /> : id === 'fx-sparkle' ? <SparkleArt w={size.w} h={size.h} animated={animated && !reduce} /> : <StudioEffect id={id} {...at} />}
    </View>
  );
}

/** キラキラ: 星が順にまたたく */
function SparkleArt({ w, h, animated }: { w: number; h: number; animated: boolean }) {
  const m = Math.min(w, h);
  const v = useCycle(2.6, animated);
  return Array.from({ length: 14 }, (_, i) => {
    const key = (keys: [number, number][]) => {
      const t = phaseTable(i / 14, keys);
      return v.interpolate({ inputRange: t.at, outputRange: t.out });
    };
    return (
      <Animated.View
        key={i}
        style={{
          position: 'absolute',
          left: rnd(i, 21) * w * 0.92,
          top: rnd(i, 22) * h * 0.92,
          opacity: key([[0, 0.4], [0.2, 1], [0.4, 0.5], [0.6, 0.4], [1, 0.4]]),
          transform: [{ scale: key([[0, 0.5], [0.2, 1.15], [0.4, 0.6], [1, 0.5]]) }, { rotate: `${(i % 4) * 12}deg` }],
        }}>
        <Star4 s={m * (0.07 + (i % 4) * 0.025)} color={i % 3 ? '#FFFFFF' : '#FFE27A'} glow={i % 2 ? '#F5A623' : '#FF5C9A'} />
      </Animated.View>
    );
  });
}

/** 暗い地で見せるエフェクト（光のもの） */
export const NIGHT_EFFECTS: readonly string[] = ['fx-fireworks', 'fx-sparkle', 'fx-swirl', 'fx-live', 'fx-bokeh', 'fx-butterfly'];

/** 一覧・カード用の小さな見本（背景・エフェクト） */
export function ArtTile({ id, kind, size, colors }: { id: string; kind: 'background' | 'effect'; size: number; colors?: string[] }) {
  const base: G = kind === 'effect' ? (NIGHT_EFFECTS.includes(id) ? ['#1E1B4B', '#4C1D95'] : id === 'fx-snow' ? ['#6CA8E8', '#C7E3FF'] : ['#FFD6E8', '#E3D9FF']) : ((colors?.length ?? 0) >= 2 ? (colors as G) : ['#FFE3EF', '#FFFFFF']);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.2, overflow: 'hidden', borderWidth: 1, borderColor: '#0000000F' }}>
      <LinearGradient colors={base} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      {kind === 'background' ? <BackgroundArt id={id} colors={colors} /> : <EffectArt id={id} animated={false} colors={colors} />}
    </View>
  );
}
