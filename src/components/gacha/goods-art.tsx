// 推しのグッズを、立体の絵と推しの写真を重ねて1つの物に見せる。
// 重ねる順: 後ろの絵 → 推し（写真か切り抜き） → 推し色の部分 → 手前の絵（ふち・飾り・つや） → 文字。
// 動くのは <Live3D> の中だけ。手前の絵をコマで動かし、写真は動かさない
import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Animated, PixelRatio, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

import { GOODS_ASSETS } from '@/components/goods3d-assets';
import { Loop3D, useCycle, useLive3D, useStillLoad } from '@/components/item3d';
import { readableTextColor } from '@/lib/colors';
import { annivCardLabel } from '@/lib/gacha/anniv-label';
import type { GachaItem } from '@/lib/gacha/catalog';
import { bdayNameLayout, graphemes, textUnits } from '@/lib/gacha/text-fit';
import { ownPhoto, type OwnPhoto } from '@/lib/goods-photo';
import { fitGoods, GOODS_VIEW, goodsArtId, goodsShape, inkOn, type Slot } from '@/lib/goods3d';
import { useStore } from '@/lib/store';

import { AURORA, GOLD, NamePlate, oshiMetal, RarityCrest, SILVER, SoftGlow, type Tier } from './card-frame';
import { cutoutSource, oshiMain, OshiPhoto, OutlinedText, ShopTag, tone, type GachaOshi, type GoodsOshi } from './items';

/** own: 選んでいる途中の写真で見せる（null は推しの写真）。渡さなければ、このグッズに選んである写真 */
type Props = { item: GachaItem; oshi?: GachaOshi; own?: OwnPhoto | null };
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const DEFAULT_NAME = '水ノ都 龍青';

/** 止まった絵1枚（写し取る前に、読み終わるのを待ってもらう） */
function Still({ src, style, color, fit = 'fill' }: { src: ImageProps['source']; style: StyleProp<ImageStyle>; color?: string; fit?: 'fill' | 'contain' }) {
  const loaded = useStillLoad();
  return <Image source={src} style={style} contentFit={fit} contentPosition={fit === 'contain' ? 'bottom' : 'center'} tintColor={color} onLoad={loaded} onError={loaded} />;
}

/** w×h の枠の中に、グッズ1つをいっぱいに置く。stand: 下をそろえる */
export function GoodsArt({ item, oshi, own, w, h, stand, shadow }: Props & { w: number; h: number; stand?: boolean; shadow?: boolean }) {
  const { box } = GOODS_ASSETS[goodsArtId(item)];
  const { unit, left, top } = fitGoods(box, w, h, stand);
  const bw = (box[2] - box[0]) * unit;
  const bh = (box[3] - box[1]) * unit;
  return (
    <View style={{ width: w, height: h }}>
      {shadow ? <SoftGlow color="#000000" style={{ left: w / 2 - bw * 0.62, width: bw * 1.24, top: h / 2 - bh * 0.56, height: bh * 1.24, opacity: 0.42 }} /> : null}
      <View style={{ position: 'absolute', left, top }}>
        <GoodsLayers item={item} oshi={oshi} own={own} unit={unit} />
      </View>
    </View>
  );
}

/** 缶バッジの丸い本体だけ（痛バに並べるとき）。d は直径 */
export function Badge({ item, oshi, d }: Props & { d: number }) {
  const coin = goodsShape(goodsArtId(item)).coin ?? 0.5;
  const unit = d / (coin * 2);
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: d * 0.05, shadowOffset: { width: 0, height: d * 0.04 } }}>
      <View style={{ width: d, height: d, borderRadius: d / 2, overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
        <View style={{ position: 'absolute', left: d / 2 - (GOODS_VIEW.w / 2) * unit, top: d / 2 - (GOODS_VIEW.h / 2) * unit }}>
          <GoodsLayers item={item} oshi={oshi} unit={unit} />
        </View>
      </View>
    </View>
  );
}

