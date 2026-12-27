// 推しカードガチャのアイテム描画。画像ファイルを増やさず、推しの写真と推し色から作る
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Text, View, type TextStyle } from 'react-native';

import { ItemImg } from '@/components/decor';
import { DecoBody } from '@/components/gacha/deco-art';
import { Live3D } from '@/components/item3d';
import { AnniversaryCard, BirthdayCard } from '@/components/gacha/bday-art';
import { AURORA, CardFrame, GOLD, ItemStage, NamePlate, RarityCrest, SILVER, SoftGlow, SoftRays, oshiMetal as metalOf, type Tier } from '@/components/gacha/card-frame';
import { lighten } from '@/lib/colors';
import { CHARA_IMAGES } from '@/lib/chara';
import { nameInitial } from '@/lib/oshi-photo';
import { GACHA_RARITIES, type GachaItem, type GachaRarity } from '@/lib/gacha/catalog';
import { itemById } from '@/lib/items';
import type { Oshi } from '@/lib/types';

type G = [string, string, ...string[]];

export const GACHA_IMAGES = {
  bg: require('../../../assets/gacha/bg.jpg'),
  cardbg: require('../../../assets/gacha/cardbg.jpg'),
  fabric: require('../../../assets/gacha/fabric.png'),
};

export type GachaOshi = Pick<Oshi, 'id' | 'name' | 'colors' | 'photoUri' | 'cutoutUri'>;

export const CARD_RATIO = 1.4;

/** 明るく（+）・暗く（−）した色 */
export function tone(hex: string, amount: number): string {
  if (amount >= 0) return lighten(hex, amount);
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return '#' + ch.map((c) => Math.round(c * (1 + amount)).toString(16).padStart(2, '0')).join('');
}

export function oshiMain(oshi?: GachaOshi): string {
  return oshi?.colors[0] ?? '#1E9BFF';
}

function oshiMetal(oshi?: GachaOshi): G {
  return metalOf(oshiMain(oshi));
}

/** 推しの写真。写真のない推し（龍青以外）は undefined（ほかの人の写真は出さない。OshiPhoto が色と頭文字のカードにする） */
export function photoSource(oshi?: GachaOshi): ImageSource | number | undefined {
  if (oshi?.photoUri) return { uri: oshi.photoUri };
  if (!oshi || oshi.id === 'ryusei') return CHARA_IMAGES.ryusei_upper;
  return undefined;
}

/** 推しの写真を枠いっぱいに。写真のない推しは、推しの色と名前の頭文字のカード */
export function OshiPhoto({ oshi }: { oshi?: GachaOshi }) {
  const src = photoSource(oshi);
  if (src || !oshi) return <Image source={src ?? CHARA_IMAGES.ryusei_upper} style={fill} contentFit="cover" />;
  return <NoPhotoCard oshi={oshi} />;
}

/** size: 大きさが決まっているとき（画像に写すとき）。なければ枠の幅に合わせる */
export function NoPhotoCard({ oshi, size }: { oshi: GachaOshi; size?: number }) {
  const [measured, setW] = useState(0);
  const w = size ?? measured;
  const c = oshiMain(oshi);
  return (
    <LinearGradient
      colors={[tone(c, 0.45), c, tone(c, -0.3)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[fill, { alignItems: 'center', justifyContent: 'center' }]}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <Text style={{ color: '#FFFFFF', fontSize: w * 0.5, fontWeight: '900', textShadowColor: '#0006', textShadowRadius: w * 0.03 }} allowFontScaling={false}>
          {nameInitial(oshi.name)}
        </Text>
      ) : null}
    </LinearGradient>
  );
}

