// お誕生日ガチャ・記念日ガチャのカード（リボンのふち・ろうそく・ケーキに、推しの名前と誕生日）。
// 画像ファイルを使わずコードで描く。見た目はこのファイルと BDAY_LOOK だけで決まるので、絵柄を差し替えるときはここを直す
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import type { GachaItem } from '@/lib/gacha/catalog';
import { annivCardLabel } from '@/lib/gacha/anniv-label';
import { bdayNameLayout } from '@/lib/gacha/text-fit';
import { useStore } from '@/lib/store';

import { Glint, RarityCrest } from './card-frame';
import { cutoutSource, GACHA_IMAGES, oshiMain, OshiPhoto, OutlinedText, tone, type GachaOshi } from './items';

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
  const date = useBirthday(oshi?.id);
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
        {/* 止まっていても光る箔とまたたき（SSR以上） */}
        {item.rarity >= 2 ? <LinearGradient pointerEvents="none" colors={['#FFFFFF00', '#FFFFFF40', '#FFFFFF00']} locations={[0.28, 0.42, 0.56]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} /> : null}
        {item.rarity === 3 ? CARD_GLINTS.map((g, i) => <Glint key={i} s={g.s * w} style={{ left: g.x * w * 0.88, top: g.y * h * 0.88 }} />) : null}
        {/* 名前と誕生日の帯 */}
        <LinearGradient colors={look.ribbon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: -2, right: -2, bottom: h * 0.035, paddingVertical: w * 0.02, alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: look.edge }}>
          <Text style={{ fontFamily: 'MochiyPopOne', fontSize: w * 0.045, color: look.edge, letterSpacing: 1 }} numberOfLines={1}>
            HAPPY BIRTHDAY{date ? `  ${date}` : ''}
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
        <RarityCrest r={item.rarity} size={w * 0.056} />
      </View>
      <Bow w={w} colors={look.ribbon} edge={look.edge} />
    </LinearGradient>
  );
}

/* ───────── 記念日ガチャのカード（花束） ───────── */

/** 記念日カードの色（シャンパンゴールドとローズ。誕生日のURと見分けがつくように） */
const ANNIV_LOOK = { ribbon: ['#FFF4E3', '#F3CBA5', '#E79AB3', '#FFE6CC'] as G, edge: '#A94A69', bg: ['#2A1030', '#5A1F45', '#1E0D2A'] as G };
const PETALS = ['#FFB3C7', '#FFF1F5', '#F6A5C0', '#FFD9A8', '#E7B8FF'];

function Flower({ d, color, center = '#FFE27A' }: { d: number; color: string; center?: string }) {
  return (
    <View style={{ width: d, height: d }}>
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <View key={i} style={{ position: 'absolute', left: d / 2 - d * 0.22 + Math.cos(a) * d * 0.26, top: d / 2 - d * 0.22 + Math.sin(a) * d * 0.26, width: d * 0.44, height: d * 0.44, borderRadius: d, backgroundColor: color, borderWidth: 0.5, borderColor: '#FFFFFF99' }} />;
      })}
      <View style={{ position: 'absolute', left: d * 0.36, top: d * 0.36, width: d * 0.28, height: d * 0.28, borderRadius: d, backgroundColor: center }} />
    </View>
  );
}

