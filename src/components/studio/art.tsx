// 画像づくりコレクションの背景とエフェクト。絵は assets/studio（scripts/gen-studio-art.py で作った自作の画像）。
// 推し色で染まるもの（tint）は、白と黒の半透明だけの絵を推し色の上に重ねる。
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { View, type ImageStyle } from 'react-native';

import { SoftGlow, SoftRays } from '@/components/gacha/card-frame';
import { gradientColors, lighten } from '@/lib/colors';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const BG = {
  'bg-gingham': { src: require('../../../assets/studio/bg-gingham.webp'), tint: true },
  'bg-note': { src: require('../../../assets/studio/bg-note.webp') },
  'bg-marble': { src: require('../../../assets/studio/bg-marble.webp') },
  'bg-lace': { src: require('../../../assets/studio/bg-lace.webp'), tint: true },
  'bg-sunset': { src: require('../../../assets/studio/bg-sunset.webp') },
  'bg-city': { src: require('../../../assets/studio/bg-city.webp') },
  'bg-satin': { src: require('../../../assets/studio/bg-satin.webp'), tint: true },
  'bg-glitter': { src: require('../../../assets/studio/bg-glitter.webp'), tint: true },
  'bg-aurora': { src: require('../../../assets/studio/bg-aurora.webp') },
  'bg-stained': { src: require('../../../assets/studio/bg-stained.webp') },
} as const satisfies Record<string, { src: number; tint?: true }>;

const FX = {
  bubble: require('../../../assets/studio/fx-bubble.webp'),
  petal: require('../../../assets/studio/fx-petal.webp'),
  komorebi: require('../../../assets/studio/fx-komorebi.webp'),
  bokeh: require('../../../assets/studio/fx-bokeh.webp'),
  prism: require('../../../assets/studio/fx-prism.webp'),
  feather: require('../../../assets/studio/fx-feather.webp'),
  leak: require('../../../assets/studio/fx-leak.webp'),
  butterfly: require('../../../assets/studio/fx-butterfly.webp'),
  swirlBack: require('../../../assets/studio/fx-swirl-back.webp'),
  swirlFront: require('../../../assets/studio/fx-swirl-front.webp'),
  crowd: require('../../../assets/studio/fx-live-crowd.webp'),
  lightGlow: require('../../../assets/studio/fx-live-glow.webp'),
  lightCore: require('../../../assets/studio/fx-live-core.webp'),
} as const;

export const STUDIO_BACKGROUNDS = Object.keys(BG);
export const STUDIO_EFFECTS = ['fx-bubble', 'fx-petal', 'fx-komorebi', 'fx-bokeh', 'fx-prism', 'fx-feather', 'fx-leak', 'fx-butterfly', 'fx-swirl', 'fx-live'];

/** 背景の絵。colors は推し色（tint の背景だけが使う） */
export function StudioBackground({ id, colors, w, h }: { id: string; colors?: string[]; w: number; h: number }) {
  const b = BG[id as keyof typeof BG];
  if (!b) return null;
  // 横長（Xヘッダーなど）では、絵の見どころが切れない所を見せる
  const wide = w / h > 1.3;
  const top = id === 'bg-sunset' ? '66%' : id === 'bg-aurora' ? '28%' : id === 'bg-city' ? '45%' : id === 'bg-stained' ? '30%' : id === 'bg-lace' ? '0%' : id === 'bg-glitter' ? '85%' : '50%';
  return (
    <>
      {'tint' in b ? <LinearGradient colors={gradientColors(colors?.length ? colors : ['#F27BA8'])} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} /> : null}
      <Image source={b.src} contentFit="cover" contentPosition={wide ? { left: '50%', top } : 'center'} style={fill} />
    </>
  );
}

/** エフェクトの粒1つ。x・y は画面に対する割合（中心）、s は短い辺に対する割合、r は角度、f は横のつぶし（ひらひら） */
type P = [x: number, y: number, s: number, r?: number, f?: number, o?: number];

