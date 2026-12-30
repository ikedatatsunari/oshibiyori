import { LinearGradient } from 'expo-linear-gradient';
import { Image, View } from 'react-native';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { BackgroundArt, EffectArt, NIGHT_EFFECTS } from '@/components/decor-art';
import { AURORA, CardFrame, GLOW_IMG, Glint, ItemStage, SoftGlow, tierMetal, type Tier } from '@/components/gacha/card-frame';
import { TemplateThumb } from '@/components/templates';
import { StageArt, StageThumb } from '@/components/home-stage';
import { SAMPLE_WORDS, WidgetCard } from '@/components/widget-card';
import { CHARA } from '@/lib/chara';
import { gradientColors } from '@/lib/colors';
import { FONT_SAMPLES } from '@/lib/font-samples';
import { isSprite3D, type Sprite3DId } from '@/lib/item3d';
import type { Item } from '@/lib/items';
import { isStage } from '@/lib/stages';
import { FONTS, TEMPLATES } from '@/lib/studio';
import type { Oshi } from '@/lib/types';
import { isWidgetSkin, type WidgetSkinId } from '@/lib/widget-skin';

import { oshiMain, photoUri, tone, type GachaOshi } from './items';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
type G = [string, string, ...string[]];
const g2 = (c: string[] | undefined, fb: G): G => (c && c.length >= 2 ? (c as G) : fb);

const SAMPLE = { name: '推し', colors: ['#FFD6E8', '#E3D9FF'] };

/**
 * きせかえコレクションの景品を「使ったときの見た目」で描く（展示台の上に置く中身）。
 * フレーム=推しの写真にはめた形、背景・エフェクト=画面に敷いた形、お部屋=小さな部屋、ウィジェット=写真と文字を入れた形、スタンプ=型抜きシール、インテリア=床に立つ置き物。
 * w はカードの幅。一覧では止まった絵だけで描き、1枚を大きく見せるとき（items.tsx の GachaItemView）だけ、立体の物が動く
 */
export function DecoBody({ deco, oshi, w, tier, small }: { deco: Item; oshi?: GachaOshi; w: number; tier: Tier; small?: boolean }) {
  if (deco.type === 'frame') return <FramedPhoto oshi={oshi ?? SAMPLE} size={w * 0.64} frameId={deco.id} />;
  if (deco.type === 'background' || deco.type === 'effect') return <Screen deco={deco} oshi={oshi} w={w} tier={tier} photo={!(small && deco.type === 'background')} />;
  if (isStage(deco.id)) return small ? <StageThumb id={deco.id} w={w * 0.96} /> : <StageArt id={deco.id} w={w * 0.92} />;
  if (isSprite3D(deco.id)) return <Sprite3D id={deco.id} w={w} room={deco.type === 'room'} c={oshiMain(oshi)} />;
  if (isWidgetSkin(deco.id)) return <WidgetTile id={deco.id} oshi={oshi} w={w} tier={tier} />;
  if (deco.type === 'room') return <RoomBox deco={deco} w={w} tier={tier} />;
  if (deco.type === 'template') return <TemplateCard deco={deco} oshi={oshi} w={w} tier={tier} small={small} />;
  if (deco.type === 'font') return <FontCard deco={deco} w={w} tier={tier} oshi={oshi} />;
  if (deco.type === 'sticker') return <Sticker name={deco.img} s={w * 0.58} tier={tier} />;
  return <Standing name={deco.img} s={w * 0.62} tier={tier} c={oshiMain(oshi)} drop={small ? 0.02 : 0.12} />;
}

/** 動く3Dのスタンプ・インテリア・お部屋。後ろに推し色の光を敷き、足もとに影を落とす */
function Sprite3D({ id, w, room, c }: { id: Sprite3DId; w: number; room: boolean; c: string }) {
  const s = w * (room ? 0.98 : 0.8);
  return (
    <View style={{ width: s, height: s }}>
      <SoftGlow color={tone(c, 0.35)} style={{ left: -s * 0.12, top: -s * 0.12, width: s * 1.24, height: s * 1.24, opacity: 0.75 }} />
      {room ? null : <SoftGlow color="#000000" style={{ left: s * 0.14, top: s * 0.84, width: s * 0.72, height: s * 0.16, opacity: 0.55 }} />}
      <ItemImg name={id} size={s} />
    </View>
  );
}

