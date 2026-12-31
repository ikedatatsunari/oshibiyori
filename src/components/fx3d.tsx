// 動く3Dのエフェクト（SSR・UR）。小さな立体を、奥行き（大きさ・速さ・濃さ）をつけて並べて動かす。
// 1つの時計（0→1）から、1つずつ進みぐあいをずらして動かすので、どの瞬間も全体が途切れない
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, type ReactNode } from 'react';
import { Animated } from 'react-native';

import { gradientColors, lighten } from '@/lib/colors';
import { phaseTable, smooth, type Fx3DId } from '@/lib/item3d';

import { FadeLoop } from './backs3d';
import { SoftGlow } from './gacha/card-frame';
import { Loop3D, useCycle, useLive3D, type Cycle } from './item3d';
import { BUTTERFLY, CONFETTI3D, FIREWORKS, HEART, LEAK, LEAK_ORB, LIVE, SNOW, STARDUST, SWIRL } from './item3d-assets';

type G = [string, string, ...string[]];
type Keys = [u: number, value: number][];
/** few=true は、同時に動かす絵の種類を減らす（ほかにも動く絵が多いホームで、メモリを抑える） */
type Props = { w: number; h: number; colors?: string[]; layer?: 'back' | 'front'; focus: number; few?: boolean };
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