const BUBBLES: P[] = [[0.12, 0.16, 0.2], [0.9, 0.1, 0.13], [0.86, 0.3, 0.07], [0.05, 0.42, 0.09], [0.95, 0.56, 0.17], [0.13, 0.72, 0.12], [0.9, 0.86, 0.24], [0.24, 0.92, 0.15], [0.05, 0.92, 0.07], [0.7, 0.05, 0.06], [0.3, 0.06, 0.07], [0.68, 0.95, 0.08]];
const PETALS: P[] = [[0.06, 0.07, 0.1, 40], [0.22, 0.03, 0.07, 120, 0.7], [0.42, 0.06, 0.05, 200, 0.5], [0.63, 0.04, 0.08, -30, 0.8], [0.86, 0.06, 0.11, 75], [0.95, 0.2, 0.07, 160, 0.6], [0.04, 0.27, 0.07, -60, 0.55], [0.11, 0.42, 0.05, 20, 0.7], [0.93, 0.38, 0.09, 215, 0.8], [0.97, 0.55, 0.06, 95, 0.5], [0.04, 0.58, 0.09, 140, 0.9], [0.1, 0.76, 0.12, -20], [0.27, 0.9, 0.08, 60, 0.6], [0.46, 0.96, 0.06, 170, 0.8], [0.66, 0.92, 0.09, -75, 0.7], [0.88, 0.76, 0.08, 30, 0.5], [0.94, 0.92, 0.14, 110], [0.06, 0.95, 0.07, 230, 0.8], [0.79, 0.16, 0.045, 15, 0.6], [0.2, 0.18, 0.045, 260, 0.7]];
const BOKEH: P[] = [[0.05, 0.1, 0.34, 0, 1, 0.5], [0.2, 0.03, 0.18, 0, 1, 0.65], [0.92, 0.06, 0.28, 0, 1, 0.55], [0.75, 0.02, 0.12, 0, 1, 0.8], [0.98, 0.28, 0.17, 0, 1, 0.6], [0.02, 0.36, 0.14, 0, 1, 0.75], [0.1, 0.55, 0.08, 0, 1, 0.8], [0.96, 0.5, 0.1, 0, 1, 0.85], [0.03, 0.8, 0.26, 0, 1, 0.55], [0.18, 0.95, 0.32, 0, 1, 0.45], [0.42, 0.99, 0.15, 0, 1, 0.65], [0.65, 0.97, 0.22, 0, 1, 0.5], [0.93, 0.88, 0.36, 0, 1, 0.45], [0.84, 0.72, 0.09, 0, 1, 0.85], [0.3, 0.09, 0.07, 0, 1, 0.9]];
const FEATHERS: P[] = [[0.1, 0.16, 0.34, 32], [0.9, 0.12, 0.24, -48], [0.95, 0.42, 0.18, 24], [0.05, 0.5, 0.2, -24], [0.13, 0.86, 0.3, 66], [0.88, 0.82, 0.38, -34], [0.5, 0.96, 0.17, 96], [0.55, 0.04, 0.14, 118]];
const BUTTERFLIES: P[] = [[0.13, 0.14, 0.26, -24, 0.86], [0.88, 0.22, 0.16, 28, 0.6], [0.93, 0.6, 0.1, -14, 0.8], [0.06, 0.52, 0.11, 34, 0.55], [0.85, 0.86, 0.29, 18, 0.9], [0.17, 0.9, 0.17, -38, 0.7], [0.66, 0.06, 0.09, 12, 0.8]];

function Sprites({ src, list, w, h, ratio = 1, tint, k = 1 }: { src: number; list: P[]; w: number; h: number; ratio?: number; tint?: string[]; k?: number }) {
  const m = Math.min(w, h) * k;
  return (
    <>
      {list.map(([x, y, s, r = 0, f = 1, o = 1], i) => {
        const sw = m * s;
        const sh = sw * ratio;
        const style: ImageStyle = { position: 'absolute', left: x * w - sw / 2, top: y * h - sh / 2, width: sw, height: sh, opacity: o, transform: [{ rotate: `${r}deg` }, { scaleX: f }] };
        return <Image key={i} source={src} contentFit="fill" tintColor={tint ? tint[i % tint.length] : undefined} style={style} />;
      })}
    </>
  );
}

/**
 * エフェクトの絵。layer='back' は写真の後ろ、'front' は写真の手前、なしは両方。
 * focus は写真の中心の高さ（0〜1）
 */