/** ウィジェット: 推しの写真と「あと何日」を入れた、小さいウィジェットの形 */
function WidgetTile({ id, oshi, w, tier }: { id: WidgetSkinId; oshi?: GachaOshi; w: number; tier: Tier }) {
  const s = w * 0.74;
  return (
    <View style={{ width: s, height: s, borderRadius: s * 0.15, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: w * 0.045, shadowOffset: { width: 0, height: w * 0.03 } }}>
      <WidgetCard id={id} oshi={oshi ?? CHARA} photo={photoUri(oshi)} width={s} words={SAMPLE_WORDS} />
      {tier >= 2 ? <Glint s={w * 0.18} style={{ right: -w * 0.05, top: -w * 0.05 }} /> : null}
      {tier === 3 ? <Glint s={w * 0.11} style={{ left: -w * 0.03, bottom: w * 0.05 }} /> : null}
    </View>
  );
}

/** テンプレート: 推しの写真を入れた仕上がり（印刷した1枚に見えるよう、白いふちと影） */
function TemplateCard({ deco, oshi, w, tier, small }: { deco: Item; oshi?: GachaOshi; w: number; tier: Tier; small?: boolean }) {
  const def = TEMPLATES.find((t) => t.item === deco.id);
  if (!def) return null;
  const maxH = w * (small ? 0.8 : 0.98);
  const k = Math.min((w * 0.7) / def.size.w, maxH / def.size.h);
  const tw = def.size.w * k;
  const e = w * 0.014;
  const o: Oshi = { ...(oshi ?? CHARA), createdAt: '' };
  return (
    <View style={{ transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: w * 0.04, shadowOffset: { width: 0, height: w * 0.025 }, backgroundColor: '#FFFFFF' }}>
      <LinearGradient colors={tier >= 2 ? tierMetal(tier, oshiMain(oshi)) : ['#FFFFFF', '#F1ECF4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: e }}>
        <TemplateThumb kind={def.kind} oshi={o} w={tw} />
        <LinearGradient pointerEvents="none" colors={['#FFFFFF38', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.5 }} style={fill} />
      </LinearGradient>
      {tier >= 2 ? <Glint s={w * 0.16} style={{ right: -w * 0.05, top: -w * 0.05 }} /> : null}
    </View>
  );
}

/** フォント: 書体見本の紙。文字は絵にしてあるので、大きなフォントを読み込まない */
function FontCard({ deco, w, tier, oshi }: { deco: Item; w: number; tier: Tier; oshi?: GachaOshi }) {
  const f = FONTS.find((x) => x.item === deco.id);
  const src = f && FONT_SAMPLES[f.id];
  if (!src) return null;
  const c = oshiMain(oshi);
  const pw = w * 0.66;
  const ph = pw * 1.26;
  const dark = tier >= 2;
  return (
    <View style={{ width: pw, height: ph, transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.42, shadowRadius: w * 0.035, shadowOffset: { width: 0, height: w * 0.02 }, backgroundColor: '#FFFDF8', borderRadius: pw * 0.03 }}>
      <LinearGradient colors={dark ? ['#241A3A', '#0E0A1C'] : ['#FFFEFB', '#F6EFE6']} style={[fill, { borderRadius: pw * 0.03 }]} />
      <View style={[fill, { margin: pw * 0.035, borderRadius: pw * 0.02, borderWidth: Math.max(1, pw * 0.007), borderColor: dark ? '#F2C75C' : tone(c, 0.2) }]} />
      <Image source={src.big} resizeMode="contain" style={{ position: 'absolute', left: pw * 0.1, top: pw * 0.1, width: pw * 0.8, height: pw * 0.74, tintColor: dark ? '#FFE9A3' : '#2B2233' }} />
      <View style={{ position: 'absolute', left: pw * 0.12, right: pw * 0.12, top: pw * 0.88, height: Math.max(1, pw * 0.006), backgroundColor: dark ? '#F2C75C88' : '#2B223333' }} />
      <Image source={src.line} resizeMode="contain" style={{ position: 'absolute', left: pw * 0.1, top: pw * 0.92, width: pw * 0.8, height: pw * 0.2, tintColor: dark ? '#FFFFFF' : inkFor(c) }} />
    </View>
  );
}

/** 白い紙の上で読める推し色（明るすぎる色は濃くする） */
function inkFor(c: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 170 ? tone(c, -0.45) : c;
}

/** 背景・エフェクト: 推しの写真を置いた小さな画面に敷く */
function Screen({ deco, oshi, w, tier, photo = true }: { deco: Item; oshi?: GachaOshi; w: number; tier: Tier; photo?: boolean }) {
  const sw = w * 0.6;
  const sh = sw * 1.62;
  const r = sw * 0.14;
  const bezel = sw * 0.045;
  const c = oshiMain(oshi);
  const base: G = deco.type === 'background' ? g2(deco.tint && oshi ? gradientColors(oshi.colors) : deco.colors, ['#FFE3EF', '#FFFFFF']) : effectBase(deco.id, c);
  return (
    <View style={{ width: sw, height: sh, borderRadius: r, backgroundColor: '#0B0A12', transform: [{ rotate: '-4deg' }], shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: sw * 0.08, shadowOffset: { width: 0, height: sw * 0.05 } }}>
      {/* 本体のふち（レア度の金属） */}
      <LinearGradient colors={tierMetal(tier, c)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: r }]} />
      <View style={[fill, { margin: bezel * 0.45, borderRadius: r - bezel * 0.4, backgroundColor: '#0B0A12' }]} />
      <View style={[fill, { margin: bezel, borderRadius: r - bezel, overflow: 'hidden' }]}>
        <LinearGradient colors={base} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
        {deco.type === 'background' ? <BackgroundArt id={deco.id} colors={deco.tint ? (oshi?.colors ?? deco.colors) : undefined} /> : null}
        {deco.type === 'effect' && deco.series ? <EffectArt id={deco.id} layer="back" focus={0.4} colors={oshi?.colors} /> : null}
        {/* 推しの写真（使ったときの見た目） */}
        {photo ? (
          <View style={{ position: 'absolute', top: sh * 0.24, alignSelf: 'center' }}>
            <FramedPhoto oshi={oshi ?? SAMPLE} size={sw * 0.5} frameId="frame-simple" />
          </View>
        ) : null}
        {deco.type === 'effect' ? <EffectArt id={deco.id} animated={false} layer={deco.series && 'front'} focus={0.4} colors={oshi?.colors} /> : null}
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
  if (NIGHT_EFFECTS.includes(id)) return ['#1E1B4B', '#3B1C7A', '#0A1633'];
  if (id === 'fx-snow') return ['#5A8FD0', '#A9CFF5', '#E4F1FF'];
  if (['fx-bubble', 'fx-petal', 'fx-feather', 'fx-prism'].includes(id)) return [tone(c, 0.3), tone(c, -0.35)];
  return [tone(c, 0.85), tone(c, 0.6)];
}

function isDark(hex: string): boolean {
  const h = hex.replace('#', '');
  const [r, gg, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return r * 0.299 + gg * 0.587 + b * 0.114 < 110;
}


/* ───────── お部屋 ───────── */

/** お部屋: 壁紙・腰板・カーテンの窓・電球の飾り・ラグ・家具のある小さな部屋 */
function RoomBox({ deco, w, tier }: { deco: Item; w: number; tier: Tier }) {
  const bw = w * 0.76;
  const bh = bw * 0.92;
  const r = bw * 0.08;
  const [a, b] = g2(deco.colors, ['#FFE3EF', '#FFF7FB']);
  const dark = isDark(a);
  const floorTop = bh * 0.62;
  const orn = deco.orn ?? [];
  const curtain = dark ? ['#5B4FA8', '#2E2766', '#463C8C'] : [tone(a, -0.12), tone(a, -0.35), tone(a, -0.2)];
  const win = { x: bw * 0.1, y: bh * 0.14, w: bw * 0.34, h: bh * 0.34 };
  return (
    <View style={{ width: bw, height: bh, borderRadius: r, backgroundColor: '#0B0A12', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: bw * 0.06, shadowOffset: { width: 0, height: bw * 0.04 } }}>
      <LinearGradient colors={tierMetal(tier, a)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: r }]} />
      <View style={[fill, { margin: bw * 0.025, borderRadius: r * 0.7, overflow: 'hidden' }]}>
        {/* 奥の壁と、壁紙の縦じま */}
        <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={fill} />
        {Array.from({ length: 9 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', top: 0, height: floorTop, left: (bw * (i + 0.5)) / 9, width: 1, backgroundColor: dark ? '#FFFFFF12' : '#0000000C' }} />
        ))}
        {/* 腰板 */}
        <LinearGradient colors={[tone(a, dark ? 0.08 : -0.06), tone(a, dark ? -0.1 : -0.14)]} style={{ position: 'absolute', left: 0, right: 0, top: floorTop - bh * 0.12, height: bh * 0.12 }} />
        <View style={{ position: 'absolute', left: 0, right: 0, top: floorTop - bh * 0.12, height: 1.5, backgroundColor: dark ? '#FFFFFF33' : '#FFFFFFAA' }} />
        {/* 窓（夜は星と月、昼は空）とカーテン */}
        <View style={{ position: 'absolute', left: win.x, top: win.y, width: win.w, height: win.h, borderRadius: bw * 0.02, borderWidth: Math.max(1.5, bw * 0.016), borderColor: dark ? '#C9C3F0' : '#FFFFFF', overflow: 'hidden' }}>
          <LinearGradient colors={dark ? ['#070A22', '#1E2366'] : ['#9FD6FF', '#E9F6FF']} style={fill} />
          {dark ? (
            <>
              {[0.2, 0.55, 0.8, 0.35].map((x, i) => (
                <View key={i} style={{ position: 'absolute', left: x * win.w, top: ((i * 0.23) % 0.6) * win.h + win.h * 0.1, width: 2, height: 2, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
              ))}
              <ItemImg name="crescent_moon" size={win.w * 0.42} style={{ position: 'absolute', right: win.w * 0.04, top: win.h * 0.06 }} />
            </>
          ) : (
            <ItemImg name={orn[0] ?? 'cloud'} size={win.w * 0.5} style={{ position: 'absolute', right: -win.w * 0.04, top: win.h * 0.1 }} />
          )}
          <View style={{ position: 'absolute', left: '48%', top: 0, bottom: 0, width: Math.max(1, bw * 0.012), backgroundColor: dark ? '#C9C3F0' : '#FFFFFF' }} />
        </View>
        {[0, 1].map((side) => (
          <LinearGradient
            key={side}
            colors={curtain as G}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ position: 'absolute', top: win.y - bh * 0.04, height: win.h + bh * 0.1, width: win.w * 0.26, left: side ? win.x + win.w - win.w * 0.1 : win.x - win.w * 0.16, borderBottomLeftRadius: side ? win.w * 0.2 : 2, borderBottomRightRadius: side ? 2 : win.w * 0.2 }}
          />
        ))}
        <View style={{ position: 'absolute', left: win.x - win.w * 0.2, width: win.w * 1.4, top: win.y - bh * 0.05, height: Math.max(2, bh * 0.018), borderRadius: 2, backgroundColor: dark ? '#E2B65C' : '#FFFFFF' }} />
        {/* 窓から差す光 */}
        <SoftGlow color={dark ? '#B9A8FF' : '#FFFFFF'} style={{ left: 0, top: bh * 0.05, width: bw * 0.6, height: bh * 0.62, opacity: dark ? 0.35 : 0.55 }} />
        {/* 電球の飾り（たるんだ線に小さな光） */}
        {tier >= 1
          ? Array.from({ length: 7 }, (_, i) => {
              const x = bw * (0.5 + i * 0.075);
              const y = bh * (0.06 + Math.sin((i / 6) * Math.PI) * 0.06);
              return <Image key={i} source={GLOW_IMG} resizeMode="stretch" style={{ position: 'absolute', left: x - bw * 0.03, top: y - bw * 0.03, width: bw * 0.06, height: bw * 0.06, tintColor: ['#FFE27A', '#FF9CC2', '#8EF0C4', '#7FB8FF'][i % 4] }} />;
            })
          : null}
        {/* 壁の飾り */}
        {orn[0] ? <ItemImg name={orn[0]} size={bw * 0.2} style={{ position: 'absolute', right: bw * 0.12, top: bh * 0.2 }} /> : null}
        {/* 床（板張り）とラグ */}
        <LinearGradient colors={[tone(a, dark ? -0.4 : -0.22), tone(b, dark ? -0.2 : -0.08)]} style={{ position: 'absolute', left: 0, right: 0, top: floorTop, bottom: 0 }} />
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: 0, right: 0, top: floorTop + ((bh - floorTop) * (i + 1)) / 5, height: 1, backgroundColor: '#00000014' }} />
        ))}
        <View style={{ position: 'absolute', left: bw * 0.18, width: bw * 0.64, top: floorTop + (bh - floorTop) * 0.3, height: (bh - floorTop) * 0.55, borderRadius: bw, backgroundColor: dark ? '#7A6FD0AA' : `${tone(a, -0.25)}AA`, borderWidth: 1.5, borderColor: '#FFFFFF66' }} />
        {/* 家具と、床に落ちる影 */}
        <SoftGlow color="#000000" style={{ left: bw * 0.5, top: floorTop + bh * 0.04, width: bw * 0.44, height: bh * 0.12, opacity: 0.4 }} />
        <ItemImg name={dark ? 'bed' : 'couch_and_lamp'} size={bw * 0.4} style={{ position: 'absolute', left: bw * 0.52, top: floorTop - bh * 0.2 }} />
        {orn[1] ?? orn[0] ? <ItemImg name={orn[1] ?? orn[0]} size={bw * 0.16} style={{ position: 'absolute', left: bw * 0.16, top: floorTop + bh * 0.02 }} /> : null}
        {/* 部屋のすみの暗がり（奥行き） */}
        <LinearGradient pointerEvents="none" colors={['#00000000', dark ? '#00000055' : '#0000001C']} locations={[0.55, 1]} style={fill} />
        <LinearGradient pointerEvents="none" colors={['#00000030', '#00000000', '#00000000', '#00000030']} locations={[0, 0.12, 0.88, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={fill} />
      </View>
      {tier >= 2 ? <Glint s={bw * 0.16} style={{ right: -bw * 0.04, top: -bw * 0.04 }} /> : null}
    </View>
  );
}

