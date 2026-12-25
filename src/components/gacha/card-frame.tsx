// ガチャ景品のカードの「格」（額縁・星の紋章・展示台・きらめき）。
// レア度が上がるほど額縁が豪華になり、URは絵がふち近くまで広がるフルアートにする。
// どれも動かない絵なので、傾けるときは FlatCard で1枚の絵にまとめてから動かす（動きの重さは増えない）。
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { GACHA_RARITIES, type GachaRarity } from '@/lib/gacha/catalog';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export const GOLD: G = ['#FFF6C9', '#F2C75C', '#B8841F', '#FFE9A3', '#D9A23A'];
export const SILVER: G = ['#FFFFFF', '#C9D2E0', '#8A96AC', '#EEF2F8', '#AEB8C8'];
export const AURORA: G = ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF', '#FF9CC2'];

/** 額縁の段（0=R 1=SR 2=SSR 3=UR）。トレカは柄で、ほかはレア度で決まる */
export type Tier = GachaRarity;

/** 明るく（+）・暗く（−）した色。items.tsx の tone と同じ（循環を避けるためここにも置く） */
function shade(hex: string, amount: number): string {
  const h = hex.replace('#', '').slice(0, 6);
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const out = ch.map((c) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount)));
  return '#' + out.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0')).join('');
}

export function oshiMetal(c: string): G {
  return [shade(c, 0.6), c, shade(c, 0.25), shade(c, -0.25), shade(c, 0.5)];
}

/** 段ごとの額縁の金属 */
export function tierMetal(tier: Tier, c: string): G {
  return tier === 0 ? oshiMetal(c) : tier === 1 ? SILVER : tier === 2 ? GOLD : AURORA;
}

/* ───────── きらめき（十字の星） ───────── */