/** 切り抜き（あれば）。龍青はちびキャラ */
export function cutoutSource(oshi?: GachaOshi): ImageSource | number | undefined {
  if (oshi?.cutoutUri) return { uri: oshi.cutoutUri };
  if (!oshi || oshi.id === 'ryusei') return CHARA_IMAGES.ryusei_chibi;
  return undefined;
}

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** R / SR / SSR / UR の札 */
export function RarityTag({ r, size = 14 }: { r: GachaRarity; size?: number }) {
  const R = GACHA_RARITIES[r];
  return (
    <LinearGradient
      colors={R.metal}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: size * 0.4, paddingHorizontal: size * 0.45, paddingVertical: size * 0.08, borderWidth: 1, borderColor: '#FFFFFFAA' }}>
      <Text
        style={{
          fontSize: size,
          fontWeight: '900',
          fontStyle: 'italic',
          letterSpacing: 0.5,
          color: r === 0 ? '#0B3A6B' : r === 1 ? '#2B3448' : r === 2 ? '#5A3A00' : '#FFFFFF',
          textShadowColor: r === 3 ? '#7A3DB8' : 'transparent',
          textShadowRadius: 3,
        }}>
        {R.label}
      </Text>
    </LinearGradient>
  );
}

/** ショップで買ったもの（レア度の代わり） */
export function ShopTag({ size = 14 }: { size?: number }) {
  return (
    <View style={{ borderRadius: size * 0.4, paddingHorizontal: size * 0.45, paddingVertical: size * 0.08, borderWidth: 1, borderColor: '#FFFFFFAA', backgroundColor: '#FF5C9A' }}>
      <Text style={{ fontSize: size * 0.85, fontWeight: '900', letterSpacing: 0.5, color: '#FFFFFF' }}>SHOP</Text>
    </View>
  );
}

/** 白フチ文字（うちわ・チェキ用）。RNは文字のフチを描けないので、ずらした白文字を重ねる */
export function OutlinedText({ children, style, outline, outlineColor = '#FFFFFF', shadow }: { children: string; style: TextStyle; outline: number; outlineColor?: string; shadow?: string }) {
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [-0.7, 0.7],
    [0.7, -0.7],
    [-0.7, -0.7],
  ];
  return (
    <View>
      {shadow ? <Text numberOfLines={1} style={[style, { position: 'absolute', color: shadow, left: 0, top: outline * 1.6, textShadowColor: shadow, textShadowRadius: outline * 1.5 }]}>{children}</Text> : null}
      {dirs.map(([x, y], i) => (
        <Text key={i} numberOfLines={1} style={[style, { position: 'absolute', color: outlineColor, left: x * outline, top: y * outline }]}>
          {children}
        </Text>
      ))}
      <Text numberOfLines={1} style={style}>
        {children}
      </Text>
    </View>
  );
}

/** カード型の台紙（缶バッジ・チェキ・うちわ・シールをガチャで見せるとき）。レア度の額縁と展示台 */
function Backdrop({ w, h, r, oshi, children }: { w: number; h: number; r: GachaRarity; oshi?: GachaOshi; children: ReactNode }) {
  const c = oshiMain(oshi);
  return (
    <CardFrame w={w} h={h} tier={r} gem={c}>
      <ItemStage w={w} h={h} tier={r} oshiColor={c}>
        {children}
      </ItemStage>
    </CardFrame>
  );
}

/* ───────── トレカ ───────── */
const PATTERN_TIER: Record<NonNullable<GachaItem['pattern']>, Tier> = { basic: 0, lace: 1, stars: 2, aurora: 3 };

