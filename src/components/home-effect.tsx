// ホームの背景エフェクトに使う、エフェクトのアイテム（着せ替えの HomeTheme.fxItem）。
// 推しの画面や画像づくりでは止まった絵の6種類（studio/art.tsx）も、ホームでは降らせたり、ただよわせたりする。
// 動かすのは <Live3D> の中だけ。「視差効果を減らす」・古い機種・画面が見えていないときは、散らした形で止まる
import { Image } from 'expo-image';
import { Animated, useWindowDimensions, View } from 'react-native';

import { isFx3D } from '@/lib/item3d';

import { ART_EFFECTS, EffectArt } from './decor-art';
import { Fx3D, run, turn, wave } from './fx3d';
import { useCycle, useLive3D } from './item3d';
import { bokehTints, BOKEH, BUBBLES, FEATHERS, FX, PETALS, type P } from './studio/art';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** カードの文字が読めるように、手前に重ねるときの濃さ。はじめから薄い光や、端だけを通る物は濃いめ */
const FRONT: Record<string, number> = { 'fx-sparkle': 1, 'fx-komorebi': 0.85, 'fx-prism': 0.75, 'fx-leak': 0.85, 'fx-fireworks': 0.6, 'fx-feather': 0.95, 'fx-bokeh': 0.8, 'fx-swirl': 0.7, 'fx-butterfly': 0.85, 'fx-live': 0.6 };

/** 客席を下げる分。下のタブの後ろに沈めて、カードの文字にかからないようにする */
const CROWD_DROP = 34;

/** 推しと光のリングの、画面の中の高さ */
const FOCUS = 0.32;

/**
 * layer='back' は背景のすぐ上（カードの後ろ）、'front' はいちばん手前。どちらもタップは下に通す。
 * 奥と手前に分かれている絵（ライブの光・星くずのリング）だけが、back にも描く
 */
export function HomeItemEffect({ id, colors, layer }: { id?: string; colors: string[]; layer: 'back' | 'front' }) {
  const { width: w, height: h } = useWindowDimensions();
  if (!id || !ART_EFFECTS.includes(id)) return null;
  const split = id === 'fx-live' || id === 'fx-swirl';
  if (layer === 'back' && !split) return null;
  const drift = DRIFT[id];
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[fill, { overflow: 'hidden', opacity: layer === 'back' ? 1 : (FRONT[id] ?? 0.65) }]}>
      {drift ? <Drift {...drift} w={w} h={h} tints={id === 'fx-bokeh' ? bokehTints(colors) : undefined} /> : isFx3D(id) ? <Fx3D id={id} w={w} h={id === 'fx-live' && layer === 'front' ? h + CROWD_DROP : h} colors={colors} focus={FOCUS} layer={split ? layer : undefined} few /> : id === 'fx-komorebi' || id === 'fx-prism' ? <Light src={id === 'fx-komorebi' ? FX.komorebi : FX.prism} w={w} /> : <EffectArt id={id} colors={colors} />}
    </View>
  );
}

type Way = 'fall' | 'rise' | 'float';
type DriftSpec = { src: number; list: P[]; way: Way; secs: number; ratio?: number; k?: number };

const DRIFT: Record<string, DriftSpec | undefined> = {
  'fx-petal': { src: FX.petal, list: PETALS, way: 'fall', secs: 13 },
  'fx-feather': { src: FX.feather, list: FEATHERS, way: 'fall', secs: 20, ratio: 2.066, k: 0.5 },
  'fx-bubble': { src: FX.bubble, list: BUBBLES, way: 'rise', secs: 17 },
  'fx-bokeh': { src: FX.bokeh, list: BOKEH, way: 'float', secs: 10 },
};

/** 粒が降る・昇る・その場でただよう。止めているときは、推しの画面と同じ並びになる */
function Drift({ src, list, way, secs, ratio = 1, k = 1, w, h, tints }: DriftSpec & { w: number; h: number; tints?: string[] }) {
  const v = useCycle(secs, useLive3D());
  const m = Math.min(w, h) * k;
  return list.map(([x, y, s, r = 0, f = 1, o = 1], i) => {
    const sw = m * s;
    const sh = sw * ratio;
    const pad = Math.max(sw, sh);
    // 画面の外から外までの道のりの、いまいる所（y）から始める
    const at = (y * h + pad / 2) / (h + pad);
    const sway = run(v, i * 0.31, wave(m * (way === 'float' ? 0.05 : 0.07)), way === 'float' ? 1 : 2);
    const move =
      way === 'float'
        ? run(v, i * 0.47, wave(m * 0.04))
        : way === 'fall'
          ? run(v, at, [[0, -pad / 2 - y * h], [1, h + pad / 2 - y * h]])
          : run(v, 1 - at, [[0, h + pad / 2 - y * h], [1, -pad / 2 - y * h]]);
    const flip = way === 'fall' ? run(v, i * 0.23, [[0, f], [0.25, 0.25], [0.5, f], [0.75, 1], [1, f]], 2) : f;
    return (
      <Animated.View
        key={i}
        style={{
          position: 'absolute',
          left: x * w - sw / 2,
          top: y * h - sh / 2,
          width: sw,
          height: sh,
          opacity: way === 'float' ? run(v, i * 0.37, [[0, o], [0.5, o * 0.5], [1, o]]) : o,
          transform: [{ translateY: move }, { translateX: sway }, { rotate: turn(v, i * 0.19, [[0, r - 14], [0.5, r + 14], [1, r - 14]]) }, { scaleX: flip }],
        }}>
        <Image source={src} contentFit="fill" tintColor={tints?.[i % tints.length]} style={fill} />
      </Animated.View>
    );
  });
}

/** 差しこむ光（木もれ日・虹のプリズム）: ゆっくりゆれて、明るくなったり弱くなったりする */
function Light({ src, w }: { src: number; w: number }) {
  const v = useCycle(11, useLive3D());
  return (
    <Animated.View style={[fill, { opacity: run(v, 0, [[0, 1], [0.4, 0.55], [0.7, 0.8], [1, 1]]), transform: [{ scale: 1.1 }, { translateX: run(v, 0, wave(w * 0.03)) }, { rotate: turn(v, 0.25, wave(1.4)) }] }]}>
      <Image source={src} contentFit="fill" style={fill} />
    </Animated.View>
  );
}
