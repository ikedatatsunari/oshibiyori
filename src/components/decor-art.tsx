// 背景アイテムとエフェクトアイテムの絵。画像ファイルを増やさず、グラデーションと図形（と同梱の Fluent 絵文字）で描く
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Text, View, type LayoutChangeEvent } from 'react-native';

import { ItemImg } from './decor';
import { GLOW_IMG } from './gacha/card-frame';
import { STUDIO_BACKGROUNDS, STUDIO_EFFECTS, StudioBackground, StudioEffect } from './studio/art';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 決まった並びの乱数（同じ i なら毎回同じ値） */
function rnd(i: number, k = 1) {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** 端末の「視差効果を減らす」がオンか（オンならエフェクトは止めた絵にする） */
export function useReduceMotion() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setOn(v))
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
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

export const ART_BACKGROUNDS: readonly string[] = ['bg-pastel', 'bg-sky', 'bg-starry', 'bg-gold', ...STUDIO_BACKGROUNDS];

/** 背景アイテムの絵（描けない id は null）。colors は推し色（推し色で染まる背景だけが使う） */
export function BackgroundArt({ id, colors }: { id?: string; colors?: string[] }) {
  const { size, onLayout } = useSize();
  if (!id || !ART_BACKGROUNDS.includes(id)) return null;
  return (
    <View pointerEvents="none" onLayout={onLayout} style={fill}>
      {size ? STUDIO_BACKGROUNDS.includes(id) ? <StudioBackground id={id} colors={colors} w={size.w} h={size.h} /> : <BackgroundBody id={id} w={size.w} h={size.h} /> : null}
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
  if (id === 'bg-starry') {
    // 星空: 夜の色に天の川の帯、たくさんの小さな星、光る星、流れ星
    return (
      <>
        <LinearGradient colors={['#0B0A2E', '#1E1B4B', '#3B1F7A', '#6D28D9']} locations={[0, 0.35, 0.75, 1]} style={fill} />
        <View style={{ position: 'absolute', left: -w * 0.3, top: h * 0.15, width: w * 1.6, height: h * 0.32, transform: [{ rotate: '-28deg' }], opacity: 0.55 }}>
          <LinearGradient colors={['#C4B5FD00', '#C4B5FD55', '#F5D0FE66', '#93C5FD44', '#C4B5FD00']} style={{ flex: 1 }} />
        </View>
        {Array.from({ length: 70 }, (_, i) => {
          const d = 1 + rnd(i, 5) * (i % 9 === 0 ? 2.6 : 1.4);
          return <View key={i} style={{ position: 'absolute', left: rnd(i, 6) * w, top: rnd(i, 9) * h, width: d, height: d, borderRadius: d, backgroundColor: '#FFFFFF', opacity: 0.35 + rnd(i, 10) * 0.65 }} />;
        })}
        {Array.from({ length: 6 }, (_, i) => (
          <View key={`g${i}`} style={{ position: 'absolute', left: rnd(i, 11) * w * 0.9, top: rnd(i, 12) * h * 0.85 }}>
            <Star4 s={m * (0.05 + (i % 3) * 0.025)} glow="#C4B5FD" />
          </View>
        ))}
        {/* 流れ星 */}
        <View style={{ position: 'absolute', left: w * 0.5, top: h * 0.12, width: m * 0.45, height: 2, transform: [{ rotate: '-30deg' }] }}>
          <LinearGradient colors={['#FFFFFF00', '#FFFFFFEE']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: 1 }} />
        </View>
      </>
    );
  }
  // 金屏風: 金の地に、屏風の折り目、金箔の四角い重なり、金の雲（すやり霞）
  const panels = 6;
  const pw = w / panels;
  return (
    <>
      <LinearGradient colors={['#F7D774', '#FFF3C4', '#E9B949', '#FFE9A3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      {Array.from({ length: 48 }, (_, i) => {
        const s = m * (0.1 + rnd(i, 13) * 0.08);
        return <View key={i} style={{ position: 'absolute', left: rnd(i, 14) * w - s / 2, top: rnd(i, 15) * h - s / 2, width: s, height: s, backgroundColor: i % 2 ? '#FFF6D0' : '#D9A23A', opacity: 0.18 + rnd(i, 16) * 0.16 }} />;
      })}
      {[0.28, 0.62].map((y, i) => (
        <View key={`k${i}`} style={{ position: 'absolute', left: i ? w * 0.1 : -w * 0.15, top: h * y, width: w * 1.05, height: m * 0.2, borderRadius: m, overflow: 'hidden' }}>
          <LinearGradient colors={['#FFF8DC00', '#FFF8DCF0', '#F7DC8AE6', '#E9B94900']} locations={[0, 0.35, 0.7, 1]} style={{ flex: 1 }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: m * 0.07, height: 1, backgroundColor: '#B8841F55' }} />
        </View>
      ))}
      {Array.from({ length: panels }, (_, i) => (
        <View key={`p${i}`} style={{ position: 'absolute', left: i * pw, top: 0, bottom: 0, width: pw }}>
          <LinearGradient colors={i % 2 ? ['#FFFFFF22', '#00000010'] : ['#00000012', '#FFFFFF2A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
          {i ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 1, backgroundColor: '#8A5A1255' }} /> : null}
        </View>
      ))}
      <LinearGradient colors={['#FFFFFF00', '#FFFFFF66', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={fill} />
    </>
  );
}

