// ホームの推しの後ろの「ステージ」（SSR・UR のアイテム10種）。
// 前もって描いた立体の絵を、奥・動く物・手前に分けて重ね、動く物だけをゆらす。その場で3Dは描かないので、毎回開くホームでも軽い。
// 絵と置き場所は stage-art.ts（scripts/item3d/stages.py が作る）
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';

import { smooth } from '@/lib/item3d';
import type { StageId } from '@/lib/stages';

import { run, turn, wave } from './fx3d';
import { SoftGlow } from './gacha/card-frame';
import { useCycle, useKeep3D, useLive3D, useStillLoad, type Cycle } from './item3d';
import { STAGE_ART, type StageLayer } from './stage-art';

/** 絵の縦横（幅を1として） */
export const STAGE_RATIO = 900 / 1100;
/** 1周の秒数。どの動きも、この間に整数回くり返す */
const SECS = 24;
/** 灯りのまたたき */
const TWINKLE = smooth([[0, 0.85], [0.35, 0.15], [0.7, 1], [1, 0.85]]);

type Move =
  /** 上下にゆれる（絵の幅に対する高さ）。tilt は、いっしょに傾く度数 */
  | { kind: 'bob'; amp: number; laps: number; phase?: number; tilt?: number }
  /** at を中心に、左右にふれる。at は絵の中の位置（0〜1） */
  | { kind: 'sway'; deg: number; laps: number; phase?: number; at: [number, number] }
  /** まわり続ける。マイナスは左まわり。at がなければ、絵のまん中でまわる */
  | { kind: 'spin'; laps: number; at?: [number, number] }
  /** 横に行き来する */
  | { kind: 'slide'; amp: number; laps: number; phase?: number }
  /** ネオンのまたたき */
  | { kind: 'blink'; laps: number; phase?: number };

/** またたく光。[横, 縦, 大きさ]（絵の幅・高さ・幅を1として）と色 */
type Spark = { at: readonly (readonly [number, number, number])[]; color: string };
/** 舞い落ちる物 */
type Fall = { n: number; size: number; spin: number };

