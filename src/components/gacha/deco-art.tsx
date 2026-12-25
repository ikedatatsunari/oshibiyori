import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { BackgroundArt, EffectArt } from '@/components/decor-art';
import { Glint, SoftGlow, tierMetal, type Tier } from '@/components/gacha/card-frame';
import type { Item } from '@/lib/items';

import { oshiMain, tone, type GachaOshi } from './items';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
type G = [string, string, ...string[]];
const g2 = (c: string[] | undefined, fb: G): G => (c && c.length >= 2 ? (c as G) : fb);

const SAMPLE = { name: '推し', colors: ['#FFD6E8', '#E3D9FF'] };

/**
 * きせかえコレクションの景品を「使ったときの見た目」で描く（展示台の上に置く中身）。
 * フレーム=推しの写真にはめた形、背景・エフェクト=画面に敷いた形、お部屋=小さな部屋、スタンプ=型抜きシール、インテリア=床に立つ置き物。
 * w はカードの幅。動かない絵だけで描く（一覧に何十枚並んでも重くならない）
 */
export function DecoBody({ deco, oshi, w, tier }: { deco: Item; oshi?: GachaOshi; w: number; tier: Tier }) {
  if (deco.type === 'frame') return <FramedPhoto oshi={oshi ?? SAMPLE} size={w * 0.64} frameId={deco.id} />;
  if (deco.type === 'background' || deco.type === 'effect') return <Screen deco={deco} oshi={oshi} w={w} tier={tier} />;
  if (deco.type === 'room') return <RoomBox deco={deco} w={w} tier={tier} />;
  if (deco.type === 'sticker') return <DieCut name={deco.img} s={w * 0.58} />;
  return <Standing name={deco.img} s={w * 0.62} />;
}

/** 背景・エフェクト: 推しの写真を置いた小さな画面に敷く */
function Screen({ deco, oshi, w, tier }: { deco: Item; oshi?: GachaOshi; w: number; tier: Tier }) {
  const sw = w * 0.6;
  const sh = sw * 1.62;
  const r = sw * 0.14;
  const bezel = sw * 0.045;
  const c = oshiMain(oshi);
  const base: G = deco.type === 'background' ? g2(deco.colors, ['#FFE3EF', '#FFFFFF']) : effectBase(deco.id, c);
  return (
    <View style={{ width: sw, height: sh, borderRadius: r, transform: [{ rotate: '-4deg' }], shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: sw * 0.08, shadowOffset: { width: 0, height: sw * 0.05 } }}>
      {/* 本体のふち（レア度の金属） */}
      <LinearGradient colors={tierMetal(tier, c)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: r }]} />
      <View style={[fill, { margin: bezel * 0.45, borderRadius: r - bezel * 0.4, backgroundColor: '#0B0A12' }]} />
      <View style={[fill, { margin: bezel, borderRadius: r - bezel, overflow: 'hidden' }]}>
        <LinearGradient colors={base} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
        {deco.type === 'background' ? <BackgroundArt id={deco.id} /> : null}
        {/* 推しの写真（使ったときの見た目） */}
        <View style={{ position: 'absolute', top: sh * 0.24, alignSelf: 'center' }}>
          <FramedPhoto oshi={oshi ?? SAMPLE} size={sw * 0.5} frameId="frame-simple" />
        </View>
        {deco.type === 'effect' ? <EffectArt id={deco.id} animated={false} /> : null}
        {/* 上の時計の帯と、下のホームの線 */}
        <View style={{ position: 'absolute', top: sh * 0.025, alignSelf: 'center', width: sw * 0.3, height: sh * 0.03, borderRadius: sw, backgroundColor: '#0B0A12' }} />
        <View style={{ position: 'absolute', bottom: sh * 0.02, alignSelf: 'center', width: sw * 0.34, height: Math.max(1.5, sh * 0.008), borderRadius: sw, backgroundColor: '#FFFFFFB0' }} />
        {/* ガラスの映り込み */}
        <LinearGradient pointerEvents="none" colors={['#FFFFFF40', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 0.55, y: 0.45 }} style={fill} />
      </View>
    </View>
  );
}

function effectBase(id: string, c: string): G {
  if (id === 'fx-fireworks' || id === 'fx-sparkle') return ['#1E1B4B', '#3B1C7A', '#0A1633'];
  if (id === 'fx-snow') return ['#5A8FD0', '#A9CFF5', '#E4F1FF'];
  return [tone(c, 0.85), tone(c, 0.6)];
}

