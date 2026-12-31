// 背景「星空」: 空・月・ガラスの星・雲の海を別々の絵にして、奥行きをつけて動かす
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Animated } from 'react-native';

import { GLOW_IMG } from './gacha/card-frame';
import { Loop3D, useCycle, useKeep3D, useLive3D, type Cycle } from './item3d';
import { STARRY } from './item3d-assets';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** またたく星 [横, 縦, 大きさ]（空の絵の明るい星とは別に、いちばん手前で光る） */
const TWINKLES = [[0.1, 0.07, 0.07], [0.62, 0.05, 0.05], [0.9, 0.13, 0.08], [0.5, 0.27, 0.05], [0.94, 0.42, 0.06], [0.3, 0.44, 0.05], [0.07, 0.6, 0.07], [0.7, 0.62, 0.05]] as const;
/** ガラスの星 [横, 縦, 大きさ]。大きいほど手前 */
const STARS = [[0.77, 0.31, 0.17], [0.13, 0.52, 0.12], [0.86, 0.58, 0.09]] as const;

export function StarryArt({ w, h }: { w: number; h: number }) {
  const live = useLive3D();
  const keep = useKeep3D();
  const m = Math.min(w, h);
  const wide = w / h > 1.3;
  const far = useCycle(150, live);
  const near = useCycle(80, live);
  const sway = useCycle(9, live);
  const blink = useCycle(5.2, live);
  const shoot = useCycle(11, live);
  // 雲の帯は横につながる絵（3:1）。画面より広くして、2枚並べて流す
  const strip = (kind: 'far' | 'near', v: Cycle, k: number, bottom: number) => {
    const sw = Math.max(w, m * 1.6) * k;
    const sh = sw / 3;
    const at = kind === 'far' ? 0.42 : 0.1;
    return (
      <Animated.View style={{ position: 'absolute', left: -sw * at, bottom: bottom * m, width: sw * 3, height: sh, flexDirection: 'row', transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -sw] }) }] }}>
        {[0, 1, 2].map((i) => (
          <Image key={i} source={STARRY[kind]} style={{ width: sw, height: sh }} contentFit="fill" />
        ))}
      </Animated.View>
    );
  };
  const wave = (k: number, amp: number) => sway.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, amp, 0, -amp, 0].map((x) => x * k) });
  const moon = m * 0.44;
  // 推しの切り抜き（画面のまん中）に隠れない、左の上のほう
  const mx = w * (wide ? 0.2 : 0.17);
  const my = h * (wide ? 0.36 : 0.165);
  return (
    <>
      <Image source={STARRY.sky} style={fill} contentFit="cover" contentPosition={wide ? { left: '50%', top: '55%' } : 'center'} />
      {TWINKLES.map(([x, y, s], i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: x * w - (m * s) / 2,
            top: y * h - (m * s) / 2,
            opacity: blink.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 1, 2, 3, 4].map((q) => 0.5 + 0.45 * Math.sin((q / 4 + i * 0.29) * Math.PI * 2)) }),
          }}>
          <Image source={GLOW_IMG} tintColor={i % 3 ? '#FFFFFF' : '#FFD9F0'} style={{ width: m * s, height: m * s }} contentFit="fill" />
          <Image source={GLOW_IMG} tintColor="#FFFFFF" style={{ position: 'absolute', left: m * s * 0.36, top: m * s * 0.36, width: m * s * 0.28, height: m * s * 0.28 }} contentFit="fill" />
        </Animated.View>
      ))}
      {keep ? (
        // 流れ星: 11秒に1回、すっと流れて消える
        <Animated.View
          style={{
            position: 'absolute',
            left: w * 0.62,
            top: h * 0.1,
            width: m * 0.34,
            height: 2,
            opacity: shoot.interpolate({ inputRange: [0, 0.3, 0.32, 0.37, 0.4, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
            transform: [{ rotate: '-32deg' }, { translateX: shoot.interpolate({ inputRange: [0, 0.3, 0.4, 1], outputRange: [m * 0.35, m * 0.35, -m * 0.7, -m * 0.7] }) }],
          }}>
          <LinearGradient colors={['#FFFFFF', '#CFC6FFAA', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: 2 }} />
        </Animated.View>
      ) : null}
      {/* 月のまわりの光と、三日月 */}
      <Image source={GLOW_IMG} tintColor="#FFC8F0" style={{ position: 'absolute', left: mx - moon, top: my - moon, width: moon * 2, height: moon * 2, opacity: 0.42 }} contentFit="fill" />
      <Animated.View style={{ position: 'absolute', left: mx - moon / 2, top: my - moon / 2, transform: [{ translateY: wave(1, m * 0.008) }] }}>
        <Loop3D asset={STARRY.moon} size={moon} />
      </Animated.View>
      {strip('far', far, 1, wide ? 0 : 0.12)}
      {STARS.map(([x, y, s], i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: x * w - (m * s) / 2, top: y * h - (m * s) / 2, transform: [{ translateY: wave(i % 2 ? -1 : 1, m * s * 0.14) }] }}>
          <Loop3D asset={STARRY.star} size={m * s} phase={i * 0.31} />
        </Animated.View>
      ))}
      {strip('near', near, 1.25, wide ? -0.16 : -0.1)}
    </>
  );
}