function GoodsLayers({ item, oshi: base, own: picked, unit: u }: Props & { unit: number }) {
  const { data } = useStore();
  const own = picked === undefined ? ownPhoto(data.gacha, base?.id, item.id) : picked;
  const oshi: GoodsOshi | undefined = own && base ? { ...base, own } : base;
  const id = goodsArtId(item);
  const s = goodsShape(id);
  const a = GOODS_ASSETS[id];
  const back = a.back ?? (s.backOf ? GOODS_ASSETS[s.backOf].back : undefined);
  const backId = s.backOf ?? id;
  const c = oshiMain(oshi);
  const bright = readableTextColor(c) !== '#FFFFFF';
  // 写真の後ろと手前の絵がずれないよう、画面の点にそろえる
  const W = PixelRatio.roundToNearestPixel(GOODS_VIEW.w * u);
  const H = PixelRatio.roundToNearestPixel(GOODS_VIEW.h * u);
  const cut = s.cut || s.die ? cutoutSource(oshi) : undefined;
  const at = (slot: Slot, more = 0): ViewStyle => {
    const w = ('r' in slot ? slot.r * 2 : slot.w) + more * 2;
    const h = ('r' in slot ? slot.r * 2 : slot.h) + more * 2;
    return { position: 'absolute', left: W / 2 + (slot.x - w / 2) * u, top: H / 2 - (slot.y + h / 2) * u, width: w * u, height: h * u, borderRadius: 'r' in slot ? w * u : 0, transform: 'rot' in slot && slot.rot ? [{ rotate: `${-slot.rot}deg` }] : [] };
  };
  const loop = (l: { still: number; loop?: number }, style?: { left: number; top: number }) =>
    l.loop ? <Loop3D asset={{ still: l.still, loop: l.loop, frames: 24, cols: 6, secs: s.secs }} size={W} height={H} style={{ position: 'absolute', left: 0, top: 0, ...style }} /> : <Still src={l.still} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H, ...style }} />;
  const photo = (slot: Slot, children?: ReactNode) => (
    <View style={[at(slot), { overflow: 'hidden', backgroundColor: '#222222' }]}>
      <OshiPhoto oshi={oshi} top size={('r' in slot ? slot.r * 2 : slot.w) * u} ratio={'r' in slot ? 1 : slot.w / slot.h} />
      {children}
    </View>
  );

  let middle: ReactNode;
  if (s.die) {
    // シール: 台紙の上に、推しの形に抜いたシール（切り抜きがなければ丸いシール）
    const d = s.die;
    const box = { width: d.w * u, height: d.h * u };
    const left = W / 2 + (d.x - d.w / 2) * u;
    const top = H / 2 - (d.y + d.h / 2) * u;
    middle = (
      <>
        {back ? loop(back) : null}
        {cut ? (
          <>
            <Still src={cut} fit="contain" color="#000000" style={{ position: 'absolute', left: left + u * 0.006, top: top + u * 0.026, ...box, opacity: 0.22 }} />
            {DIE.map(([x, y], i) => (
              <Still key={i} src={cut} fit="contain" color="#FFFFFF" style={{ position: 'absolute', left: left + x * u * 0.018, top: top + y * u * 0.018, ...box }} />
            ))}
            <Still src={cut} fit="contain" style={{ position: 'absolute', left, top, ...box }} />
          </>
        ) : (
          photo(s.slot)
        )}
      </>
    );
  } else if (back && s.cut && 'w' in s.slot && (cut || s.round)) {
    // カード: 奥の絵の前に、推しの切り抜き（お祝いカードで切り抜きがなければ丸い写真）
    const win = s.slot;
    const place: ImageStyle = { position: 'absolute', left: -win.w * u * 0.01, width: win.w * u * 1.02, bottom: s.cut.bottom * win.h * u, height: s.cut.height * win.h * u };
    middle = (
      <View style={[at(win), { overflow: 'hidden', backgroundColor: c }]}>
        {loop(back, { left: (win.w * u - W) / 2, top: (win.h * u - H) / 2 })}
        {backId === 'card-1' ? <LinearGradient colors={[`${c}00`, `${c}8C`]} locations={[0.2, 1]} style={fill} /> : null}
        {cut ? (
          <>
            <Still src={cut} fit="contain" color="#000000" style={[place, { transform: [{ translateX: u * 0.012 }, { translateY: u * 0.012 }], opacity: 0.28 }]} />
            <Still src={cut} fit="contain" style={place} />
          </>
        ) : s.round ? (
          <View style={{ position: 'absolute', left: (win.w / 2 + s.round.x - s.round.r - 0.016) * u, top: (win.h / 2 - s.round.y - s.round.r - 0.016) * u, width: (s.round.r + 0.016) * 2 * u, height: (s.round.r + 0.016) * 2 * u, borderRadius: u, padding: 0.016 * u, backgroundColor: '#FFEDB8' }}>
            <View style={{ flex: 1, borderRadius: u, overflow: 'hidden' }}>
              <OshiPhoto oshi={oshi} top size={s.round.r * 2 * u} />
            </View>
          </View>
        ) : null}
      </View>
    );
  } else middle = photo(s.slot, item.style === 'sign' ? <Sign name={oshi?.name ?? DEFAULT_NAME} w={('w' in s.slot ? s.slot.w : 1) * u} /> : null);

  return (
    <View pointerEvents="none" style={{ width: W, height: H }}>
      {middle}
      {a.halo ? <Halo src={a.halo} color={c} w={W} h={H} secs={s.secs} /> : null}
      {a.tint ? <Still src={a.tint} color={tone(c, inkOn(id, bright))} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} /> : null}
      {loop(a.over)}
      {item.type === 'frame' ? <CardText item={item} name={oshi?.name ?? DEFAULT_NAME} c={c} u={u} style={at(s.slot)} /> : null}
      {item.type === 'bday' ? <PartyText item={item} oshi={oshi} u={u} plate={s.plate} style={at(s.slot)} /> : null}
      {item.type === 'cheki' ? (
        <Text allowFontScaling={false} numberOfLines={1} style={{ position: 'absolute', left: 0, right: 0, top: H / 2 + 0.455 * u, textAlign: 'center', fontFamily: 'HachiMaruPop', fontSize: 0.064 * u, lineHeight: 0.09 * u, color: item.style === 'foil' ? '#5A3A00' : tone(c, bright ? -0.5 : 0), transform: [{ rotate: '3deg' }] }}>
          {item.text}
        </Text>
      ) : null}
      {item.type === 'sticker' ? (
        <Text allowFontScaling={false} style={{ position: 'absolute', right: W / 2 - 0.4 * u, top: H / 2 - (a.box[1] + 0.085) * u, fontSize: 0.036 * u, color: tone(c, bright ? -0.4 : -0.15), fontWeight: '800', letterSpacing: 0.008 * u }}>OSHI DECO</Text>
      ) : null}
    </View>
  );
}

