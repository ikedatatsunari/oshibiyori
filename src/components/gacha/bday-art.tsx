// お誕生日ガチャ・記念日ガチャのカード（リボンのふち・ろうそく・ケーキに、推しの名前と誕生日）。
// 画像ファイルを使わずコードで描く。見た目はこのファイルと BDAY_LOOK だけで決まるので、絵柄を差し替えるときはここを直す
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import type { GachaItem } from '@/lib/gacha/catalog';
import { bdayNameLayout } from '@/lib/gacha/text-fit';
import { useStore } from '@/lib/store';

import { cutoutSource, GACHA_IMAGES, oshiMain, OshiPhoto, OutlinedText, RarityTag, tone, type GachaOshi } from './items';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** レア度ごとの見た目（リボンの色・飾り）。R=リボン / SR=＋ろうそく / SSR=＋ケーキ / UR=＋3段ケーキ・紙吹雪 */
export const BDAY_LOOK: { ribbon: G; edge: string; bg: (c: string) => G; candles: number; cake: 0 | 1 | 3; confetti: boolean }[] = [
  { ribbon: ['#FFD6E6', '#FF9CC2', '#FFC2DA'], edge: '#E26A9A', bg: (c) => ['#FFF6FA', tone(c, 0.75), '#FFE3EE'], candles: 0, cake: 0, confetti: false },
  { ribbon: ['#F1E8FF', '#C9B0F2', '#E6D9FF'], edge: '#8E6CC9', bg: (c) => ['#FBF8FF', tone(c, 0.72), '#EDE3FF'], candles: 5, cake: 0, confetti: false },
  { ribbon: ['#FFF6C9', '#F2C75C', '#FFE9A3'], edge: '#B8841F', bg: (c) => ['#FFFBEF', tone(c, 0.7), '#FFEFC9'], candles: 3, cake: 1, confetti: false },
  { ribbon: ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF'], edge: '#7A3DB8', bg: (c) => ['#1A1240', tone(c, -0.35), '#3A1A5A'], candles: 3, cake: 3, confetti: true },
];

/** 推しの誕生日（M.D）。登録がなければ undefined */
function useBirthday(oshiId?: string): string | undefined {
  const { data } = useStore();
  const a = data.anniversaries.find((x) => x.oshiId === oshiId && x.kind === 'birthday');
  if (!a || !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) return undefined;
  return `${Number(a.date.slice(5, 7))}.${Number(a.date.slice(8, 10))}`;
}

function Flame({ s }: { s: number }) {
  return (
    <View style={{ width: s, height: s * 1.4, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ position: 'absolute', bottom: 0, width: s * 1.6, height: s * 1.6, borderRadius: s, backgroundColor: '#FFD36B', opacity: 0.25 }} />
      <LinearGradient
        colors={['#FFF6C9', '#FFC24A', '#FF7A3D']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: s * 0.8, height: s * 0.8, borderTopLeftRadius: s, borderBottomLeftRadius: s, borderBottomRightRadius: s, borderTopRightRadius: s * 0.1, transform: [{ rotate: '-45deg' }], marginBottom: s * 0.1, shadowColor: '#FFB84A', shadowOpacity: 1, shadowRadius: s * 0.6 }}
      />
    </View>
  );
}

function Candle({ w, h, c }: { w: number; h: number; c: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Flame s={w * 1.1} />
      <View style={{ width: 1, height: w * 0.25, backgroundColor: '#3A2A1A' }} />
      <View style={{ width: w, height: h, borderRadius: w * 0.25, overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: '#0002' }}>
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', left: -w, right: -w, top: (i + 0.3) * (h / 4), height: h * 0.09, backgroundColor: c, transform: [{ rotate: '-28deg' }] }} />
        ))}
      </View>
    </View>
  );
}