/* ───────── エフェクト ───────── */

export const ART_EFFECTS: readonly string[] = ['fx-sparkle', 'fx-confetti', 'fx-hearts', 'fx-fireworks', 'fx-snow', ...STUDIO_EFFECTS];

const CONFETTI = ['#FF5C9A', '#FFD36B', '#5CE1B9', '#6CC4FF', '#B98CFF', '#FF8A5C'];
const FIRE = ['#FFD36B', '#FF7AB6', '#7FE3FF', '#C49CFF'];

/**
 * エフェクトアイテムの絵。animated=false は止めた絵（画像に書き出すときなど）。
 * 画像づくりコレクションのエフェクト（studio/art.tsx）はいつも止めた絵で、layer で写真の後ろと手前に分けられる。
 * 描けない id は null
 */
export function EffectArt({ id, animated = true, colors, layer, focus }: { id?: string; animated?: boolean; colors?: string[]; layer?: 'back' | 'front'; focus?: number }) {
  const { size, onLayout } = useSize();
  const reduce = useReduceMotion();
  if (!id || !ART_EFFECTS.includes(id)) return null;
  const studio = STUDIO_EFFECTS.includes(id);
  // 前からあるエフェクトは写真の後ろだけ
  if (!studio && layer === 'front') return null;
  return (
    <View pointerEvents="none" onLayout={onLayout} style={[fill, { overflow: 'hidden' }]}>
      {size && studio ? <StudioEffect id={id} colors={colors} w={size.w} h={size.h} layer={layer} focus={focus} /> : size ? <EffectBody key={`${id}-${animated && !reduce ? 'a' : 's'}`} id={id} w={size.w} h={size.h} animated={animated && !reduce} /> : null}
    </View>
  );
}