/* ───────── スタンプ ───────── */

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

/** ふちの色（8方向）。R=白、SR=銀、SSR=金、UR=虹 */
const RING: string[][] = [['#FFFFFF'], ['#F4F7FB', '#C9D2E0', '#FFFFFF', '#AEB8C8'], ['#FFF6C9', '#F2C75C', '#FFE9A3', '#D9A23A'], ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF', '#FFB0E0', '#B0F0FF', '#FFF0A0']];
const EDGE = ['#00000055', '#5E6A8499', '#7A5410AA', '#6A3FC0AA'];

/** ラメ（金・虹のスタンプの上の小さな光の点）。並びは決まった形（毎回同じ絵になる） */
const LAME = [
  [0.32, 0.3, 1.2],
  [0.62, 0.26, 0.8],
  [0.48, 0.5, 1],
  [0.7, 0.6, 1.3],
  [0.36, 0.66, 0.9],
  [0.56, 0.74, 0.8],
  [0.26, 0.48, 0.7],
  [0.74, 0.42, 0.7],
];

/**
 * スタンプ: レア度で材質が変わる。R=白ふちの型抜きシール、SR=銀の箔、SSR=金の箔とラメ、UR=虹のふちの厚いアクリル板。
 * ふちは同じ画像を色で塗ってずらして重ねる（動かない絵なので軽い）
 */
function Sticker({ name, s, tier }: { name?: string; s: number; tier: Tier }) {
  const o = Math.max(2, s * (tier === 0 ? 0.045 : 0.055));
  const ring = RING[tier];
  const box = s + o * 2;
  const art = (
    <View style={{ width: box, height: box }}>
      {/* 箔の厚み（右下に濃い色を1枚） */}
      {tier >= 1 ? <ItemImg name={name} size={s} tint={EDGE[tier]} style={{ position: 'absolute', left: o * 1.9, top: o * 1.9 }} /> : null}
      {OUT.map(([x, y], i) => (
        <ItemImg key={i} name={name} size={s} tint={ring[i % ring.length]} style={{ position: 'absolute', left: o + x * o, top: o + y * o }} />
      ))}
      <ItemImg name={name} size={s} style={{ position: 'absolute', left: o, top: o }} />
      {/* ラメ */}
      {tier >= 2 ? LAME.map(([x, y, k], i) => <View key={i} style={{ position: 'absolute', left: x * box, top: y * box, width: s * 0.022 * k, height: s * 0.022 * k, borderRadius: s, backgroundColor: i % 3 ? '#FFFFFF' : tier === 3 ? '#C49CFF' : '#FFE27A', opacity: 0.9 }} />) : null}
    </View>
  );
  if (tier < 3) {
    return (
      <View style={{ transform: [{ rotate: '-7deg' }] }}>
        {/* 台紙から浮いた影 */}
        <ItemImg name={name} size={s} tint="#00000055" style={{ position: 'absolute', left: o * 1.6, top: o * 2.8 }} />
        {art}
        {tier >= 1 ? <Glint s={s * 0.34} style={{ right: -s * 0.04, top: -s * 0.02 }} /> : null}
        {tier >= 2 ? <Glint s={s * 0.2} style={{ left: -s * 0.02, bottom: s * 0.1 }} /> : null}
      </View>
    );
  }
  // UR: 厚みのある透明なアクリル板にのせる
  const pw = box * 1.12;
  const pr = pw * 0.18;
  const depth = pw * 0.07;
  return (
    <View style={{ width: pw, height: pw + depth, transform: [{ rotate: '-6deg' }] }}>
      <SoftGlow color="#000000" style={{ left: pw * 0.06, width: pw * 0.88, top: pw * 0.9, height: pw * 0.22, opacity: 0.55 }} />
      {/* 板の厚み（断面は虹色に光る） */}
      <LinearGradient colors={AURORA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: depth, width: pw, height: pw, borderRadius: pr, opacity: 0.75 }} />
      {/* 板の表（透明でうっすら白い） */}
      <LinearGradient colors={['#FFFFFF66', '#E9D8FF33', '#FFFFFF22', '#B0F0FF44']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, width: pw, height: pw, borderRadius: pr, borderWidth: 1.5, borderColor: '#FFFFFFDD' }} />
      <View style={{ position: 'absolute', left: (pw - box) / 2, top: (pw - box) / 2 }}>{art}</View>
      {/* 板の表のつや（斜めの光の帯） */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: pw, height: pw, borderRadius: pr, overflow: 'hidden' }}>
        <LinearGradient colors={['#FFFFFF00', '#FFFFFF55', '#FFFFFF00']} locations={[0.3, 0.42, 0.54]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      </View>
      <Glint s={pw * 0.34} style={{ right: -pw * 0.08, top: -pw * 0.08 }} />
      <Glint s={pw * 0.18} style={{ left: pw * 0.02, bottom: depth + pw * 0.08 }} />
    </View>
  );
}