/** トレカの中の背景。段が上がるほど光が強く、URはプリズム */
function CardScene({ tier, c, w, h }: { tier: Tier; c: string; w: number; h: number }) {
  return (
    <>
      <Image source={GACHA_IMAGES.cardbg} style={fill} contentFit="cover" />
      {tier === 0 ? <LinearGradient colors={[`${c}00`, `${c}55`]} style={fill} /> : null}
      {tier === 1 ? <LinearGradient colors={['#FFFFFF55', '#FFFFFF00', `${c}44`]} locations={[0, 0.45, 1]} style={fill} /> : null}
      {tier === 2 ? <LinearGradient colors={['#FFD36B66', '#FFD36B00', '#B8841F66']} locations={[0, 0.5, 1]} style={fill} /> : null}
      {tier === 3 ? <LinearGradient colors={['#FF9CC277', '#7FB8FF44', '#C49CFF66', '#8EF0C455']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} /> : null}
      {tier >= 2 ? <SoftRays x={w / 2} y={-h * 0.06} len={h * 0.95} width={w * 0.18} colors={tier === 3 ? ['#FFFFFF', '#FFE27A', '#8EF0C4', '#7FB8FF', '#FF9CC2'] : ['#FFF6C9']} angles={[-42, -28, -14, 0, 14, 28, 42]} opacity={tier === 3 ? 0.5 : 0.4} /> : null}
      {/* URはオーロラの色の光を左右に（推しの絵には重ねない） */}
      {tier === 3 ? (
        <>
          <SoftGlow color="#FF7AB6" style={{ left: -w * 0.45, top: h * 0.02, width: w * 0.9, height: w * 0.9, opacity: 0.55 }} />
          <SoftGlow color="#6CC4FF" style={{ right: -w * 0.45, top: h * 0.3, width: w * 0.9, height: w * 0.9, opacity: 0.55 }} />
          <SoftGlow color="#FFD36B" style={{ left: w * 0.1, top: h * 0.62, width: w * 0.8, height: w * 0.5, opacity: 0.35 }} />
        </>
      ) : null}
      {/* 推しの後ろの光（輪郭を浮かせる）。外へ溶ける光 */}
      <SoftGlow color={tier === 3 ? '#C9B8FF' : tier === 2 ? '#FFE9A3' : tone(c, 0.6)} style={{ left: -w * 0.1, width: w * 1.2, top: h * 0.08, height: w * 1.15, opacity: tier >= 2 ? 0.55 : 0.4 }} />
    </>
  );
}

function FrameCard({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const h = w * CARD_RATIO;
  const tier = PATTERN_TIER[item.pattern ?? 'basic'];
  const cut = cutoutSource(oshi);
  const c = oshiMain(oshi);
  // ショップの色違いは額縁の金属だけ変える
  const metal: G = item.tint ?? (tier === 0 ? oshiMetal(oshi) : tier === 1 ? SILVER : tier === 2 ? GOLD : AURORA);
  return (
    <CardFrame w={w} h={h} tier={tier} metal={metal} gem={c}>
      {cut ? (
        <>
          <CardScene tier={tier} c={c} w={w} h={h} />
          {/* URは推しを大きく（フルアート） */}
          <Image source={cut} style={{ position: 'absolute', left: tier === 3 ? '-10%' : '-6%', right: tier === 3 ? '-10%' : '-6%', bottom: 0, height: tier === 3 ? '99%' : '96%' }} contentFit="contain" contentPosition="bottom" />
        </>
      ) : (
        <OshiPhoto oshi={oshi} />
      )}
      <LinearGradient pointerEvents="none" colors={['#00000000', '#00000088']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h * 0.24 }} />
      <View style={{ position: 'absolute', left: w * 0.035, top: w * 0.035 }}>{item.series === 'shop' ? <ShopTag size={w * 0.065} /> : <RarityCrest r={item.rarity} size={w * 0.068} />}</View>
      <NamePlate w={w * 0.92} tier={tier} name={oshi?.name ?? '水ノ都 龍青'} metal={metal} />
    </CardFrame>
  );
}