/** 0→1 を繰り返す値（止めた絵では決まった位置で止める） */
function useLoop(n: number, duration: number, animated: boolean, still?: number) {
  const [vals] = useState(() => Array.from({ length: n }, (_, i) => new Animated.Value(animated ? 0 : (still ?? (i * 0.37) % 1))));
  useEffect(() => {
    if (!animated) return;
    const loops = vals.map((v, i) => {
      // ひとつずつ始まる位置をずらす
      v.setValue((i / n) % 1);
      return Animated.loop(
        Animated.sequence([
          Animated.timing(v, { toValue: 1, duration: duration * (1 - (i / n) % 1), easing: Easing.linear, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
          Animated.timing(v, { toValue: (i / n) % 1, duration: duration * ((i / n) % 1), easing: Easing.linear, useNativeDriver: true }),
        ]),
      );
    });
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [vals, n, duration, animated]);
  return vals;
}

function EffectBody({ id, w, h, animated }: { id: string; w: number; h: number; animated: boolean }) {
  const m = Math.min(w, h);
  const N = id === 'fx-snow' ? 22 : id === 'fx-confetti' ? 20 : id === 'fx-fireworks' ? 3 : id === 'fx-hearts' ? 10 : 14;
  const dur = id === 'fx-sparkle' ? 2600 : id === 'fx-fireworks' ? 2400 : id === 'fx-snow' ? 9000 : id === 'fx-confetti' ? 6000 : 7000;
  // 止めた絵: 花火は全部開いた形で止める
  const vals = useLoop(N, dur, animated, id === 'fx-fireworks' ? 0.5 : undefined);

  if (id === 'fx-sparkle') {
    // キラキラ: 星が順にまたたく
    return (
      <>
        {vals.map((v, i) => (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: rnd(i, 21) * w * 0.92,
              top: rnd(i, 22) * h * 0.92,
              opacity: v.interpolate({ inputRange: [0, 0.2, 0.4, 0.6, 1], outputRange: [0.4, 1, 0.5, 0.4, 0.4] }),
              transform: [{ scale: v.interpolate({ inputRange: [0, 0.2, 0.4, 1], outputRange: [0.5, 1.15, 0.6, 0.5] }) }, { rotate: `${(i % 4) * 12}deg` }],
            }}>
            <Star4 s={m * (0.07 + (i % 4) * 0.025)} color={i % 3 ? '#FFFFFF' : '#FFE27A'} glow={i % 2 ? '#F5A623' : '#FF5C9A'} />
          </Animated.View>
        ))}
      </>
    );
  }
  if (id === 'fx-confetti') {
    // 紙吹雪: 色とりどりの紙がくるくる回りながら落ちる
    return (
      <>
        {vals.map((v, i) => {
          const pw = m * (0.025 + rnd(i, 31) * 0.02);
          return (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: rnd(i, 32) * w,
                top: -pw * 3,
                width: pw,
                height: pw * (i % 3 ? 1.8 : 1),
                borderRadius: i % 4 === 0 ? pw : 1,
                backgroundColor: CONFETTI[i % CONFETTI.length],
                transform: [
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, h + pw * 6] }) },
                  { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, m * 0.06, 0, -m * 0.06, 0] }) },
                  { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 ? 1 : -1) * 720}deg`] }) },
                  { scaleX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [1, 0.2, 1, 0.2, 1] }) },
                ],
              }}
            />
          );
        })}
      </>
    );
  }
  if (id === 'fx-hearts') {
    // ハートの雨: ハートがふわふわ揺れながら上がる（小さなハートの粒も）
    const names = ['pink_heart', 'two_hearts', 'sparkling_heart', 'growing_heart', 'revolving_hearts'];
    return (
      <>
        {vals.map((v, i) => {
          const s = m * (0.08 + rnd(i, 41) * 0.08);
          return (
            <Animated.View
              key={i}
              style={{
                position: 'absolute',
                left: rnd(i, 42) * (w - s),
                top: h,
                opacity: v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 0.95, 0.95, 0] }),
                transform: [
                  { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -h - s * 2] }) },
                  { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, m * 0.05, 0, -m * 0.05, 0] }) },
                  { rotate: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-12deg', '12deg', '-12deg'] }) },
                ],
              }}>
              <ItemImg name={names[i % names.length]} size={s} />
            </Animated.View>
          );
        })}
      </>
    );
  }
  if (id === 'fx-fireworks') {
    // 花火: 3か所で、中心から光の線が広がって消える。動かすのは花火ごとの1まとまり（線は動かさない）
    const centers = [
      { x: 0.28, y: 0.26 },
      { x: 0.72, y: 0.4 },
      { x: 0.45, y: 0.66 },
    ];
    return (
      <>
        {vals.map((v, k) => {
          const c = centers[k];
          const r = m * (0.22 + k * 0.04);
          const col = FIRE[k % FIRE.length];
          const bar = Math.max(1.5, r * 0.035);
          return (
            <Animated.View
              key={k}
              style={{
                position: 'absolute',
                left: c.x * w - r,
                top: c.y * h - r,
                width: r * 2,
                height: r * 2,
                opacity: v.interpolate({ inputRange: [0, 0.04, 0.6, 0.85, 1], outputRange: [0, 1, 1, 0, 0] }),
                transform: [{ scale: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.15, 1, 1.08] }) }, { translateY: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, r * 0.12] }) }],
              }}>
              {Array.from({ length: 16 }, (_, j) => {
                const len = r * (j % 2 ? 0.78 : 1);
                return (
                  // 中心から外へ: 根もとは透明、先へ行くほど明るく、いちばん先で白く光って消える
                  <View key={j} style={{ position: 'absolute', left: r, top: r - bar / 2, width: len, height: bar, transformOrigin: 'left center', transform: [{ rotate: `${(j / 16) * 360}deg` }] }}>
                    <LinearGradient colors={[`${col}00`, `${col}66`, col, '#FFFFFF', '#FFFFFF00']} locations={[0, 0.35, 0.78, 0.92, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: bar }} />
                  </View>
                );
              })}
              {/* 真ん中のやわらかい光 */}
              <Image source={GLOW_IMG} resizeMode="stretch" style={{ position: 'absolute', left: r * 0.45, top: r * 0.45, width: r * 1.1, height: r * 1.1, opacity: 0.55, tintColor: col }} />
            </Animated.View>
          );
        })}
      </>
    );
  }
  // 雪: 大小の雪がゆらゆら落ちる（ときどき結晶）
  return (
    <>
      {vals.map((v, i) => {
        const big = i % 7 === 0;
        const d = big ? Math.max(6, m * 0.07) : Math.max(2, m * (0.012 + rnd(i, 51) * 0.02));
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: rnd(i, 52) * w,
              top: -d * 2,
              opacity: 0.55 + rnd(i, 53) * 0.45,
              transform: [
                { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, h + d * 4] }) },
                { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, m * 0.04, 0, -m * 0.04, 0] }) },
                { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) },
              ],
            }}>
            {big ? <ItemImg name="snowflake" size={d} /> : <View style={{ width: d, height: d, borderRadius: d, backgroundColor: '#FFFFFF', borderWidth: d > 3 ? 1 : 0.5, borderColor: '#9CC4EC' }} />}
          </Animated.View>
        );
      })}
    </>
  );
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