/** 四方に光る星。影を使わず、細い光の棒2本と芯で描く（軽い） */
export function Glint({ s, color = '#FFFFFF', style }: { s: number; color?: string; style?: ViewStyle }) {
  const bar = s * 0.16;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: s, height: s, alignItems: 'center', justifyContent: 'center' }, style]}>
      <LinearGradient colors={[`${color}00`, color, `${color}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', width: s, height: bar, borderRadius: bar }} />
      <LinearGradient colors={[`${color}00`, color, `${color}00`]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ position: 'absolute', width: bar, height: s, borderRadius: bar }} />
      <View style={{ width: bar * 1.6, height: bar * 1.6, borderRadius: bar, backgroundColor: color }} />
    </View>
  );
}

/* ───────── 星の紋章（レア度のしるし） ───────── */

const CREST_INK = ['#0B3A6B', '#2B3448', '#5A3A00', '#3A1470'];

/** レア度の札。R=★1〜UR=★4。size は文字の大きさ */
export function RarityCrest({ r, size = 14 }: { r: GachaRarity; size?: number }) {
  const R = GACHA_RARITIES[r];
  const ink = CREST_INK[r];
  return (
    <View style={{ borderRadius: size * 0.35, padding: Math.max(1, size * 0.08), backgroundColor: r === 3 ? '#2A1650' : '#00000055' }}>
      <LinearGradient
        colors={R.metal}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: size * 0.3, paddingHorizontal: size * 0.35, paddingVertical: size * 0.04, flexDirection: 'row', alignItems: 'center', gap: size * 0.2, borderWidth: Math.max(0.5, size * 0.05), borderColor: '#FFFFFFCC' }}>
        <Text allowFontScaling={false} style={{ fontSize: size, lineHeight: size * 1.15, fontWeight: '900', fontStyle: 'italic', letterSpacing: 0.4, color: ink, textShadowColor: '#FFFFFFAA', textShadowRadius: 1 }}>{R.label}</Text>
        <Text allowFontScaling={false} style={{ fontSize: size * 0.62, lineHeight: size * 1.15, letterSpacing: -0.5, color: r === 3 ? '#5A2A9A' : r === 2 ? '#8A5A00' : ink, opacity: 0.95 }}>{'★'.repeat(r + 1)}</Text>
      </LinearGradient>
    </View>
  );
}

/* ───────── 額縁 ───────── */

/** 角の飾り。SR=銀のひし形、SSR=金の留め具と推し色の宝石、UR=きらめき */
function Corners({ w, tier, pad, gem }: { w: number; tier: Tier; pad: number; gem: string }) {
  if (tier === 0) return null;
  const corners = [
    { left: 0, top: 0, rot: 0 },
    { right: 0, top: 0, rot: 90 },
    { right: 0, bottom: 0, rot: 180 },
    { left: 0, bottom: 0, rot: 270 },
  ];
  if (tier === 3) {
    const s = w * 0.13;
    const o = pad + s * 0.02;
    const at: ViewStyle[] = [{ left: o, top: o }, { right: o, top: o }, { right: o, bottom: o }, { left: o, bottom: o }];
    return (
      <>
        {at.map((style, i) => (
          <Glint key={i} s={i % 2 ? s * 0.75 : s} style={style} />
        ))}
      </>
    );
  }
  const s = tier === 1 ? pad * 1.25 : pad * 2.3;
  return (
    <>
      {corners.map((c, i) => {
        const { rot, ...pos } = c;
        return (
          <View key={i} pointerEvents="none" style={{ position: 'absolute', ...pos, width: s, height: s, transform: [{ rotate: `${rot}deg` }] }}>
            {tier === 1 ? (
              // 銀のひし形
              <LinearGradient colors={['#FFFFFF', '#AEB8C8', '#6E7A92']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: s * 0.22, top: s * 0.22, width: s * 0.5, height: s * 0.5, transform: [{ rotate: '45deg' }], borderWidth: 0.6, borderColor: '#FFFFFF' }} />
            ) : (
              <>
                {/* 金の留め具（L字） */}
                <LinearGradient colors={['#FFFDF0', '#C08A1E', '#6A4200']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, width: s, height: s * 0.2, borderBottomRightRadius: s * 0.1 }} />
                <LinearGradient colors={['#FFFDF0', '#C08A1E', '#6A4200']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: 0, top: 0, width: s * 0.2, height: s, borderBottomRightRadius: s * 0.1 }} />
                {/* 推し色の宝石 */}
                <LinearGradient colors={[shade(gem, 0.7), gem, shade(gem, -0.45)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', left: s * 0.12, top: s * 0.12, width: s * 0.36, height: s * 0.36, transform: [{ rotate: '45deg' }], borderWidth: 1, borderColor: '#FFF6C9' }} />
                <View style={{ position: 'absolute', left: s * 0.22, top: s * 0.2, width: s * 0.08, height: s * 0.08, borderRadius: s, backgroundColor: '#FFFFFF' }} />
              </>
            )}
          </View>
        );
      })}
    </>
  );
}

/** 止まっていても光って見える、焼き込みの箔（SSR以上） */
function Foil({ tier }: { tier: Tier }) {
  if (tier < 2) return null;
  return (
    <View pointerEvents="none" style={[fill, { overflow: 'hidden' }]}>
      <LinearGradient colors={['#FFFFFF00', tier === 3 ? '#FFFFFF38' : '#FFF6C930', '#FFFFFF00']} locations={[0.25, 0.42, 0.6]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      <LinearGradient colors={['#FFFFFF00', tier === 3 ? '#FFFFFF22' : '#FFF6C91C', '#FFFFFF00']} locations={[0.62, 0.7, 0.78]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
    </View>
  );
}

/**
 * カードの額縁。中（children）は窓の中に入る。
 * metal: 額縁の金属をかえる（ショップの色違い）。gem: SSRの宝石の色（推し色）
 */
export function CardFrame({ w, h, tier, metal, gem = '#1E9BFF', children, overlay }: { w: number; h: number; tier: Tier; metal?: G; gem?: string; children: ReactNode; overlay?: ReactNode }) {
  const colors = metal ?? tierMetal(tier, gem);
  // URは絵を大きく見せるために細いふち
  const pad = w * (tier === 3 ? 0.026 : tier === 2 ? 0.058 : tier === 1 ? 0.05 : 0.044);
  const r = w * 0.05;
  const ir = Math.max(2, r - pad * 0.7);
  return (
    <View style={{ width: w, height: h, borderRadius: r }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: r }]} />
      {/* 縁の面取り（左上が明るく、右下が暗い） */}
      <View pointerEvents="none" style={[fill, { borderRadius: r, borderWidth: Math.max(1, w * 0.006), borderTopColor: '#FFFFFFE0', borderLeftColor: '#FFFFFFB0', borderRightColor: '#00000040', borderBottomColor: '#00000055' }]} />
      {/* SR以上: 二重の彫り線 */}
      {tier >= 1 && tier < 3 ? <View pointerEvents="none" style={[fill, { margin: pad * 0.32, borderRadius: r * 0.85, borderWidth: Math.max(0.8, w * 0.004), borderColor: tier === 2 ? '#FFF6C9' : '#FFFFFFCC' }]} /> : null}
      {/* 窓 */}
      <View style={[fill, { margin: pad, borderRadius: ir, overflow: 'hidden', backgroundColor: '#0A1633' }]}>
        {children}
        {/* 窓のふちに落ちる影（くぼんで見える） */}
        <View pointerEvents="none" style={[fill, { borderRadius: ir, borderWidth: Math.max(1, w * 0.008), borderColor: '#00000038' }]} />
        <LinearGradient pointerEvents="none" colors={['#00000033', '#00000000']} locations={[0, 0.08]} style={fill} />
        <Foil tier={tier} />
        {overlay}
      </View>
      {/* URは窓のふちにも細い光の線 */}
      {tier === 3 ? <View pointerEvents="none" style={[fill, { margin: pad - 1, borderRadius: ir + 1, borderWidth: 1, borderColor: '#FFFFFFCC' }]} /> : null}
      <Corners w={w} tier={tier} pad={pad} gem={gem} />
    </View>
  );
}

/* ───────── 展示台（缶バッジ・チェキ・うちわ・シールの台紙） ───────── */

const STAGE_BG = (c: string): G[] => [
  [shade(c, 0.82), shade(c, 0.55), shade(c, 0.3)],
  ['#E4EBF6', '#A6B6D2', '#63789E'],
  ['#3A2808', '#5A4012', '#160E03'],
  ['#24124A', '#4A2A86', '#120A28'],
];

/** 上から光が当たる展示台。SSR以上は光の筋、URは虹の筋 */
export function ItemStage({ w, h, tier, oshiColor, children }: { w: number; h: number; tier: Tier; oshiColor: string; children: ReactNode }) {
  const bg = STAGE_BG(oshiColor)[tier];
  const rays = tier >= 2 ? (tier === 3 ? ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF'] : ['#FFE9A3']) : null;
  const floorY = h * 0.8;
  return (
    <>
      <LinearGradient colors={bg} style={fill} />
      {/* 上からのスポットライト */}
      <LinearGradient colors={[tier >= 2 ? '#FFFFFF55' : '#FFFFFFAA', '#FFFFFF00']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.75 }} style={{ position: 'absolute', left: w * 0.08, right: w * 0.08, top: -h * 0.05, height: h * 0.9, borderTopLeftRadius: w, borderTopRightRadius: w }} />
      {rays
        ? Array.from({ length: 9 }, (_, i) => (
            <LinearGradient
              key={i}
              pointerEvents="none"
              colors={[`${rays[i % rays.length]}${tier === 3 ? '66' : '55'}`, `${rays[i % rays.length]}00`]}
              style={{ position: 'absolute', left: w / 2 - w * 0.03, top: -h * 0.06, width: w * 0.06, height: h * 0.95, transformOrigin: 'top', transform: [{ rotate: `${(i - 4) * 11}deg` }] }}
            />
          ))
        : null}
      {/* 奥のボケ（奥行き） */}
      {BOKEH.map((b, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', left: b.x * w, top: b.y * h, width: b.s * w, height: b.s * w, borderRadius: w, backgroundColor: tier >= 2 ? '#FFFFFF' : shade(oshiColor, 0.9), opacity: tier >= 2 ? b.o * 0.55 : b.o }} />
      ))}
      {/* 床とその影 */}
      <LinearGradient colors={['#FFFFFF00', tier >= 2 ? '#FFFFFF22' : '#FFFFFF66']} style={{ position: 'absolute', left: 0, right: 0, top: floorY - h * 0.08, height: h * 0.08 }} />
      <LinearGradient colors={tier >= 2 ? ['#00000020', '#00000066'] : ['#00000008', '#00000022']} style={{ position: 'absolute', left: 0, right: 0, top: floorY, bottom: 0 }} />
      <View style={{ position: 'absolute', left: w * 0.16, width: w * 0.68, top: floorY - h * 0.02, height: h * 0.04, borderRadius: w, backgroundColor: '#00000018' }} />
      <View style={{ position: 'absolute', left: w * 0.26, width: w * 0.48, top: floorY - h * 0.012, height: h * 0.024, borderRadius: w, backgroundColor: '#00000020' }} />
      <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
      {tier === 3 ? STAGE_GLINTS.map((g, i) => <Glint key={i} s={g.s * w} style={{ left: g.x * w, top: g.y * h }} />) : null}
    </>
  );
}

const BOKEH = [
  { x: 0.06, y: 0.12, s: 0.16, o: 0.22 },
  { x: 0.74, y: 0.08, s: 0.12, o: 0.18 },
  { x: 0.8, y: 0.42, s: 0.09, o: 0.2 },
  { x: 0.1, y: 0.5, s: 0.08, o: 0.16 },
  { x: 0.55, y: 0.2, s: 0.06, o: 0.2 },
];

const STAGE_GLINTS = [
  { x: 0.1, y: 0.14, s: 0.1 },
  { x: 0.78, y: 0.2, s: 0.13 },
  { x: 0.84, y: 0.62, s: 0.08 },
  { x: 0.08, y: 0.6, s: 0.07 },
];

/** カード下の名前の札 */
export function NamePlate({ w, tier, name, metal }: { w: number; tier: Tier; name: string; metal: G }) {
  const dark = tier === 2 || tier === 3;
  return (
    <View style={{ position: 'absolute', left: w * 0.05, right: w * 0.05, bottom: w * 0.045 }}>
      <LinearGradient colors={metal} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: w * 0.025, padding: Math.max(1, w * 0.006) }}>
        <LinearGradient colors={dark ? ['#1A1030E8', '#0A0618F0'] : ['#0A1633D8', '#050913E8']} style={{ borderRadius: w * 0.02, paddingVertical: w * 0.018, paddingHorizontal: w * 0.04, alignItems: 'center' }}>
          <Text allowFontScaling={false} numberOfLines={1} style={{ color: tier === 2 ? '#FFE9A3' : '#FFFFFF', fontWeight: '900', fontSize: w * 0.068, letterSpacing: w * 0.004, textShadowColor: tier === 3 ? '#C49CFF' : '#000000', textShadowRadius: tier === 3 ? 6 : 2 }}>
            {name}
          </Text>
        </LinearGradient>
      </LinearGradient>
    </View>
  );
}