/* ───────── 缶バッジ ───────── */
export function Badge({ item, oshi, d }: { item: GachaItem; oshi?: GachaOshi; d: number }) {
  // 小さいとき（10回の結果など）は金属のふちを太くして、暗い写真でも缶バッジだとわかるようにする
  const small = d < 100;
  const rim: G = item.rim === 'gold' ? GOLD : item.rim === 'aurora' ? AURORA : item.rim === 'holo' ? ['#E9F2FF', '#BFD6FF', '#F5C9FF', '#C9FFF0', '#FFFFFF'] : oshiMetal(oshi);
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: d * 0.05, shadowOffset: { width: 0, height: d * 0.04 } }}>
      {/* 巻き込んだふち（金属） */}
      <LinearGradient colors={rim} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ ...fill, borderRadius: d / 2 }} />
      {/* ふちの外側の明るい線 */}
      <View style={{ ...fill, borderRadius: d / 2, borderWidth: Math.max(1, d * 0.012), borderColor: '#FFFFFFD0' }} />
      <View style={{ ...fill, margin: d * (small ? 0.075 : 0.035), borderRadius: d / 2, overflow: 'hidden', backgroundColor: '#FFF' }}>
        <OshiPhoto oshi={oshi} />
        {/* ふちに向かって丸く落ちる陰 */}
        <View style={{ ...fill, borderRadius: d / 2, borderWidth: d * 0.03, borderColor: '#00000022' }} />
        <LinearGradient colors={['#FFFFFF00', '#FFFFFF00', '#00000040']} start={{ x: 0.3, y: 0.2 }} end={{ x: 0.9, y: 1 }} style={fill} />
      </View>
      {/* ふちの内側の段（缶の厚み） */}
      <View pointerEvents="none" style={{ ...fill, margin: d * (small ? 0.068 : 0.03), borderRadius: d / 2, borderWidth: Math.max(1, d * 0.012), borderColor: '#00000040' }} />
      {/* ツヤ：上の弧と、ふちに沿った細い光 */}
      <View pointerEvents="none" style={{ ...fill, margin: d * 0.05, borderRadius: d / 2, overflow: 'hidden' }}>
        <LinearGradient colors={['#FFFFFF70', '#FFFFFF10', '#FFFFFF00']} locations={[0, 0.35, 0.5]} start={{ x: 0.2, y: 0 }} end={{ x: 0.6, y: 1 }} style={fill} />
      </View>
      <View pointerEvents="none" style={{ ...fill, margin: d * 0.07, borderRadius: d / 2, borderWidth: d * 0.022, borderColor: 'transparent', borderTopColor: '#FFFFFFB0', borderLeftColor: '#FFFFFF60', transform: [{ rotate: '-18deg' }] }} />
    </View>
  );
}

/* ───────── チェキ ───────── */
function Cheki({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const cw = w * 0.8;
  const ch = cw * (86 / 54);
  const style = item.style ?? 'white';
  const c = oshiMain(oshi);
  const frame: G = style === 'foil' ? GOLD : style === 'dots' ? ['#FFFFFF', '#FFF7FB'] : ['#FFFFFF', '#F4F2EE'];
  return (
    <View style={{ width: cw, height: ch, transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } }}>
      <LinearGradient colors={frame} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ ...fill, borderRadius: 3 }} />
      {style === 'dots'
        ? Array.from({ length: 36 }, (_, i) => {
            const col = i % 6;
            const row = Math.floor(i / 6);
            return <View key={i} style={{ position: 'absolute', left: (col + 0.5 + (row % 2) * 0.5) * (cw / 6.5), top: (row + 0.5) * (ch / 6), width: cw * 0.035, height: cw * 0.035, borderRadius: cw, backgroundColor: `${c}66` }} />;
          })
        : null}
      {/* 写真 */}
      <View style={{ position: 'absolute', left: cw * 0.075, right: cw * 0.075, top: cw * 0.09, height: cw * 0.85 * (62 / 46), backgroundColor: '#222', overflow: 'hidden' }}>
        <OshiPhoto oshi={oshi} />
        <LinearGradient colors={['#FFFFFF18', '#FFFFFF00', '#FFFFFF10']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
        {style === 'sign' ? (
          <Text style={{ position: 'absolute', right: cw * 0.05, bottom: cw * 0.05, fontFamily: 'YuseiMagic', fontSize: cw * 0.16, color: '#FFE27A', textShadowColor: '#7A4A00', textShadowRadius: 2, transform: [{ rotate: '-12deg' }] }}>
            {(oshi?.name ?? '龍青').slice(-2)}♡
          </Text>
        ) : null}
      </View>
      {/* 手書きの一言 */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ position: 'absolute', left: cw * 0.08, right: cw * 0.08, bottom: cw * 0.07, textAlign: 'center', fontFamily: 'HachiMaruPop', fontSize: cw * 0.085, color: style === 'foil' ? '#5A3A00' : c, transform: [{ rotate: '-2deg' }] }}>
        {item.text}
      </Text>
      {/* マステ */}
      <View style={{ position: 'absolute', top: -cw * 0.05, left: cw * 0.32, width: cw * 0.36, height: cw * 0.12, backgroundColor: `${tone(c, 0.5)}B0`, transform: [{ rotate: '4deg' }], borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#FFFFFF66', borderStyle: 'dashed' }} />
    </View>
  );
}