/** 白いふちを作るために、少しずつずらして重ねる向き */
const DIE = Array.from({ length: 10 }, (_, i) => [Math.cos((i / 10) * Math.PI * 2), Math.sin((i / 10) * Math.PI * 2)] as const);

/** ネオンのにじみ。推し色で、ゆっくり明るくなったり暗くなったりする */
function Halo({ src, color, w, h, secs }: { src: number; color: string; w: number; h: number; secs: number }) {
  const v = useCycle(secs, useLive3D());
  return (
    <Animated.View style={[fill, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.55, 1] }) }]}>
      <Still src={src} color={color} style={{ width: w, height: h }} />
    </Animated.View>
  );
}

/** サイン風チェキのサイン（名前の終わりの2文字と♡） */
function Sign({ name, w }: { name: string; w: number }) {
  const mark = graphemes(name.trim()).slice(-2).join('').trim();
  return (
    <View style={{ position: 'absolute', right: w * 0.05, bottom: w * 0.05, transform: [{ rotate: '-12deg' }] }}>
      <OutlinedText style={{ fontFamily: 'YuseiMagic', fontSize: w * 0.2, color: '#FFE27A' }} outline={w * 0.008} outlineColor="#6A4000">{`${mark}♡`}</OutlinedText>
    </View>
  );
}

