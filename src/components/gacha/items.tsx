// 推しカードガチャのアイテム描画。推しのグッズは立体の絵（goods-art.tsx）に、推しの写真と推し色を合わせる
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { PixelRatio, Text, View, type TextStyle } from 'react-native';

import { DecoBody } from '@/components/gacha/deco-art';
import { Live3D, useStillLoad } from '@/components/item3d';
import { CardFrame, ItemStage, RarityCrest } from '@/components/gacha/card-frame';
import { GoodsArt } from '@/components/gacha/goods-art';
import { lighten } from '@/lib/colors';
import { CHARA_IMAGES } from '@/lib/chara';
import { nameInitial } from '@/lib/oshi-photo';
import { cropRect, GOODS_PHOTO_SMALL, type OwnPhoto } from '@/lib/goods-photo';
import { GACHA_RARITIES, type GachaItem, type GachaRarity } from '@/lib/gacha/catalog';
import { itemById } from '@/lib/items';
import type { Oshi } from '@/lib/types';

export const GACHA_IMAGES = {
  bg: require('../../../assets/gacha/bg.jpg'),
  cardbg: require('../../../assets/gacha/cardbg.jpg'),
  fabric: require('../../../assets/gacha/fabric.png'),
};

export type GachaOshi = Pick<Oshi, 'id' | 'name' | 'colors' | 'photoUri' | 'cutoutUri'>;
/** グッズに自分で選んだ写真があるときの推し。切り抜きは推しの写真の物なので使わない */
export type GoodsOshi = GachaOshi & { own?: OwnPhoto };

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

/** 推しの写真。写真のない推し（龍青以外）は undefined（ほかの人の写真は出さない。OshiPhoto が色と頭文字のカードにする） */
export function photoSource(oshi?: GachaOshi): ImageSource | number | undefined {
  if (oshi?.photoUri) return { uri: oshi.photoUri };
  if (!oshi || oshi.id === 'ryusei') return CHARA_IMAGES.ryusei_upper;
  return undefined;
}

/** 推しの写真（expo-image を使わない部品にも渡せる形） */
export function photoUri(oshi?: GachaOshi): string | number | undefined {
  const src = photoSource(oshi);
  return typeof src === 'object' ? src.uri : src;
}

/** 推しの写真を枠いっぱいに。写真のない推しは、推しの色と名前の頭文字のカード */
export function OshiPhoto({ oshi, top, size, ratio = 1 }: { oshi?: GoodsOshi; /** 枠の幅÷高さ（自分で選んだ写真の位置を合わせるため） */ ratio?: number; /** たて長の写真は上をそろえる（顔が切れないように） */ top?: boolean; /** 枠の幅がわかっているとき */ size?: number }) {
  const src = photoSource(oshi);
  const loaded = useStillLoad();
  const own = oshi?.own;
  const [gone, setGone] = useState<string | null>(null);
  useEffect(() => {
    if (!src && oshi) loaded?.();
  }, [src, oshi, loaded]);
  // 選んだ写真のファイルが読めないときは、推しの写真で見せる
  if (own && gone !== own.photo.id) {
    const r = cropRect(own.photo.w / own.photo.h, ratio, own.crop);
    const big = !size || size * PixelRatio.get() * own.crop.zoom > GOODS_PHOTO_SMALL;
    const place = { position: 'absolute', left: `${(-r.left / r.w) * 100}%`, top: `${(-r.top / r.h) * 100}%`, width: `${100 / r.w}%`, height: `${100 / r.h}%` } as const;
    return <Image source={{ uri: big ? own.photo.uri : own.photo.small }} style={place} contentFit="fill" onLoad={loaded} onError={() => setGone(own.photo.id)} />;
  }
  if (src || !oshi) return <Image source={src ?? CHARA_IMAGES.ryusei_upper} style={fill} contentFit="cover" contentPosition={top ? 'top center' : 'center'} onLoad={loaded} onError={loaded} />;
  return <NoPhotoCard oshi={oshi} size={size} />;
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
export function cutoutSource(oshi?: GoodsOshi): ImageSource | number | undefined {
  if (oshi?.own) return undefined;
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

/** これより大きいカード（結果や詳しい画面の1枚）だけ、立体の景品を動かす。一覧の小さなカードは止めて軽くする */
const LIVE_CARD = 170;

/**
 * アイテム1つの見た目。bare=true なら台紙なし（祭壇に飾るとき）。
 * w はカードの幅（高さは w × 1.4）。
 */
export function GachaItemView({ item, oshi, w, bare, still, stand }: { item: GachaItem; oshi?: GachaOshi; w: number; bare?: boolean; /** 絵として写し取るとき（立体の景品も動かさない） */ still?: boolean; /** 台の上に立てるとき（下をそろえる） */ stand?: boolean }) {
  const live = !bare && !still && w >= LIVE_CARD;
  // 着せ替えのアイテム（全推し共通）。絵は lib/items.ts のアイテムから描く
  const deco = item.type === 'deco' ? itemById(item.id) : undefined;
  if (deco) {
    const body = <Live3D on={live}><DecoBody deco={deco} oshi={oshi} w={w * (bare ? 1.25 : 1)} tier={item.rarity} /></Live3D>;
    if (bare) return <View style={{ width: w, height: w * CARD_RATIO, alignItems: 'center', justifyContent: 'center' }}>{body}</View>;
    // 額縁と星の紋章にかからないよう少し小さく置く
    return (
      <Backdrop w={w} h={w * CARD_RATIO} r={item.rarity} oshi={oshi}>
        <View style={{ marginTop: w * 0.06 }}>{body}</View>
        <Crest r={item.rarity} w={w} />
      </Backdrop>
    );
  }
  const h = w * CARD_RATIO;
  if (bare) return <GoodsArt item={item} oshi={oshi} w={w} h={h} stand={stand} />;
  // トレカ・お祝いカードは、それ自体に額があるので、額縁なしの展示台に置く
  if (item.type === 'frame' || item.type === 'bday')
    return (
      <View style={{ width: w, height: h, borderRadius: w * 0.05, overflow: 'hidden' }}>
        <ItemStage w={w} h={h} tier={item.rarity} oshiColor={oshiMain(oshi)}>
          <Live3D on={live}><GoodsArt item={item} oshi={oshi} w={w * 0.93} h={h * 0.93} shadow /></Live3D>
        </ItemStage>
      </View>
    );
  return (
    <Backdrop w={w} h={h} r={item.rarity} oshi={oshi}>
      <View style={{ marginTop: w * 0.05 }}><Live3D on={live}><GoodsArt item={item} oshi={oshi} w={w * 0.84} h={w * 1.12} shadow /></Live3D></View>
      <Crest r={item.rarity} w={w} />
    </Backdrop>
  );
}

/** 台紙の左上の星の紋章 */
function Crest({ r, w }: { r: GachaRarity; w: number }) {
  return (
    <View style={{ position: 'absolute', left: w * 0.035, top: w * 0.035 }}>
      <RarityCrest r={r} size={w * 0.068} />
    </View>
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