/** お部屋: 壁・床・窓・照明のある小さな部屋 */
function RoomBox({ deco, w, tier }: { deco: Item; w: number; tier: Tier }) {
  const bw = w * 0.74;
  const bh = bw * 0.9;
  const r = bw * 0.08;
  const [a, b] = g2(deco.colors, ['#FFE3EF', '#FFF7FB']);
  const dark = isDark(a);
  const floorTop = bh * 0.64;
  const orn = deco.orn ?? [];
  return (
    <View style={{ width: bw, height: bh, borderRadius: r, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: bw * 0.06, shadowOffset: { width: 0, height: bw * 0.04 } }}>
      <LinearGradient colors={tierMetal(tier, a)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: r }]} />
      <View style={[fill, { margin: bw * 0.025, borderRadius: r * 0.7, overflow: 'hidden' }]}>
        {/* 奥の壁 */}
        <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={fill} />
        {/* 壁の縦じま（壁紙の質感） */}
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', top: 0, height: floorTop, left: (bw * (i + 0.5)) / 7, width: 1, backgroundColor: dark ? '#FFFFFF10' : '#0000000A' }} />
        ))}
        {/* 窓と差し込む光 */}
        <View style={{ position: 'absolute', left: bw * 0.12, top: bh * 0.12, width: bw * 0.3, height: bh * 0.34, borderRadius: bw * 0.03, borderWidth: Math.max(1.5, bw * 0.018), borderColor: dark ? '#C9C3F0' : '#FFFFFF', overflow: 'hidden' }}>
          <LinearGradient colors={dark ? ['#0B1030', '#2A2E6E'] : ['#BFE6FF', '#FFFFFF']} style={fill} />
          <View style={{ position: 'absolute', left: '48%', top: 0, bottom: 0, width: Math.max(1, bw * 0.012), backgroundColor: dark ? '#C9C3F0' : '#FFFFFF' }} />
          {dark ? <ItemImg name="crescent_moon" size={bw * 0.12} style={{ position: 'absolute', right: bw * 0.02, top: bh * 0.02 }} /> : null}
        </View>
        <SoftGlow color={dark ? '#B9A8FF' : '#FFFFFF'} style={{ left: bw * 0.02, top: bh * 0.02, width: bw * 0.5, height: bh * 0.55, opacity: dark ? 0.35 : 0.6 }} />
        {/* 壁の飾り */}
        {orn[0] ? <ItemImg name={orn[0]} size={bw * 0.22} style={{ position: 'absolute', right: bw * 0.14, top: bh * 0.14 }} /> : null}
        {/* 床（手前が明るい板張り） */}
        <LinearGradient colors={[tone(a, dark ? -0.35 : -0.18), tone(b, dark ? -0.15 : -0.05)]} style={{ position: 'absolute', left: 0, right: 0, top: floorTop, bottom: 0 }} />
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: floorTop + ((bh - floorTop) * (i + 1)) / 5, height: 1, backgroundColor: '#00000014' }} />
        ))}
        <View style={{ position: 'absolute', left: 0, right: 0, top: floorTop - 2, height: 3, backgroundColor: dark ? '#FFFFFF30' : '#FFFFFFB0' }} />
        {/* 床の上の物と影 */}
        <SoftGlow color="#000000" style={{ left: bw * 0.52, top: floorTop + bh * 0.13, width: bw * 0.34, height: bh * 0.1, opacity: 0.35 }} />
        {orn[1] ?? orn[0] ? <ItemImg name={orn[1] ?? orn[0]} size={bw * 0.26} style={{ position: 'absolute', left: bw * 0.56, top: floorTop - bh * 0.06 }} /> : null}
        {/* 天井の照明のたまり */}
        <LinearGradient pointerEvents="none" colors={['#00000000', dark ? '#00000055' : '#0000001C']} locations={[0.55, 1]} style={fill} />
      </View>
      {tier >= 2 ? <Glint s={bw * 0.16} style={{ right: -bw * 0.04, top: -bw * 0.04 }} /> : null}
    </View>
  );
}

function isDark(hex: string): boolean {
  const h = hex.replace('#', '');
  const [r, gg, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return r * 0.299 + gg * 0.587 + b * 0.114 < 110;
}

const OUT = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.7, 0.7],
  [-0.7, 0.7],
  [0.7, -0.7],
  [-0.7, -0.7],
];

/** スタンプ: 白いふちで型抜きしたシール（少し傾けて、影で浮かせる） */
function DieCut({ name, s }: { name?: string; s: number }) {
  const o = Math.max(2, s * 0.045);
  return (
    <View style={{ width: s + o * 2, height: s + o * 2, transform: [{ rotate: '-7deg' }] }}>
      {/* 影（台紙から少し浮いている） */}
      <ItemImg name={name} size={s} tint="#00000055" style={{ position: 'absolute', left: o * 1.6, top: o * 2.6 }} />
      {OUT.map(([x, y], i) => (
        <ItemImg key={i} name={name} size={s} tint="#FFFFFF" style={{ position: 'absolute', left: o + x * o, top: o + y * o }} />
      ))}
      <ItemImg name={name} size={s} style={{ position: 'absolute', left: o, top: o }} />
    </View>
  );
}

/** インテリア: 床に立つ置き物（足もとに接地の影） */
function Standing({ name, s }: { name?: string; s: number }) {
  return (
    <View style={{ width: s, height: s * 1.08, alignItems: 'center' }}>
      <SoftGlow color="#000000" style={{ left: s * 0.12, width: s * 0.76, top: s * 0.86, height: s * 0.16, opacity: 0.6 }} />
      <ItemImg name={name} size={s} />
    </View>
  );
}