const MOVES: Record<StageId, { layers: Record<string, Move>; sparks?: Spark; fall?: Fall }> = {
  'stage-carousel': {
    layers: { 'horse-l': { kind: 'bob', amp: 0.02, laps: 6 }, 'horse-r': { kind: 'bob', amp: 0.02, laps: 6, phase: 0.5 }, 'horse-l2': { kind: 'bob', amp: 0.013, laps: 6, phase: 0.25 }, 'horse-r2': { kind: 'bob', amp: 0.013, laps: 6, phase: 0.75 } },
    sparks: { color: '#FFC56A', at: [[0.045, 0.41, 0.09], [0.16, 0.405, 0.08], [0.3, 0.4, 0.07], [0.7, 0.4, 0.07], [0.84, 0.405, 0.08], [0.955, 0.41, 0.09], [0.12, 0.93, 0.06], [0.3, 0.965, 0.06], [0.7, 0.965, 0.06], [0.88, 0.93, 0.06]] },
  },
  'stage-wings': {
    layers: { 'wing-l': { kind: 'sway', deg: 3, laps: 5, at: [0.47, 0.55] }, 'wing-r': { kind: 'sway', deg: 3, laps: 5, phase: 0.5, at: [0.53, 0.55] } },
    sparks: { color: '#FFF3C8', at: [[0.12, 0.64, 0.16], [0.88, 0.64, 0.16], [0.2, 0.2, 0.08], [0.8, 0.2, 0.08], [0.33, 0.85, 0.07], [0.68, 0.86, 0.07]] },
    fall: { n: 6, size: 0.055, spin: 60 },
  },
  'stage-musicbox': {
    layers: { 'gear-a': { kind: 'spin', laps: 2 }, 'gear-b': { kind: 'spin', laps: -3 }, 'gear-c': { kind: 'spin', laps: -2 }, 'gear-d': { kind: 'spin', laps: 3 } },
    sparks: { color: '#FFFFFF', at: [[0.17, 0.84, 0.1], [0.27, 0.88, 0.07], [0.74, 0.88, 0.06], [0.89, 0.85, 0.09], [0.79, 0.8, 0.06], [0.13, 0.78, 0.06], [0.24, 0.78, 0.06]] },
  },
  'stage-clock': {
    layers: { 'gear-a': { kind: 'spin', laps: 2 }, 'gear-b': { kind: 'spin', laps: -3 }, 'gear-c': { kind: 'spin', laps: -2 }, 'gear-d': { kind: 'spin', laps: 3 }, 'hand-m': { kind: 'spin', laps: 1, at: [0.5, 0.456] } },
    sparks: { color: '#FFB347', at: [[0.095, 0.52, 0.17], [0.905, 0.52, 0.17]] },
  },
  'stage-torii': {
    layers: { 'bough-l': { kind: 'sway', deg: 1.1, laps: 4, at: [0.02, 0.4] }, 'bough-r': { kind: 'sway', deg: 1.1, laps: 4, phase: 0.4, at: [0.98, 0.4] } },
    sparks: { color: '#FFB557', at: [[0.057, 0.735, 0.14], [0.943, 0.735, 0.14]] },
    fall: { n: 9, size: 0.042, spin: 300 },
  },
  'stage-library': {
    layers: { ring: { kind: 'spin', laps: 1 }, 'book-a': { kind: 'bob', amp: 0.018, laps: 5, tilt: 4 }, 'book-b': { kind: 'bob', amp: 0.018, laps: 4, phase: 0.4, tilt: -4 }, 'book-c': { kind: 'bob', amp: 0.014, laps: 6, phase: 0.7, tilt: 5 } },
    sparks: { color: '#FFC46B', at: [[0.095, 0.665, 0.1], [0.12, 0.69, 0.08], [0.9, 0.64, 0.1], [0.875, 0.665, 0.08], [0.22, 0.84, 0.08], [0.78, 0.84, 0.08], [0.15, 0.86, 0.08], [0.85, 0.86, 0.08], [0.82, 0.36, 0.14]] },
  },
  'stage-crystal': {
    layers: { 'float-a': { kind: 'bob', amp: 0.018, laps: 5, tilt: 2 }, 'float-b': { kind: 'bob', amp: 0.018, laps: 4, phase: 0.5, tilt: -2 } },
    sparks: { color: '#F3E4FF', at: [[0.12, 0.6, 0.1], [0.88, 0.58, 0.1], [0.2, 0.75, 0.08], [0.8, 0.76, 0.08], [0.3, 0.35, 0.07], [0.7, 0.3, 0.07], [0.27, 0.6, 0.07], [0.74, 0.55, 0.07], [0.06, 0.8, 0.07], [0.94, 0.82, 0.07]] },
  },
  'stage-neon': {
    layers: { 'neon-heart': { kind: 'blink', laps: 4 }, 'neon-a': { kind: 'blink', laps: 5, phase: 0.3 }, 'neon-b': { kind: 'blink', laps: 3, phase: 0.7 } },
    sparks: { color: '#FF5C7A', at: [[0.18, 0.16, 0.05], [0.42, 0.13, 0.05], [0.62, 0.1, 0.05], [0.86, 0.12, 0.05]] },
  },
  'stage-crane': {
    layers: { claw: { kind: 'slide', amp: 0.035, laps: 3 } },
    sparks: { color: '#FFC56A', at: [[0.07, 0.12, 0.07], [0.25, 0.07, 0.06], [0.5, 0.07, 0.06], [0.75, 0.07, 0.06], [0.93, 0.12, 0.07], [0.065, 0.4, 0.06], [0.935, 0.4, 0.06], [0.065, 0.62, 0.06], [0.935, 0.62, 0.06]] },
  },
  'stage-balloon': {
    layers: { 'balloon-l': { kind: 'bob', amp: 0.022, laps: 3, tilt: 1.6 }, 'balloon-r': { kind: 'bob', amp: 0.022, laps: 4, phase: 0.4, tilt: -1.6 }, 'far-a': { kind: 'bob', amp: 0.012, laps: 3, phase: 0.6 }, 'far-b': { kind: 'bob', amp: 0.012, laps: 4, phase: 0.2 }, front: { kind: 'slide', amp: 0.006, laps: 2 } },
  },
};

/** 一覧や見本に出す、止まった1枚の絵 */
export function StageThumb({ id, w, style, tint }: { id: StageId; w: number; style?: StyleProp<ViewStyle>; tint?: string }) {
  const loaded = useStillLoad();
  return (
    <View pointerEvents="none" style={[{ width: w, height: w * STAGE_RATIO }, style]}>
      <Image source={STAGE_ART[id].thumb} contentFit="fill" tintColor={tint} onLoad={loaded} onError={loaded} style={{ width: w, height: w * STAGE_RATIO }} />
    </View>
  );
}

/**
 * ステージ（絵の幅 w）。children（推し）は、奥と手前のあいだに入る。
 * <Live3D> の中でだけ動く（画面が見えないとき・「視差効果を減らす」がオンのとき・古い機種では止まる）
 */