function Cake({ w, tiers, c, candles }: { w: number; tiers: 1 | 3; c: string; candles: number }) {
  const widths = tiers === 3 ? [w * 0.62, w * 0.48, w * 0.34] : [w * 0.56];
  const th = w * (tiers === 3 ? 0.11 : 0.16);
  const cream = '#FFF8EE';
  const frost = tone(c, 0.55);
  return (
    <View style={{ alignItems: 'center' }}>
      {/* ろうそく */}
      <View style={{ flexDirection: 'row', gap: w * 0.035, marginBottom: -w * 0.01, zIndex: 1 }}>
        {Array.from({ length: candles }, (_, i) => (
          <Candle key={i} w={w * 0.03} h={w * 0.09} c={i % 2 ? '#FF9CC2' : c} />
        ))}
      </View>
      {[...widths].reverse().map((tw, i) => (
        <View key={i} style={{ width: tw, height: th, marginTop: i ? -1 : 0 }}>
          <LinearGradient colors={[cream, '#F4E4CF']} style={{ ...fill, borderRadius: th * 0.25 }} />
          {/* 上のクリームとたれ */}
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: th * 0.3, backgroundColor: frost, borderTopLeftRadius: th * 0.25, borderTopRightRadius: th * 0.25 }} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: th * 0.18, flexDirection: 'row', justifyContent: 'space-around' }}>
            {Array.from({ length: Math.max(4, Math.round(tw / (w * 0.07))) }, (_, k) => (
              <View key={k} style={{ width: w * 0.045, height: th * (k % 2 ? 0.3 : 0.45), borderBottomLeftRadius: w, borderBottomRightRadius: w, backgroundColor: frost }} />
            ))}
          </View>
          {/* いちご（いちばん上の段） */}
          {i === 0 ? (
            <View style={{ position: 'absolute', top: -w * 0.025, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly' }}>
              {Array.from({ length: 3 }, (_, k) => (
                <View key={k} style={{ width: w * 0.045, height: w * 0.05, borderRadius: w, backgroundColor: '#E8344E', borderWidth: 0.5, borderColor: '#FFFFFF88' }} />
              ))}
            </View>
          ) : null}
          {/* 段のアラザン */}
          <View style={{ position: 'absolute', left: tw * 0.08, right: tw * 0.08, bottom: th * 0.15, flexDirection: 'row', justifyContent: 'space-between' }}>
            {Array.from({ length: 6 }, (_, k) => (
              <View key={k} style={{ width: w * 0.016, height: w * 0.016, borderRadius: w, backgroundColor: k % 2 ? '#FFE27A' : c }} />
            ))}
          </View>
        </View>
      ))}
      {/* お皿 */}
      <View style={{ width: widths[0] * 1.2, height: w * 0.04, borderRadius: w, marginTop: -w * 0.012, backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: '#0002' }} />
    </View>
  );
}

/** リボン結び（カードの上のまん中） */
function Bow({ w, colors, edge }: { w: number; colors: G; edge: string }) {
  const loop = (rot: string, x: number) => (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ position: 'absolute', top: w * 0.01, left: w * 0.5 + x - w * 0.09, width: w * 0.18, height: w * 0.12, borderRadius: w * 0.06, borderWidth: 1, borderColor: edge, transform: [{ rotate: rot }] }}
    />
  );
  const tail = (rot: string, x: number) => <LinearGradient colors={colors} style={{ position: 'absolute', top: w * 0.09, left: w * 0.5 + x - w * 0.025, width: w * 0.05, height: w * 0.14, borderWidth: 1, borderColor: edge, transform: [{ rotate: rot }] }} />;
  return (
    <View style={{ position: 'absolute', top: -w * 0.05, left: 0, right: 0, height: w * 0.25 }} pointerEvents="none">
      {tail('22deg', -w * 0.05)}
      {tail('-22deg', w * 0.05)}
      {loop('-18deg', -w * 0.1)}
      {loop('18deg', w * 0.1)}
      <LinearGradient colors={colors} style={{ position: 'absolute', top: w * 0.035, left: w * 0.5 - w * 0.04, width: w * 0.08, height: w * 0.08, borderRadius: w * 0.025, borderWidth: 1, borderColor: edge }} />
    </View>
  );
}

const CONFETTI = Array.from({ length: 16 }, (_, i) => ({ x: ((i * 41) % 97) / 100, y: ((i * 29) % 60) / 100, r: (i * 37) % 180, k: i }));