/* ───────── インテリア ───────── */

/**
 * インテリア: レア度の金属の丸い台座に立つ置き物。上からの光、台座への映り込み、床に1つだけ落ちる影。
 * 台座のだ円は丸を縦につぶして描く
 */
function Standing({ name, s, tier, c, drop }: { name?: string; s: number; tier: Tier; c: string; drop: number }) {
  const metal = PEDESTAL[tier] ?? tierMetal(tier, c);
  const pw = s * 0.96;
  const topH = pw * 0.28;
  const side = s * 0.16;
  const cx = s * 0.6;
  const topY = s * 0.86; // 台座の上の面の中心
  const box = s * 1.2;
  const wall: G = [tone(metal[2], -0.25), metal[1], metal[0], metal[1], tone(metal[2], -0.35)];
  const ellipse = (y: number, colors: G, k: number, extra?: object, across?: boolean) => (
    <View style={{ position: 'absolute', left: cx - pw / 2, top: y - pw / 2, width: pw, height: pw, transform: [{ scaleY: k }], ...extra }}>
      <LinearGradient colors={colors} locations={across ? WALL_AT : undefined} start={{ x: 0, y: 0 }} end={across ? { x: 1, y: 0 } : { x: 1, y: 1 }} style={{ flex: 1, borderRadius: pw }} />
    </View>
  );
  return (
    // 台座の底を展示台の床の影に重ねる（床の影は展示台の1つだけにする）
    <View style={{ width: box, height: topY + side + topH, transform: [{ translateY: s * drop }] }}>
      {/* 上からの光（置き物の後ろ） */}
      <SoftGlow color={tier >= 2 ? (tier === 3 ? '#E9D8FF' : '#FFE9A3') : '#FFFFFF'} style={{ left: cx - s * 0.55, width: s * 1.1, top: -s * 0.05, height: s * 1.05, opacity: 0.7 }} />
      {/* 台座: 底のだ円・側面・上の面 */}
      {/* 底のだ円と側面は同じ横向きの色の流れにして、1つの円柱に見せる */}
      {ellipse(topY + side, wall, topH / pw, undefined, true)}
      <LinearGradient colors={wall} locations={WALL_AT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: cx - pw / 2, top: topY, width: pw, height: side }} />
      {ellipse(topY, [metal[0], metal[1], metal[2]], topH / pw)}
      {/* 上の面の溝（ふちの段） */}
      <View style={{ position: 'absolute', left: cx - pw * 0.42, top: topY - pw * 0.42, width: pw * 0.84, height: pw * 0.84, borderRadius: pw, borderWidth: Math.max(1, pw * 0.02), borderColor: '#FFFFFFAA', transform: [{ scaleY: topH / pw }] }} />
      {/* 台座に映る置き物（上下を返して薄く） */}
      <View style={{ position: 'absolute', left: cx - pw / 2, top: topY - pw / 2, width: pw, height: pw, borderRadius: pw, overflow: 'hidden', transform: [{ scaleY: topH / pw }] }}>
        <View style={{ position: 'absolute', left: (pw - s) / 2, top: pw / 2, opacity: 0.3, transform: [{ scaleY: -1 }] }}>
          <ItemImg name={name} size={s} />
        </View>
      </View>
      {/* 置き物（足もとを台座の面に置く） */}
      <ItemImg name={name} size={s} style={{ position: 'absolute', left: cx - s / 2, top: topY - s * 0.86 }} />
      {/* 台座の上の光のたまり */}
      <Image source={GLOW_IMG} resizeMode="stretch" style={{ position: 'absolute', left: cx - pw * 0.35, top: topY - topH * 0.3, width: pw * 0.7, height: topH * 0.6, opacity: 0.5 }} />
      {tier >= 2 ? <Glint s={s * 0.3} style={{ left: cx + s * 0.22, top: s * 0.02 }} /> : null}
      {tier === 3 ? <Glint s={s * 0.18} style={{ left: cx - s * 0.5, top: s * 0.4 }} /> : null}
    </View>
  );
}