/** 花束（包み紙・葉・花・リボン） */
function Bouquet({ w, c }: { w: number; c: string }) {
  const fw = w * 0.62;
  const flowers = [
    { x: 0.5, y: 0.1, d: 0.2, k: 0 },
    { x: 0.28, y: 0.2, d: 0.17, k: 1 },
    { x: 0.72, y: 0.2, d: 0.17, k: 2 },
    { x: 0.4, y: 0.34, d: 0.15, k: 3 },
    { x: 0.62, y: 0.34, d: 0.15, k: 4 },
    { x: 0.18, y: 0.36, d: 0.12, k: 2 },
    { x: 0.82, y: 0.36, d: 0.12, k: 0 },
  ];
  return (
    <View style={{ width: fw, height: fw * 0.92 }}>
      {/* 葉 */}
      {[-40, -15, 15, 40].map((r, i) => (
        <View key={i} style={{ position: 'absolute', left: fw * 0.5 - fw * 0.06, top: fw * 0.18, width: fw * 0.12, height: fw * 0.34, borderRadius: fw, backgroundColor: i % 2 ? '#6FBF8E' : '#4E9E73', transform: [{ rotate: `${r}deg` }, { translateY: -fw * 0.12 }] }} />
      ))}
      {flowers.map((f, i) => (
        <View key={i} style={{ position: 'absolute', left: fw * f.x - (fw * f.d) / 2, top: fw * f.y - (fw * f.d) / 2 + fw * 0.05 }}>
          <Flower d={fw * f.d} color={i === 0 ? tone(c, 0.35) : PETALS[f.k]} center={i === 0 ? '#FFF6C9' : '#FFE27A'} />
        </View>
      ))}
      {/* 包み紙（下にすぼまる形）。左半分を少し濃くして折り目に見せる */}
      <View style={{ position: 'absolute', left: fw * 0.2, top: fw * 0.44, width: 0, height: 0, borderLeftWidth: fw * 0.3, borderRightWidth: fw * 0.3, borderTopWidth: fw * 0.46, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FFF3EA' }} />
      <View style={{ position: 'absolute', left: fw * 0.2, top: fw * 0.44, width: 0, height: 0, borderLeftWidth: fw * 0.3, borderTopWidth: fw * 0.46, borderLeftColor: 'transparent', borderTopColor: '#F2D6C6' }} />
      {/* 包み紙のふち（花の下に重なる帯） */}
      <View style={{ position: 'absolute', left: fw * 0.16, top: fw * 0.41, width: fw * 0.68, height: fw * 0.07, borderRadius: fw * 0.035, backgroundColor: '#FFF8F2', borderWidth: 1, borderColor: '#E8C6B4' }} />
      {/* リボン（結び目と2本のたれ） */}
      <View style={{ position: 'absolute', left: fw * 0.44, top: fw * 0.66, width: fw * 0.05, height: fw * 0.16, borderRadius: fw * 0.01, backgroundColor: '#E79AB3', transform: [{ rotate: '18deg' }] }} />
      <View style={{ position: 'absolute', left: fw * 0.51, top: fw * 0.66, width: fw * 0.05, height: fw * 0.16, borderRadius: fw * 0.01, backgroundColor: '#E79AB3', transform: [{ rotate: '-18deg' }] }} />
      <View style={{ position: 'absolute', left: fw * 0.5 - fw * 0.11, top: fw * 0.62, width: fw * 0.22, height: fw * 0.08, borderRadius: fw * 0.04, backgroundColor: '#F1A9BF', borderWidth: 1, borderColor: '#B85A78' }} />
      <View style={{ position: 'absolute', left: fw * 0.5 - fw * 0.035, top: fw * 0.62, width: fw * 0.07, height: fw * 0.08, borderRadius: fw * 0.025, backgroundColor: '#F8C4D3', borderWidth: 1, borderColor: '#B85A78' }} />
    </View>
  );
}

const PETAL_RAIN = Array.from({ length: 14 }, (_, i) => ({ x: ((i * 43) % 97) / 100, y: ((i * 31) % 55) / 100, r: (i * 47) % 180, k: i }));

/** 記念日ガチャのカード1枚（幅 w、高さ w × 1.4）。花束・花びらに「HAPPY ANNIVERSARY」と記念日の名前（年がわかれば◯周年） */
export function AnniversaryCard({ item, oshi, w }: { item: GachaItem; oshi?: GachaOshi; w: number }) {
  const h = w * 1.4;
  const c = oshiMain(oshi);
  const { data } = useStore();
  // 当てたときに残した文字（見る日で変わらない）。前の版のカードは記念日の名前だけ
  const label = annivCardLabel(data.gacha?.annivCardText, data.anniversaries, oshi?.id);
  const pad = w * 0.06;
  const cut = cutoutSource(oshi);
  const name = oshi?.name ?? '水ノ都 龍青';
  const { lines: nameLines, size: nameSize } = bdayNameLayout(name, w);
  const lift = (nameLines.length - 1) * nameSize * 1.3 + (label ? w * 0.05 : 0);
  const look = ANNIV_LOOK;
  return (
    <LinearGradient colors={look.ribbon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: w, height: h, borderRadius: w * 0.05, padding: pad }}>
      <View style={[fill, { margin: pad * 0.3, borderRadius: w * 0.04, borderWidth: 1, borderColor: '#FFFFFFCC', borderStyle: 'dashed' }]} />
      <View style={{ flex: 1, borderRadius: w * 0.03, overflow: 'hidden' }}>
        <LinearGradient colors={look.bg} style={fill} />
        <LinearGradient colors={[`${tone(c, 0.2)}55`, '#00000000']} style={fill} />
        {/* 推し（左上に小さめ。花束を主役に） */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: h * 0.5 - lift * 0.5, alignItems: 'center', justifyContent: 'flex-end' }}>
          {cut ? (
            <Image source={cut} style={{ width: '80%', height: '94%' }} contentFit="contain" contentPosition="bottom" />
          ) : (
            <View style={{ width: w * 0.46, height: w * 0.46, borderRadius: w, overflow: 'hidden', borderWidth: w * 0.012, borderColor: '#FFF4E3', marginBottom: w * 0.02 }}>
              <OshiPhoto oshi={oshi} />
            </View>
          )}
        </View>
        {/* 花びら */}
        {PETAL_RAIN.map((p) => (
          <View key={p.k} style={{ position: 'absolute', left: `${p.x * 92}%`, top: `${p.y * 100}%`, width: w * 0.03, height: w * 0.022, borderRadius: w, backgroundColor: PETALS[p.k % PETALS.length], opacity: 0.85, transform: [{ rotate: `${p.r}deg` }] }} />
        ))}
        {/* 花束 */}
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: h * 0.17 + lift, alignItems: 'center' }}>
          <Bouquet w={w} c={c} />
        </View>
        {/* 止まっていても光る箔とまたたき（SSR以上） */}
        {item.rarity >= 2 ? <LinearGradient pointerEvents="none" colors={['#FFFFFF00', '#FFFFFF40', '#FFFFFF00']} locations={[0.28, 0.42, 0.56]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} /> : null}
        {item.rarity === 3 ? CARD_GLINTS.map((g, i) => <Glint key={i} s={g.s * w} style={{ left: g.x * w * 0.88, top: g.y * h * 0.88 }} />) : null}
        {/* 帯: HAPPY ANNIVERSARY・記念日の名前・推しの名前 */}
        <LinearGradient colors={look.ribbon} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: -2, right: -2, bottom: h * 0.035, paddingVertical: w * 0.02, alignItems: 'center', borderTopWidth: 1, borderBottomWidth: 1, borderColor: look.edge }}>
          <Text style={{ fontFamily: 'MochiyPopOne', fontSize: w * 0.045, color: look.edge, letterSpacing: 1 }} numberOfLines={1}>
            HAPPY ANNIVERSARY
          </Text>
          {label ? (
            <Text style={{ fontFamily: 'MochiyPopOne', fontSize: w * 0.042, color: look.edge }} numberOfLines={1} adjustsFontSizeToFit>
              {label}
            </Text>
          ) : null}
          {nameLines.map((line, i) => (
            <OutlinedText key={i} outline={nameSize * 0.09} outlineColor="#FFFFFF" style={{ fontFamily: 'MochiyPopOne', fontSize: nameSize, lineHeight: nameSize * 1.3, color: look.edge }}>
              {line}
            </OutlinedText>
          ))}
        </LinearGradient>
      </View>
      <View style={{ position: 'absolute', left: pad + w * 0.02, top: pad + w * 0.02 }}>
        <RarityCrest r={item.rarity} size={w * 0.056} />
      </View>
      <Bow w={w} colors={look.ribbon} edge={look.edge} />
    </LinearGradient>
  );
}

const CARD_GLINTS = [
  { x: 0.08, y: 0.18, s: 0.12 },
  { x: 0.82, y: 0.1, s: 0.1 },
  { x: 0.86, y: 0.46, s: 0.14 },
  { x: 0.1, y: 0.56, s: 0.08 },
];