const PATTERN_TIER: Record<NonNullable<GachaItem['pattern']>, Tier> = { basic: 0, lace: 1, stars: 2, aurora: 3 };

/** トレカの名前の札と、星の紋章（ショップの物は SHOP の札） */
function CardText({ item, name, c, u, style }: { item: GachaItem; name: string; c: string; u: number; style: ViewStyle }) {
  const tier = PATTERN_TIER[item.pattern ?? 'basic'];
  return (
    <View style={style}>
      <NamePlate w={0.88 * u} tier={tier} name={name} metal={item.tint ?? (tier === 0 ? oshiMetal(c) : tier === 1 ? SILVER : tier === 2 ? GOLD : AURORA)} />
      <View style={{ position: 'absolute', left: 0.03 * u, top: 0.03 * u }}>{item.series === 'shop' ? <ShopTag size={u * 0.062} /> : <RarityCrest r={item.rarity} size={u * 0.066} />}</View>
    </View>
  );
}

/** お祝いカードの札: 誕生日なら日付、記念日なら記念日の名前（年がわかれば◯周年）、そして推しの名前 */
function PartyText({ item, oshi, u, plate, style }: Props & { u: number; plate?: { y: number; h: number }; style: ViewStyle }) {
  const { data } = useStore();
  const anniv = item.text === 'anniversary';
  const birthday = data.anniversaries.find((x) => x.oshiId === oshi?.id && x.kind === 'birthday')?.date;
  const date = birthday && /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? `  ${Number(birthday.slice(5, 7))}.${Number(birthday.slice(8, 10))}` : '';
  // 当てたときに残した文字（見る日で変わらない）。前の版のカードは記念日の名前だけ
  const label = anniv ? annivCardLabel(data.gacha?.annivCardText, data.anniversaries, oshi?.id) : undefined;
  const { lines, size } = bdayNameLayout(oshi?.name ?? DEFAULT_NAME, u * 0.9);
  const text = { color: '#FFF2D1', fontFamily: 'MochiyPopOne', textAlign: 'center' } as const;
  const p = plate ?? { y: -0.57, h: 0.24 };
  return (
    <View style={style}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: (p.y - p.h / 2 + 0.632) * u, height: p.h * u, alignItems: 'center', justifyContent: 'center' }}>
        <Text allowFontScaling={false} numberOfLines={1} style={[text, { fontSize: u * 0.04, lineHeight: u * 0.046, letterSpacing: u * 0.004 }]}>{anniv ? 'HAPPY ANNIVERSARY' : `HAPPY BIRTHDAY${date}`}</Text>
        {label ? <Text allowFontScaling={false} numberOfLines={1} style={[text, { fontSize: Math.min(u * 0.038, (u * 0.78) / Math.max(1, textUnits(label))), lineHeight: u * 0.044 }]}>{label}</Text> : null}
        {lines.map((line, i) => (
          <Text key={i} allowFontScaling={false} numberOfLines={1} style={[text, { fontSize: size, lineHeight: size * (lines.length > 1 ? 1.12 : 1.25) }]}>{line}</Text>
        ))}
      </View>
      <View style={{ position: 'absolute', left: 0.03 * u, top: 0.05 * u }}>
        <RarityCrest r={item.rarity} size={u * 0.056} />
      </View>
    </View>
  );
}