/* ───────── 小さなタイル（着せ替え・部屋の編集の一覧） ───────── */

const TIER_OF: Record<Item['rarity'], Tier> = { R: 0, SR: 1, SSR: 2, UR: 3 };
/** 四角に収める大きさ（中身は縦長のカード用の大きさなので、種類ごとに縮める） */
const TILE_SCALE: Record<Item['type'], number> = { frame: 1.3, background: 0.96, effect: 0.96, room: 1.28, sticker: 1.2, prop: 1.05, template: 1.06, font: 1.2, stage: 0.98, widget: 1.1 };

/** 一覧の小さな四角。ガチャ景品と同じ額縁・展示台・中身を、四角に縮めて描く */
export function DecoTile({ item, size, oshi }: { item: Item; size: number; oshi?: GachaOshi }) {
  const tier = TIER_OF[item.rarity] ?? 0;
  const c = oshiMain(oshi);
  return (
    <CardFrame w={size} h={size} tier={tier} gem={c}>
      <ItemStage w={size} h={size} tier={tier} oshiColor={c}>
        <DecoBody deco={item} oshi={oshi} w={size * TILE_SCALE[item.type]} tier={tier} small />
      </ItemStage>
    </CardFrame>
  );
}

/** 台座の金属。URは虹の真珠（緑が強く出ないよう、白からうすい紫と水色へ） */
const PEDESTAL: Partial<Record<Tier, G>> = { 3: ['#FFFFFF', '#E9DAFF', '#A99CF0', '#BFE4FF', '#F3E8FF'] };
const WALL_AT: [number, number, ...number[]] = [0, 0.22, 0.42, 0.7, 1];