/* ───────── うちわ ───────── */
export function Uchiwa({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const D = w * 0.86;
  const style = item.style ?? 'basic';
  const c = oshiMain(oshi);
  const handleW = D * 0.13;
  const handleH = D * 0.5;
  const rimColors: G = style === 'gold' ? GOLD : style === 'neon' ? AURORA : style === 'double' ? ['#FFFFFF', tone(c, 0.4), '#FFFFFF'] : [tone(c, 0.3), c, tone(c, -0.2)];
  const ink = style === 'neon' ? '#FFFFFF' : c;
  const face = style === 'neon' ? ['#120A24', '#1E1240'] : ['#FFFFFF', tone(c, 0.85)];
  const letter: TextStyle = { fontFamily: 'MochiyPopOne', fontSize: D * 0.2, color: ink, textAlign: 'center' };
  const [l1, l2] = item.lines ?? ['こっち', '見て'];
  return (
    <View style={{ width: D, height: D + handleH * 0.82, alignItems: 'center' }}>
      {/* 持ち手（樹脂のつや＋すべり止めの溝＋穴） */}
      <LinearGradient
        colors={[tone(c, -0.35), tone(c, 0.2), tone(c, 0.55), tone(c, 0.1), tone(c, -0.3)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', top: D * 0.86, width: handleW, height: handleH, borderBottomLeftRadius: handleW / 2, borderBottomRightRadius: handleW / 2, alignItems: 'center' }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ marginTop: i === 0 ? handleH * 0.12 : handleH * 0.06, width: handleW * 0.7, height: 1.5, backgroundColor: '#00000030' }} />
        ))}
        <View style={{ position: 'absolute', bottom: handleW * 0.45, width: handleW * 0.34, height: handleW * 0.34, borderRadius: handleW, backgroundColor: '#00000066', borderWidth: 1, borderColor: '#FFFFFF66' }} />
      </LinearGradient>
      {/* 首（面と持ち手のつなぎ） */}
      <LinearGradient colors={[tone(c, -0.2), tone(c, 0.35), tone(c, -0.2)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: D * 0.8, width: handleW * 1.7, height: D * 0.12, borderRadius: handleW * 0.3 }} />
      {/* 面 */}
      <View
        style={{
          width: D,
          height: D,
          borderRadius: D / 2,
          shadowColor: style === 'neon' ? '#C49CFF' : '#000',
          shadowOpacity: style === 'neon' ? 0.9 : 0.35,
          shadowRadius: style === 'neon' ? 14 : 6,
          shadowOffset: { width: 0, height: style === 'neon' ? 0 : 4 },
        }}>
        <LinearGradient colors={rimColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ ...fill, borderRadius: D / 2 }} />
        <View style={{ ...fill, margin: D * (style === 'double' ? 0.05 : 0.035), borderRadius: D / 2, overflow: 'hidden' }}>
          <LinearGradient colors={face as G} style={fill} />
          {/* 骨（中から透ける） */}
          {Array.from({ length: 17 }, (_, i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: D / 2 - 1,
                top: D * 0.05,
                width: i === 8 ? 2.5 : 1.2,
                height: D * 0.9,
                backgroundColor: style === 'neon' ? '#FFFFFF16' : `${tone(c, -0.3)}26`,
                transformOrigin: 'bottom',
                transform: [{ rotate: `${(i - 8) * 10.5}deg` }],
              }}
            />
          ))}
          {style === 'double' ? <View style={{ ...fill, margin: D * 0.025, borderRadius: D / 2, borderWidth: D * 0.015, borderColor: c }} /> : null}
          {/* ツヤ */}
          <LinearGradient colors={['#FFFFFF70', '#FFFFFF00']} start={{ x: 0.1, y: 0 }} end={{ x: 0.5, y: 0.6 }} style={fill} />
        </View>
        {/* 推しの写真 */}
        <View style={{ position: 'absolute', left: D * 0.3, top: D * 0.3, width: D * 0.4, height: D * 0.4, borderRadius: D, borderWidth: D * 0.018, borderColor: '#FFFFFF', overflow: 'hidden', backgroundColor: '#FFF' }}>
          <OshiPhoto oshi={oshi} />
        </View>
        {/* ファンサ文字 */}
        <View style={{ position: 'absolute', top: D * 0.06, left: 0, right: 0, alignItems: 'center' }}>
          <OutlinedText style={letter} outline={D * 0.018} outlineColor={style === 'neon' ? c : '#FFFFFF'} shadow={style === 'neon' ? c : '#00000044'}>
            {l1}
          </OutlinedText>
        </View>
        <View style={{ position: 'absolute', bottom: D * 0.07, left: 0, right: 0, alignItems: 'center' }}>
          <OutlinedText style={letter} outline={D * 0.018} outlineColor={style === 'neon' ? c : '#FFFFFF'} shadow={style === 'neon' ? c : '#00000044'}>
            {l2}
          </OutlinedText>
        </View>
      </View>
    </View>
  );
}