function rnd(i: number, k = 1) {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** 進みぐあい phase から始めて、1周で laps 回くり返す動き */
export const run = (v: Cycle, phase: number, keys: Keys, laps = 1) => {
  const t = phaseTable(phase, keys, laps);
  return v.interpolate({ inputRange: t.at, outputRange: t.out });
};
export const turn = (v: Cycle, phase: number, keys: Keys, laps = 1) => {
  const t = phaseTable(phase, keys, laps);
  return v.interpolate({ inputRange: t.at, outputRange: t.out.map((x) => `${x}deg`) });
};
/** ゆらゆら（-a〜a） */
export const wave = (a: number): Keys => Array.from({ length: 25 }, (_, i) => [i / 24, a * Math.sin((i / 24) * Math.PI * 2)]);
/** a と b のあいだを行き来する（端ではゆっくり） */
export const swing = (a: number, b: number): Keys => smooth([[0, a], [0.5, b], [1, a]], 12);

const FX: Record<Fx3DId, (p: Props) => ReactNode> = {
  'fx-hearts': Hearts,
  'fx-confetti': Confetti,
  'fx-fireworks': Fireworks,
  'fx-snow': Snow,
  'fx-butterfly': Butterflies,
  'fx-swirl': Swirl,
  'fx-leak': Leak,
  'fx-live': LiveLights,
};

/** layer='back' は写真の後ろ、'front' は写真の手前、なしは両方 */
export function Fx3D({ id, ...p }: Props & { id: Fx3DId }) {
  const Fx = FX[id];
  return <Fx {...p} />;
}

/** ハートの雨: ガラスのハートが、回りながらゆっくり舞い上がる。まん中（推しと名前）は空けておく */
function Hearts({ w, h, layer }: Props) {
  const v = useCycle(13, useLive3D());
  if (layer === 'front') return null;
  const m = Math.min(w, h);
  return Array.from({ length: 16 }, (_, i) => {
    // 左右に8個ずつ、同じ間をあけて昇る
    const left = i % 2 === 0;
    const near = i % 8 === 1 || i % 8 === 4;
    const s = m * (near ? 0.25 : i % 3 ? 0.15 + rnd(i, 41) * 0.05 : 0.09 + rnd(i, 41) * 0.04);
    // 左右の端の帯だけを通る。大きいハートほど外側
    const lane = near ? -s * 0.3 + rnd(i, 42) * w * 0.04 : rnd(i, 42) * Math.max(0, w * 0.23 - s);
    const x = left ? lane : w - s - lane;
    const at = Math.floor(i / 2) / 8 + (left ? 0 : 0.07);
    return (
      <Animated.View
        key={i}
        style={{
          position: 'absolute',
          left: x,
          top: h,
          opacity: run(v, at, [[0, 0], [0.06, 1], [0.9, 1], [1, 0]]),
          transform: [{ translateY: run(v, at, [[0, 0], [1, -h - s * 1.1]]) }, { translateX: run(v, at, wave(m * 0.02)) }, { rotate: turn(v, at, wave(13)) }],
        }}>
        <Loop3D asset={HEART} size={s} phase={(i * 0.37) % 1} min={20} />
      </Animated.View>
    );
  });
}

/** 紙吹雪: 箔の紙と巻いたテープが、裏返りながら落ちる */
function Confetti({ w, h, layer, few }: Props) {
  const v = useCycle(14, useLive3D());
  if (layer === 'front') return null;
  const m = Math.min(w, h);
  return Array.from({ length: 28 }, (_, i) => {
    const near = i % 7 === 0;
    const s = m * (near ? 0.17 : 0.08 + rnd(i, 31) * 0.045);
    const x = near ? (i % 14 ? w - s * 0.7 : -s * 0.3) : ((i * 0.618) % 1) * w - s / 2;
    const at = (i * 0.382) % 1;
    const laps = near || i % 3 === 0 ? 2 : 1;
    return (
      <Animated.View
        key={i}
        style={{
          position: 'absolute',
          left: x,
          top: -s * 1.2,
          transform: [{ translateY: run(v, at, [[0, 0], [1, h + s * 2.4]], laps) }, { translateX: run(v, at, wave(m * 0.05), laps) }, { rotate: turn(v, at, [[0, 0], [1, i % 2 ? 360 : -360]], laps) }],
        }}>
        <Loop3D asset={CONFETTI3D[i % (few ? 3 : CONFETTI3D.length)]} size={s} phase={rnd(i, 33)} min={12} />
      </Animated.View>
    );
  });
}

/** 花火: 奥行きのある光の玉が、場所と時間をずらして開く */
function Fireworks({ w, h, layer }: Props) {
  if (layer === 'front') return null;
  const m = Math.min(w, h);
  const at = [
    [0.24, 0.2, 0.62, 0, 0],
    [0.78, 0.3, 0.7, 1, 0.9],
    [0.42, 0.52, 0.5, 2, 0.12],
    [0.84, 0.68, 0.46, 0, 0.94],
    [0.16, 0.74, 0.54, 1, 0.06],
  ] as const;
  return at.map(([x, y, k, kind, phase], i) => {
    const s = m * k;
    return <Loop3D key={i} asset={FIREWORKS[kind]} size={s} phase={phase} style={{ position: 'absolute', left: x * w - s / 2, top: y * h - s / 2 }} min={30} />;
  });
}

/** 雪: 氷の結晶がゆっくり回りながら降る。奥には、ぼんやりした小さな雪 */
function Snow({ w, h, layer }: Props) {
  const v = useCycle(18, useLive3D());
  if (layer === 'front') return null;
  const m = Math.min(w, h);
  return (
    <>
      {Array.from({ length: 24 }, (_, i) => {
        const d = m * (0.03 + rnd(i, 51) * 0.045);
        const at = (i * 0.618) % 1;
        const laps = 1 + (i % 2);
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: rnd(i, 52) * w - d / 2, top: -d, opacity: 0.5 + rnd(i, 53) * 0.5, transform: [{ translateY: run(v, at, [[0, 0], [1, h + d * 2]], laps) }, { translateX: run(v, at, wave(m * 0.03), laps) }] }}>
            <SoftGlow color="#FFFFFF" style={{ width: d, height: d }} />
          </Animated.View>
        );
      })}
      {Array.from({ length: 10 }, (_, i) => {
        const near = i % 4 === 0;
        const s = m * (near ? 0.2 : 0.09 + rnd(i, 61) * 0.05);
        const at = (i * 0.382 + 0.1) % 1;
        const x = near ? (i % 8 ? w - s * 0.75 : -s * 0.2) : ((i * 0.618 + 0.2) % 1) * (w - s);
        return (
          <Animated.View key={`c${i}`} style={{ position: 'absolute', left: x, top: -s, opacity: near ? 0.95 : 0.85, transform: [{ translateY: run(v, at, [[0, 0], [1, h + s * 2]], near ? 2 : 1) }, { translateX: run(v, at, wave(m * 0.045)) }] }}>
            <Loop3D asset={SNOW[i % 2]} size={s} phase={rnd(i, 63)} min={20} />
          </Animated.View>
        );
      })}
    </>
  );
}

const BUTTERFLIES = [[0.11, 0.16, 0.25, -18], [0.88, 0.2, 0.2, 14], [0.93, 0.58, 0.13, -14], [0.07, 0.52, 0.14, 24], [0.89, 0.87, 0.28, 4], [0.12, 0.9, 0.19, -30], [0.66, 0.05, 0.1, 8]] as const;