export function StageArt({ id, w, children }: { id: StageId; w: number; children?: ReactNode }) {
  const v = useCycle(SECS, useLive3D());
  const keep = useKeep3D();
  const { layers, leaf } = STAGE_ART[id];
  const { layers: moves, sparks, fall } = MOVES[id];
  const h = w * STAGE_RATIO;
  const draw = (l: StageLayer) => <Layer key={l.name} l={l} w={w} h={h} v={v} move={moves[l.name]} />;
  return (
    <View pointerEvents="box-none" style={{ width: w, height: h }}>
      {layers.filter((l) => l.name !== 'front').map(draw)}
      {sparks
        ? sparks.at.map(([x, y, s], i) => (
            <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: (x - s / 2) * w, top: y * h - (s / 2) * w, width: s * w, height: s * w, opacity: run(v, ((i * 5) % 8) / 8, TWINKLE, 6) }}>
              <SoftGlow color={sparks.color} style={{ left: 0, top: 0, width: s * w, height: s * w }} />
              <SoftGlow color="#FFFFFF" style={{ left: s * w * 0.3, top: s * w * 0.3, width: s * w * 0.4, height: s * w * 0.4 }} />
            </Animated.View>
          ))
        : null}
      {children}
      {layers.filter((l) => l.name === 'front').map(draw)}
      {keep && fall && leaf
        ? Array.from({ length: fall.n }, (_, i) => {
            // 推しの顔にかからないよう、左右に分けて落とす
            const side = i % 2 ? 1 : -1;
            const x = 0.5 + side * (0.24 + 0.24 * ((i * 0.618) % 1));
            const p = (i * 0.382) % 1;
            const s = fall.size * (0.75 + 0.5 * ((i * 0.271) % 1)) * w;
            return (
              <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: x * w, top: h * 0.12, width: s, height: s, opacity: run(v, p, [[0, 0], [0.1, 1], [0.85, 1], [1, 0]], 2), transform: [{ translateY: run(v, p, [[0, 0], [1, h * 0.78]], 2) }, { translateX: run(v, p, wave(w * 0.035), 6) }, { rotate: turn(v, p, [[0, 0], [1, side * fall.spin]], 2) }] }}>
                <Image source={leaf} contentFit="contain" style={{ width: s, height: s }} />
              </Animated.View>
            );
          })
        : null}
    </View>
  );
}

function Layer({ l, w, h, v, move }: { l: StageLayer; w: number; h: number; v: Cycle; move?: Move }) {
  const [x, y, bw, bh] = l.box;
  const at = { position: 'absolute', left: x * w, top: y * h, width: bw * w, height: bh * h } as const;
  const loaded = useStillLoad();
  const image = <Image source={l.img} contentFit="fill" onLoad={loaded} onError={loaded} style={{ width: bw * w, height: bh * h }} />;
  if (!move) return <View pointerEvents="none" style={at}>{image}</View>;
  return (
    <Animated.View pointerEvents="none" style={[at, moving(move, l, w, h, v)]}>
      {image}
    </Animated.View>
  );
}

function moving(m: Move, l: StageLayer, w: number, h: number, v: Cycle) {
  /** まわす中心を、絵のまん中から at へずらす */
  const about = (at: [number, number] | undefined, rotate: ReturnType<typeof turn>) => {
    const [x, y, bw, bh] = l.box;
    const dx = at ? (at[0] - x - bw / 2) * w : 0;
    const dy = at ? (at[1] - y - bh / 2) * h : 0;
    return { transform: [{ translateX: dx }, { translateY: dy }, { rotate }, { translateX: -dx }, { translateY: -dy }] };
  };
  switch (m.kind) {
    case 'bob':
      return { transform: [{ translateY: run(v, m.phase ?? 0, wave(m.amp * w), m.laps) }, ...(m.tilt ? [{ rotate: turn(v, (m.phase ?? 0) + 0.2, wave(m.tilt), m.laps) }] : [])] };
    case 'slide':
      return { transform: [{ translateX: run(v, m.phase ?? 0, wave(m.amp * w), m.laps) }] };
    case 'spin':
      return about(m.at, turn(v, 0, [[0, 0], [1, m.laps < 0 ? -360 : 360]], Math.abs(m.laps)));
    case 'sway':
      return about(m.at, turn(v, m.phase ?? 0, wave(m.deg), m.laps));
    case 'blink':
      return { opacity: run(v, m.phase ?? 0, [[0, 1], [0.5, 1], [0.53, 0.45], [0.56, 1], [0.6, 0.6], [0.63, 1], [1, 1]], m.laps) };
  }
}