/* ───────── デコシール ───────── */
const STICKER_SETS: Record<NonNullable<GachaItem['set']>, string[]> = {
  heart: ['pink_heart', 'sparkling_heart', 'two_hearts', 'heart_with_ribbon', 'red_heart'],
  star: ['glowing_star', 'star', 'shooting_star', 'sparkles', 'dizzy'],
  crown: ['crown', 'gem_stone', 'ring', 'trophy', 'sparkles'],
  holo: ['rainbow', 'unicorn', 'milky_way', 'crystal_ball', 'sparkling_heart'],
};

function StickerSheet({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const sw = w * 0.84;
  const sh = sw * 1.25;
  const imgs = STICKER_SETS[item.set ?? 'heart'];
  const cut = cutoutSource(oshi);
  const c = oshiMain(oshi);
  const spots = [
    { x: 0.08, y: 0.62, s: 0.26, r: -12 },
    { x: 0.66, y: 0.56, s: 0.26, r: 10 },
    { x: 0.7, y: 0.06, s: 0.22, r: 14 },
    { x: 0.06, y: 0.05, s: 0.2, r: -8 },
    { x: 0.4, y: 0.8, s: 0.18, r: 4 },
  ];
  return (
    <View style={{ width: sw, height: sh, transform: [{ rotate: '2deg' }], shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } }}>
      <LinearGradient colors={item.set === 'holo' ? ['#F3F7FF', '#FCEFFF', '#EFFFFA'] : ['#FFFFFF', tone(c, 0.88)]} style={{ ...fill, borderRadius: sw * 0.05 }} />
      <View style={{ ...fill, margin: sw * 0.03, borderRadius: sw * 0.04, borderWidth: 1, borderColor: `${c}33`, borderStyle: 'dashed' }} />
      {/* 推しのシール */}
      <View style={{ position: 'absolute', left: sw * 0.2, top: sh * 0.14, width: sw * 0.6, height: sw * 0.6, borderRadius: sw, borderWidth: 1, borderColor: '#0000001A', borderStyle: 'dashed', padding: sw * 0.02 }}>
        {cut ? (
          <Image source={cut} style={{ flex: 1 }} contentFit="contain" />
        ) : (
          <View style={{ flex: 1, borderRadius: sw, borderWidth: sw * 0.025, borderColor: '#FFFFFF', overflow: 'hidden' }}>
            <OshiPhoto oshi={oshi} />
          </View>
        )}
      </View>
      {imgs.map((name, i) => {
        const p = spots[i];
        const s = sw * p.s;
        return (
          <View key={i} style={{ position: 'absolute', left: sw * p.x, top: sh * p.y, width: s, height: s, padding: s * 0.06, borderRadius: s, backgroundColor: '#FFFFFF', transform: [{ rotate: `${p.r}deg` }], shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }}>
            <ItemImg name={name} size={s * 0.88} />
          </View>
        );
      })}
      <Text style={{ position: 'absolute', bottom: sh * 0.035, right: sw * 0.07, fontSize: sw * 0.045, color: `${c}AA`, fontWeight: '800', letterSpacing: 1 }}>OSHI DECO</Text>
    </View>
  );
}