export function StudioEffect({ id, colors, w, h, layer, focus = 0.45 }: { id: string; colors?: string[]; w: number; h: number; layer?: 'back' | 'front'; focus?: number }) {
  const back = layer !== 'front';
  const front = layer !== 'back';
  const c = colors?.length ? colors : ['#FF7FB0'];
  const m = Math.min(w, h);
  if (id === 'fx-live') {
    // 客席は下に小さくのぞかせる。光の筋は上の両はしから
    const ch = Math.min(w * 0.433, h * 0.5);
    const top = h - ch * 0.5;
    const beams = [lighten(c[0], 0.35), '#FFFFFF', lighten(c[c.length - 1], 0.5)];
    const crowd = { position: 'absolute', left: 0, width: w, top, height: ch } as const;
    return (
      <>
        {back ? (
          <>
            <LinearGradient colors={['#05030F99', '#05030F22', '#05030FAA'] as G} style={fill} />
            <SoftRays x={w * 0.06} y={-h * 0.05} len={h * 1.05} width={m * 0.24} colors={beams} angles={[-44, -29, -15, -3]} opacity={0.62} />
            <SoftRays x={w * 0.94} y={-h * 0.05} len={h * 1.05} width={m * 0.24} colors={beams} angles={[44, 29, 15, 3]} opacity={0.62} />
            {[0.06, 0.94].map((x) => (
              <SoftGlow key={x} color="#FFFFFF" style={{ left: x * w - m * 0.16, top: -m * 0.16, width: m * 0.32, height: m * 0.32, opacity: 0.95 }} />
            ))}
          </>
        ) : null}
        {front ? (
          <>
            <SoftGlow color={c[0]} style={{ left: -w * 0.2, width: w * 1.4, top: h - ch * 0.75, height: ch * 0.9, opacity: 0.6 }} />
            <Image source={FX.lightGlow} contentFit="fill" tintColor={c[0]} style={crowd} />
            <Image source={FX.lightCore} contentFit="fill" tintColor={lighten(c[0], 0.75)} style={crowd} />
            <Image source={FX.crowd} contentFit="fill" style={crowd} />
          </>
        ) : null}
      </>
    );
  }
  if (id === 'fx-swirl') {
    const s = Math.min(m * 1.12, h * 1.5);
    const at = { position: 'absolute', left: w / 2 - s / 2, top: h * focus - s * 0.5, width: s, height: s } as const;
    return (
      <>
        {back ? <Image source={FX.swirlBack} style={at} /> : null}
        {front ? <Image source={FX.swirlFront} style={at} /> : null}
      </>
    );
  }
  if (!front) return null;
  switch (id) {
    case 'fx-bubble':
      return <Sprites src={FX.bubble} list={BUBBLES} w={w} h={h} />;
    case 'fx-petal':
      return <Sprites src={FX.petal} list={PETALS} w={w} h={h} />;
    case 'fx-bokeh':
      return <Sprites src={FX.bokeh} list={BOKEH} w={w} h={h} tint={[lighten(c[0], 0.35), '#FFFFFF', lighten(c[c.length - 1], 0.5)]} />;
    case 'fx-feather':
      return <Sprites src={FX.feather} list={FEATHERS} w={w} h={h} ratio={2.066} k={0.5} />;
    case 'fx-butterfly':
      return (
        <>
          {BUTTERFLIES.map(([x, y, s], i) => (
            <SoftGlow key={i} color="#FFE08A" style={{ left: x * w - m * s, top: y * h - m * s, width: m * s * 2, height: m * s * 2, opacity: 0.55 }} />
          ))}
          <Sprites src={FX.butterfly} list={BUTTERFLIES} w={w} h={h} />
        </>
      );
    case 'fx-komorebi':
      return <Image source={FX.komorebi} contentFit="fill" style={fill} />;
    case 'fx-prism':
      return <Image source={FX.prism} contentFit="fill" style={fill} />;
    case 'fx-leak':
      return <Image source={FX.leak} contentFit="fill" style={fill} />;
    default:
      return null;
  }
}

/** テンプレートの材料（紙・額縁・場面など） */
export const TX = {
  kraft: require('../../../assets/studio/tx-kraft.webp'),
  paper: require('../../../assets/studio/tx-paper.webp'),
  torn: require('../../../assets/studio/tx-torn.webp'),
  tape: require('../../../assets/studio/tx-tape.webp'),
  tapeMask: require('../../../assets/studio/tx-tape-mask.webp'),
  vinyl: require('../../../assets/studio/tx-vinyl.webp'),
  holo: require('../../../assets/studio/tx-holo.webp'),
  damask: require('../../../assets/studio/tx-damask.webp'),
  frame: require('../../../assets/studio/tx-frame.webp'),
  poster: require('../../../assets/studio/tx-poster.webp'),
  station: require('../../../assets/studio/sc-station.webp'),
  desk: require('../../../assets/studio/sc-desk.webp'),
} as const;

/** マスキングテープ */
export function Tape({ w, color, style }: { w: number; color: string; style?: object }) {
  const h = w * 0.262;
  return (
    <View style={[{ position: 'absolute', width: w, height: h }, style]}>
      <Image source={TX.tapeMask} contentFit="fill" tintColor={color} style={fill} />
      <Image source={TX.tape} contentFit="fill" style={fill} />
    </View>
  );
}