/** 黄金の蝶: 金の羽をはばたかせて、写真のまわりをただよう */
function Butterflies({ w, h, layer }: Props) {
  const v = useCycle(9, useLive3D());
  if (layer === 'back') return null;
  const m = Math.min(w, h);
  return BUTTERFLIES.map(([x, y, k, r], i) => {
    const s = m * k;
    return (
      <Animated.View key={i} style={{ position: 'absolute', left: x * w - s / 2, top: y * h - s / 2, transform: [{ translateX: run(v, i * 0.31, wave(m * 0.02)) }, { translateY: run(v, i * 0.47, wave(m * 0.026)) }, { rotate: turn(v, i * 0.23, swing(r - 5, r + 5)) }] }}>
        <SoftGlow color="#FFD97A" style={{ left: -s * 0.4, top: -s * 0.4, width: s * 1.8, height: s * 1.8, opacity: 0.5 }} />
        <Loop3D asset={BUTTERFLY} size={s} phase={(i * 0.29) % 1} min={24} />
      </Animated.View>
    );
  });
}

/** 光の流れ3本 [半径, 傾き, つぶし, 回る向き]（scripts/item3d/effects.py の swirl と同じ形） */
const RINGS = [[0.86, 14, 0.3, 1], [0.8, -11, 0.24, -1], [0.92, 3, 0.2, 1]] as const;

/** 星くずのリング: 写真の後ろと手前を通って回る */
function Swirl({ w, h, layer, focus }: Props) {
  const v = useCycle(16, useLive3D());
  const s = Math.min(Math.min(w, h) * 1.12, h * 1.5);
  const box = { position: 'absolute', left: w / 2 - s / 2, top: h * focus - s / 2, width: s, height: s } as const;
  const stars = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const [R, deg, sq, dir] = RINGS[i % 3];
        const a = (deg * Math.PI) / 180;
        const pt = (u: number) => {
          const q = u * Math.PI * 2 * dir;
          const x = Math.cos(q) * R;
          const y = -Math.sin(q) * R * sq;
          return { x: ((x * Math.cos(a) - y * Math.sin(a)) * s) / 2, y: (-(x * Math.sin(a) + y * Math.cos(a)) * s) / 2, front: Math.sin(q) > 0 };
        };
        const us = Array.from({ length: 25 }, (_, k) => k / 24);
        const half = dir > 0 ? 0 : 0.5;
        const show = (front: boolean): Keys => {
          const on = front === (half === 0) ? 1 : 0;
          return [[0, on], [0.499, on], [0.501, 1 - on], [1, 1 - on]];
        };
        return { i, at: (i * 0.29) % 1, x: us.map((u) => [u, pt(u).x]) as Keys, y: us.map((u) => [u, pt(u).y]) as Keys, z: us.map((u) => [u, 1 + 0.35 * Math.sin(u * Math.PI * 2 * dir)]) as Keys, show, size: s * (0.035 + (i % 4) * 0.012) };
      }),
    [s],
  );
  const half = (front: boolean) => (
    <>
      <Animated.View key={front ? 'f' : 'b'} pointerEvents="none" style={box}>
        <FadeLoop images={front ? SWIRL.front : SWIRL.back} secs={2.8} />
      </Animated.View>
      {stars.map((o) => (
        <Animated.View
          key={`${front}${o.i}`}
          style={{
            position: 'absolute',
            left: w / 2 - o.size / 2,
            top: h * focus - o.size / 2,
            opacity: run(v, o.at, o.show(front)),
            transform: [{ translateX: run(v, o.at, o.x) }, { translateY: run(v, o.at, o.y) }, { scale: run(v, o.at, o.z) }],
          }}>
          <Loop3D asset={STARDUST} size={o.size} phase={(o.i * 0.21) % 1} min={10} />
        </Animated.View>
      ))}
    </>
  );
  return (
    <>
      {layer !== 'front' ? half(false) : null}
      {layer !== 'back' ? half(true) : null}
    </>
  );
}

const ORBS = [[0.12, 0.62, 0.17], [0.86, 0.5, 0.12], [0.2, 0.1, 0.1], [0.78, 0.9, 0.2], [0.94, 0.12, 0.15], [0.06, 0.92, 0.09]] as const;