/** これより大きいカード（結果や詳しい画面の1枚）だけ、立体の景品を動かす。一覧の小さなカードは止めて軽くする */
const LIVE_CARD = 170;

/**
 * アイテム1つの見た目。bare=true なら台紙なし（祭壇に飾るとき）。
 * w はカードの幅（高さは w × 1.4）。
 */
export function GachaItemView({ item, oshi, w, bare, still }: { item: GachaItem; oshi?: GachaOshi; w: number; bare?: boolean; /** 絵として写し取るとき（立体の景品も動かさない） */ still?: boolean }) {
  if (item.type === 'frame') return <FrameCard item={item} oshi={oshi} w={w} />;
  if (item.type === 'bday') return item.text === 'anniversary' ? <AnniversaryCard item={item} oshi={oshi} w={w} /> : <BirthdayCard item={item} oshi={oshi} w={w} />;
  // 着せ替えのアイテム（全推し共通）。絵は lib/items.ts のアイテムから描く
  const deco = item.type === 'deco' ? itemById(item.id) : undefined;
  // 台紙（額縁）の中では、額縁と星の紋章にかからないよう少し小さく置く
  const body =
    deco ? <Live3D on={!bare && !still && w >= LIVE_CARD}><DecoBody deco={deco} oshi={oshi} w={w * (bare ? 1.25 : 1)} tier={item.rarity} /></Live3D> : item.type === 'badge' ? <Badge item={item} oshi={oshi} d={w * (bare ? 0.9 : 0.7)} /> : item.type === 'cheki' ? <Cheki item={item} oshi={oshi} w={w * (bare ? 1 : 0.8)} /> : item.type === 'uchiwa' ? <Uchiwa item={item} oshi={oshi} w={w * (bare ? 1 : 0.84)} /> : <StickerSheet item={item} oshi={oshi} w={w * (bare ? 1 : 0.86)} />;
  if (bare) return <View style={{ width: w, height: w * CARD_RATIO, alignItems: 'center', justifyContent: 'center' }}>{body}</View>;
  return (
    <Backdrop w={w} h={w * CARD_RATIO} r={item.rarity} oshi={oshi}>
      <View style={{ marginTop: w * 0.06 }}>{body}</View>
      <View style={{ position: 'absolute', left: w * 0.035, top: w * 0.035 }}>
        <RarityCrest r={item.rarity} size={w * 0.068} />
      </View>
    </Backdrop>
  );
}