/** お誕生日ガチャのカード1枚（幅 w、高さ w × 1.4） */
export function BirthdayCard({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const h = w * 1.4;
  const look = BDAY_LOOK[item.rarity];
  const c = oshiMain(oshi);
  // 記念日ガチャのカード（text: 'anniversary'）は「HAPPY ANNIVERSARY」。どの記念日かはカードでは決まらないので日付は出さない
  const anniv = item.text === 'anniversary';
  const bday = useBirthday(oshi?.id);
  const date = anniv ? undefined : bday;
  const pad = w * 0.06;
  const cut = cutoutSource(oshi);
  const dark = item.rarity === 3;
  const name = oshi?.name ?? '水ノ都 龍青';
  // 長い名前は2行に分けて、読める大きさにする（帯が少し太くなる）
  const { lines: nameLines, size: nameSize } = bdayNameLayout(name, w);
  const lift = (nameLines.length - 1) * nameSize * 1.3;
  return (
    <LinearGradient colors={look.ribbon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: w, height: h, borderRadius: w * 0.05, padding: pad }}>
      {/* リボンのふちのステッチ */}
      <View style={[fill, { margin: pad * 0.3, borderRadius: w * 0.04, borderWidth: 1, borderColor: '#FFFFFFCC', borderStyle: 'dashed' }]} />
      <View style={{ flex: 1, borderRadius: w * 0.03, overflow: 'hidden' }}>
        <LinearGradient colors={look.bg(c)} style={fill} />
        {dark ? <Image source={GACHA_IMAGES.cardbg} style={[fill, { opacity: 0.35 }]} contentFit="cover" /> : null}
        {/* 推し（名前が2行のときは帯が太くなるので、そのぶん上げる） */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * (look.cake ? 0.62 : 0.72) - lift, alignItems: 'center', justifyContent: 'flex-end' }}>
          {cut ? (
            <Image source={cut} style={{ width: '92%', height: '96%' }} contentFit="contain" contentPosition="bottom" />
          ) : (
            <View style={{ width: w * 0.62, height: w * 0.62, borderRadius: w, overflow: 'hidden', borderWidth: w * 0.015, borderColor: '#FFFFFF', marginBottom: w * 0.04 }}>
              <OshiPhoto oshi={oshi} />
            </View>
          )}
        </View>
        {/* 紙吹雪（UR） */}
        {look.confetti
          ? CONFETTI.map((p) => (
              <View key={p.k} style={{ position: 'absolute', left: `${p.x * 92}%`, top: `${p.y * 100}%`, width: w * 0.02, height: w * 0.045, borderRadius: 1, backgroundColor: ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF'][p.k % 5], transform: [{ rotate: `${p.r}deg` }] }} />
            ))
          : null}
        {/* R：ハート */}
        {item.rarity === 0
          ? [0.1, 0.82, 0.16, 0.76].map((x, i) => (
              <Text key={i} style={{ position: 'absolute', left: `${x * 100}%`, top: `${12 + i * 14}%`, fontSize: w * (i % 2 ? 0.07 : 0.09), color: i % 2 ? c : '#FF7AB6' }}>
                ♥
              </Text>
            ))
          : null}
        {/* SR：ろうそく（下に並ぶ） */}
        {!look.cake && look.candles ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.2 + lift, flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-end' }}>
            {Array.from({ length: look.candles }, (_, i) => (
              <Candle key={i} w={w * 0.04} h={w * (0.1 + (i % 2) * 0.04)} c={i % 2 ? '#FF9CC2' : c} />
            ))}
          </View>
        ) : null}
        {/* SSR・UR：ケーキ */}
        {look.cake ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.165 + lift, alignItems: 'center' }}>
            <Cake w={w} tiers={look.cake === 3 ? 3 : 1} c={c} candles={look.candles} />
          </View>
        ) : null}
        {/* 名前と誕生日の帯 */}
        <LinearGradient colors={look.ribbon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: -2, right: -2, bottom: h * 0.035, paddingVertical: w * 0.02, alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: look.edge }}>
          <Text style={{ fontFamily: 'MochiyPopOne', fontSize: w * 0.045, color: look.edge, letterSpacing: 1 }} numberOfLines={1}>
            {anniv ? 'HAPPY ANNIVERSARY' : 'HAPPY BIRTHDAY'}{date ? `  ${date}` : ''}
          </Text>
          {/* 長い名前は2行に。ふち取りも文字の大きさに合わせる */}
          {nameLines.map((line, i) => (
            <OutlinedText key={i} outline={nameSize * 0.09} outlineColor="#FFFFFF" style={{ fontFamily: 'MochiyPopOne', fontSize: nameSize, lineHeight: nameSize * 1.3, color: dark ? '#7A3DB8' : look.edge }}>
              {line}
            </OutlinedText>
          ))}
        </LinearGradient>
      </View>
      <View style={{ position: 'absolute', left: pad + w * 0.02, top: pad + w * 0.02 }}>
        <RarityTag r={item.rarity} size={w * 0.06} />
      </View>
      <Bow w={w} colors={look.ribbon} edge={look.edge} />
    </LinearGradient>
  );
}