/** フィルムの光: ふちから差す光がゆっくり動き、レンズの玉がただよう */
function Leak({ w, h, layer }: Props) {
  const v = useCycle(12, useLive3D());
  if (layer === 'back') return null;
  const m = Math.min(w, h);
  return (
    <>
      <FadeLoop images={LEAK} secs={9} />
      {ORBS.map(([x, y, k], i) => {
        const s = m * k;
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: x * w - s / 2, top: y * h - s / 2, opacity: run(v, i * 0.37, swing(0.75, 0.35)), transform: [{ translateX: run(v, i * 0.31, wave(m * 0.03)) }, { translateY: run(v, i * 0.47, wave(m * 0.04)) }] }}>
            <Loop3D asset={LEAK_ORB} size={s} phase={(i * 0.27) % 1} min={24} />
          </Animated.View>
        );
      })}
    </>
  );
}

/** ライブの光: 首を振る灯りと光の筋、客席でゆれるペンライト。色は推し色 */
function LiveLights({ w, h, colors, layer }: Props) {
  const v = useCycle(8, useLive3D());
  const c = gradientColors(colors?.length ? colors : ['#FF7FB0']);
  const m = Math.min(w, h);
  const tints = [lighten(c[0], 0.35), '#FFFFFF', lighten(c[c.length - 1], 0.5)];
  const lamp = m * 0.17;
  const bl = h * 1.02;
  const bw = m * 0.36;
  // 客席は下に小さくのぞかせる
  const ch = Math.min(w * 0.35, h * 0.42);
  const row = (r: number) => {
    const k = LIVE.crowd[r];
    const box = { position: 'absolute', left: -w * 0.06, width: w * 1.12, height: ch * 1.12 } as const;
    return (
      <Animated.View key={r} style={{ position: 'absolute', left: 0, right: 0, top: h - ch * (r ? 0.74 : 0.92), height: ch, transform: [{ translateX: run(v, r * 0.5, wave(w * 0.018), 2) }, { rotate: turn(v, r * 0.5 + 0.12, wave(1.1), 2) }] }}>
        <Image source={k.body} contentFit="fill" style={box} />
        <Animated.View style={[fill, { opacity: run(v, r * 0.3, swing(1, 0.72), 4) }]}>
          <Image source={k.glow} contentFit="fill" tintColor={r ? c[0] : c[c.length - 1]} style={box} />
        </Animated.View>
        <Image source={k.core} contentFit="fill" tintColor={lighten(r ? c[0] : c[c.length - 1], 0.78)} style={box} />
      </Animated.View>
    );
  };
  return (
    <>
      {layer !== 'front' ? (
        <>
          <LinearGradient colors={['#05030F99', '#05030F22', '#05030FAA'] as G} style={fill} />
          {[0.08, 0.36, 0.64, 0.92].flatMap((x, i) =>
            [0, 1].map((j) => (
              <Animated.View
                key={`${i}${j}`}
                style={{
                  position: 'absolute',
                  left: x * w - bw / 2,
                  top: lamp * 0.5,
                  width: bw,
                  height: bl,
                  opacity: j ? 0.5 : 0.8,
                  transformOrigin: 'top center',
                  transform: [{ rotate: turn(v, i * 0.27 + j * 0.4, swing((x - 0.5) * 62 - 13, (x - 0.5) * 62 + 13)) }],
                }}>
                <Image source={LIVE.beam} contentFit="fill" tintColor={tints[(i + j) % 3]} style={fill} />
              </Animated.View>
            )),
          )}
          {[0.08, 0.36, 0.64, 0.92].map((x, i) => (
            <Animated.View key={`l${i}`} style={{ position: 'absolute', left: x * w - lamp / 2, top: -lamp * 0.24 }}>
              <SoftGlow color={tints[i % 3]} style={{ left: -lamp * 0.5, top: -lamp * 0.1, width: lamp * 2, height: lamp * 2, opacity: 0.9 }} />
              <Loop3D asset={LIVE.light} size={lamp} phase={i * 0.27} min={24} />
            </Animated.View>
          ))}
        </>
      ) : null}
      {layer !== 'back' ? (
        <>
          <SoftGlow color={c[0]} style={{ left: -w * 0.2, width: w * 1.4, top: h - ch * 1.1, height: ch * 1.2, opacity: 0.5 }} />
          {row(0)}
          {row(1)}
        </>
      ) : null}
    </>
  );
}