/** カードの裏面（開封前）。glow はレア度の予告の色（開封の途中で変わる） */
export function CardBack({ w, oshi, glow }: { w: number; oshi?: GachaOshi; glow: string }) {
  const c = oshiMain(oshi);
  const h = w * CARD_RATIO;
  const e = w * 0.5;
  return (
    <LinearGradient colors={['#E6F3FF', '#7FA8DA', '#2B4A80', '#9CC0EA', '#E6F3FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: w, height: h, borderRadius: w * 0.05, padding: w * 0.03 }}>
      <View style={{ flex: 1, borderRadius: w * 0.035, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFFFFF66' }}>
        <LinearGradient colors={['#0E1F45', tone(c, -0.5), '#060B1C']} style={fill} />
        {/* 地紋（細い放射線と同心円） */}
        {Array.from({ length: 18 }, (_, i) => (
          <View key={`l${i}`} style={{ position: 'absolute', width: 1, height: h * 1.2, backgroundColor: `${glow}22`, transform: [{ rotate: `${i * 10}deg` }] }} />
        ))}
        {[1.7, 1.35, 1.02].map((k, i) => (
          <View key={`c${i}`} style={{ position: 'absolute', width: e * k, height: e * k, borderRadius: w, borderWidth: 1, borderColor: `${glow}${i === 2 ? '66' : '33'}` }} />
        ))}
        {/* 内側の飾り枠 */}
        <View style={[fill, { margin: w * 0.035, borderRadius: w * 0.025, borderWidth: 1, borderColor: '#BFE3FF55' }]} />
        {[0, 1, 2, 3].map((i) => (
          <View key={`d${i}`} style={{ position: 'absolute', width: w * 0.05, height: w * 0.05, transform: [{ rotate: '45deg' }], backgroundColor: glow, opacity: 0.8, ...(i === 0 ? { left: w * 0.035, top: w * 0.035 } : i === 1 ? { right: w * 0.035, top: w * 0.035 } : i === 2 ? { right: w * 0.035, bottom: w * 0.035 } : { left: w * 0.035, bottom: w * 0.035 }) }} />
        ))}
        {/* 真ん中の紋章 */}
        <View style={{ width: e * 0.82, height: e * 0.82, borderRadius: w, alignItems: 'center', justifyContent: 'center', shadowColor: glow, shadowOpacity: 1, shadowRadius: 14 }}>
          <LinearGradient colors={['#FFFFFF', '#BFD6FF', '#5A7DB8', '#E6F3FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: w }]} />
          <LinearGradient colors={['#0E1F45', '#16306A']} style={[fill, { margin: e * 0.05, borderRadius: w, borderWidth: 1.5, borderColor: glow }]} />
          <Text allowFontScaling={false} style={{ fontSize: e * 0.4, color: '#FFFFFF', fontWeight: '900', textShadowColor: glow, textShadowRadius: 10 }}>推</Text>
        </View>
        <Text allowFontScaling={false} style={{ marginTop: w * 0.07, color: '#DDEEFF', letterSpacing: w * 0.012, fontSize: w * 0.048, fontWeight: '900' }}>OSHI CARD</Text>
        <Text allowFontScaling={false} style={{ marginTop: w * 0.01, color: `${glow}CC`, letterSpacing: w * 0.02, fontSize: w * 0.028, fontWeight: '700' }}>✦ COLLECTION ✦</Text>
        {/* 斜めのつや */}
        <LinearGradient pointerEvents="none" colors={['#FFFFFF00', '#FFFFFF1C', '#FFFFFF00']} locations={[0.3, 0.45, 0.6]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      </View>
    </LinearGradient>
  );
}

/** かけらのしるし（ダイヤ💎と見分けやすい、淡い虹色のひし形） */
export function ShardIcon({ size = 14 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <LinearGradient
        colors={['#E9FFF8', '#9EE8F2', '#B8A6FF', '#FFC6E8']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: size * 0.66, height: size * 0.66, borderRadius: size * 0.1, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: '#FFFFFFCC' }}
      />
    </View>
  );
}
