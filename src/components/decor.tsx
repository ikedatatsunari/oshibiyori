import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { CHARA_IMAGES, type CharaImageName } from '@/lib/chara';
import { ITEM_IMAGES, type ItemImageName } from '@/lib/item-images';
import { FRAME3D_FIT, isFrame3D, isSprite3D, type Frame3DId } from '@/lib/item3d';
import { itemById, itemImage, RARITY, type Item } from '@/lib/items';
import { isStage } from '@/lib/stages';
import { isWidgetSkin } from '@/lib/widget-skin';
import type { Decor, Oshi } from '@/lib/types';

import { DecoTile } from './gacha/deco-art';
import { ART_BACKGROUNDS, ART_EFFECTS, ArtTile, BackgroundArt, EffectArt } from './decor-art';
import { StageThumb } from './home-stage';
import { Loop3D } from './item3d';
import { FRAMES, SPRITES } from './item3d-assets';
import { WidgetCard } from './widget-card';

type G = [string, string, ...string[]];
const g = (c: string[]): G => (c.length >= 2 ? (c as G) : [c[0] ?? '#FFFFFF', c[0] ?? '#FFFFFF']);

/** 3Dアイテム画像 */
export function ItemImg({ name, size, style, tint }: { name?: string; size: number; style?: StyleProp<ViewStyle>; tint?: string }) {
  if (isSprite3D(name)) return <Loop3D asset={SPRITES[name]} size={size} style={style} tint={tint} />;
  const src = name ? (ITEM_IMAGES[name as ItemImageName] ?? CHARA_IMAGES[name as CharaImageName]) : undefined;
  if (!src) return null;
  return <Image source={src} style={[{ width: size, height: size }, style as object]} contentFit="contain" tintColor={tint} />;
}

/** 未獲得アイテムのシルエット色 */
export const SILHOUETTE = '#1B1530';

/** メタリックな色の並びを作る（明→暗→明で立体感） */
function metal(colors: string[]): G {
  if (colors.length >= 3) return [...colors, colors[0]] as unknown as G;
  const a = colors[0] ?? '#FFFFFF';
  const b = colors[1] ?? '#D9D2DE';
  return ['#FFFFFF', a, b, a, '#FFFFFF'];
}

/** 推し写真＋立体フレーム（メタリック枠・内側の溝・ツヤ・影・3D飾り） */
export function FramedPhoto({
  oshi,
  size,
  frameId,
  round = true,
  photo,
}: {
  oshi: Pick<Oshi, 'name' | 'colors' | 'photoUri'>;
  size: number;
  frameId?: string;
  round?: boolean;
  /** 写真の描き方を差しかえる（画像を作るで、位置と大きさを調整した写真を入れる）。渡すのは窓の大きさ */
  photo?: (size: number) => ReactNode;
}) {
  const frame = itemById(frameId) ?? itemById('frame-simple')!;
  const pad = Math.max(5, size * 0.07);
  const radius = round ? size / 2 : size * 0.12;
  const inner = size - pad * 2;
  const fc = gradientColors(oshi.colors);
  if (isFrame3D(frame.id)) return <Frame3D id={frame.id} oshi={oshi} size={size} round={round} photo={photo} />;
  const orn = frame.orn ?? [];
  const ornSize = size * 0.24;
  const spots: ViewStyle[] = [
    { top: -ornSize * 0.35, right: size * 0.02 },
    { bottom: -ornSize * 0.3, left: size * 0.0 },
    { top: size * 0.4, left: -ornSize * 0.45 },
    { top: -ornSize * 0.4, left: size * 0.12 },
  ];
  return (
    <View
      // 影は丸い形のとおりに落とす（角丸と不透明な下地があると、iOSは形どおりの影の輪郭を使う。下地は額縁の金属に隠れる）
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: (frame.colors ?? [])[1]?.slice(0, 7) ?? '#D9D2DE', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: size * 0.06, shadowOffset: { width: 0, height: size * 0.04 } }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${oshi.name}の写真`}>
      <LinearGradient colors={metal(frame.colors ?? ['#FFFFFF'])} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: radius, padding: pad }}>
        {/* 内側の溝 */}
        <View style={{ flex: 1, borderRadius: radius - pad, padding: Math.max(1.5, size * 0.012), backgroundColor: '#0000002E' }}>
          {photo ? (
            <View style={{ flex: 1, borderRadius: radius - pad, overflow: 'hidden' }}>{photo(inner - Math.max(1.5, size * 0.012) * 2)}</View>
          ) : oshi.photoUri ? (
            <Image source={{ uri: oshi.photoUri }} style={{ flex: 1, borderRadius: radius - pad }} contentFit="cover" />
          ) : (
            <LinearGradient colors={fc} style={{ flex: 1, borderRadius: radius - pad, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: readableTextColor(fc[0]), fontSize: inner * 0.4, fontWeight: '800' }}>{oshi.name.slice(0, 1) || '♡'}</Text>
            </LinearGradient>
          )}
        </View>
        {/* 額縁のふちの細い光（写真には膜をかけず、元の色のまま見せる） */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, borderWidth: Math.max(1, size * 0.014), borderTopColor: '#FFFFFFCC', borderLeftColor: '#FFFFFF88', borderRightColor: '#FFFFFF22', borderBottomColor: '#00000022' }}
        />
      </LinearGradient>
      {orn.map((o, i) => (
        <ItemImg key={`${o}${i}`} name={o} size={ornSize} style={[{ position: 'absolute' }, spots[i % spots.length]]} />
      ))}
    </View>
  );
}

/** 立体の額（SSR・UR）。写真を下に敷き、まん中のあいた額の絵を重ねる */
function Frame3D({ id, oshi, size, round, photo }: { id: Frame3DId; oshi: Pick<Oshi, 'name' | 'colors' | 'photoUri'>; size: number; round: boolean; photo?: (size: number) => ReactNode }) {
  const win = size * FRAME3D_FIT.window;
  const art = size * FRAME3D_FIT.art;
  const radius = round ? win / 2 : size * FRAME3D_FIT.corner;
  const fc = gradientColors(oshi.colors);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="image" accessibilityLabel={`${oshi.name}の写真`}>
      <View style={{ width: win, height: win, borderRadius: radius, backgroundColor: FRAMES[id].back, shadowColor: '#000', shadowOpacity: 0.34, shadowRadius: size * 0.06, shadowOffset: { width: 0, height: size * 0.05 } }}>
        <View style={{ width: win, height: win, borderRadius: radius, overflow: 'hidden' }}>
          {photo ? (
            photo(win)
          ) : oshi.photoUri ? (
            <Image source={{ uri: oshi.photoUri }} style={{ flex: 1 }} contentFit="cover" />
          ) : (
            <LinearGradient colors={fc} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: readableTextColor(fc[0]), fontSize: win * 0.4, fontWeight: '800' }}>{oshi.name.slice(0, 1) || '♡'}</Text>
            </LinearGradient>
          )}
          {/* 額の厚みが写真に落とす影 */}
          <View pointerEvents="none" style={{ position: 'absolute', top: -size * 0.03, left: -size * 0.03, right: -size * 0.03, bottom: -size * 0.03, borderRadius: radius + size * 0.03, borderWidth: size * 0.045, borderColor: '#00000026' }} />
        </View>
      </View>
      <Loop3D asset={FRAMES[id][round ? 'round' : 'square']} size={art} min={90} style={{ position: 'absolute', left: (size - art) / 2, top: (size - art) / 2 }} />
    </View>
  );
}

/** 旧API: フレーム＋スタンプ（テンプレート用） */
export function DecoratedPhoto({ oshi, size, decor, round = true, photo }: { oshi: Pick<Oshi, 'name' | 'colors' | 'photoUri'>; size: number; decor?: Decor; round?: boolean; photo?: (size: number) => ReactNode }) {
  const stickers = stickerImages(decor).slice(0, 3);
  const pos: ViewStyle[] = [
    { top: -size * 0.12, right: -size * 0.08 },
    { bottom: -size * 0.08, left: -size * 0.1 },
    { top: -size * 0.1, left: -size * 0.06 },
  ];
  return (
    <View style={{ width: size, height: size }}>
      <FramedPhoto oshi={oshi} size={size} frameId={decor?.frame} round={round} photo={photo} />
      {stickers.map((n, i) => (
        <ItemImg key={`${n}${i}`} name={n} size={size * 0.32} style={[{ position: 'absolute' }, pos[i]]} />
      ))}
    </View>
  );
}

/** 飾りに使っているスタンプ・インテリアの画像名（自由配置があればそちらを優先） */
export function stickerImages(decor?: Decor): string[] {
  const ids = decor?.layers?.length ? decor.layers.filter((l) => l.kind === 'item').map((l) => l.ref) : (decor?.stickers ?? []);
  return ids.map((id) => (isSprite3D(id) ? id : itemById(id)?.img)).filter((x): x is string => !!x);
}

/** 背景アイテム（なければ推しカラー）＋エフェクトを敷く */
export function DecorBackdrop({ colors, decor, style, children }: { colors: string[]; decor?: Decor; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const bg = itemById(decor?.background);
  const fx = itemById(decor?.effect);
  const c = bg?.colors ? gradientColors(bg.colors) : gradientColors(colors);
  // 絵のある背景・エフェクトはその絵で、ないものは3D画像を散らす
  const bgArt = !!bg && hasArt(bg.id, ART_BACKGROUNDS);
  const fxArt = !!fx && hasArt(fx.id, ART_EFFECTS);
  const icons = [...(bgArt ? [] : (bg?.orn ?? [])), ...(fxArt ? [] : (fx?.orn ?? []))];
  return (
    <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ overflow: 'hidden' }, style]}>
      {bgArt ? <BackgroundArt id={bg.id} colors={colors} /> : null}
      <Scatter icons={icons} />
      {fxArt ? <EffectArt id={fx.id} colors={colors} /> : null}
      {children}
    </LinearGradient>
  );
}

function hasArt(id: string, list: readonly string[]) {
  return list.includes(id);
}

const SPOTS = [
  { top: '5%', left: '6%' },
  { top: '10%', right: '8%' },
  { top: '40%', left: '3%' },
  { top: '30%', right: '4%' },
  { bottom: '20%', left: '10%' },
  { bottom: '8%', right: '12%' },
  { bottom: '34%', right: '26%' },
  { top: '18%', left: '38%' },
  { bottom: '3%', left: '44%' },
] as const;

/** 3D画像を散らす */
export function Scatter({ icons, size = 22 }: { icons: string[]; size?: number }) {
  if (!icons.length) return null;
  return (
    <>
      {SPOTS.map((p, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', ...p, opacity: 0.95, transform: [{ rotate: `${(i * 37) % 50 - 25}deg` }] }}>
          <ItemImg name={icons[i % icons.length]} size={size * (i % 3 === 0 ? 1.4 : 0.9)} />
        </View>
      ))}
    </>
  );
}

/** どの種類のアイテムでも見た目を出す */
export function ItemIcon({ item, size, silhouette }: { item: Item; size: number; silhouette?: boolean }) {
  if (silhouette) {
    // 形だけ見せる（何がもらえるか気になるように）
    if (item.type === 'frame') {
      return (
        <View style={{ width: size * 0.9, height: size * 0.9, borderRadius: size, borderWidth: size * 0.09, borderColor: SILHOUETTE }}>
          {(item.orn ?? []).slice(0, 2).map((o, i) => (
            <ItemImg key={i} name={o} size={size * 0.26} tint={SILHOUETTE} style={{ position: 'absolute', ...(i ? { bottom: -size * 0.06, left: -size * 0.06 } : { top: -size * 0.08, right: -size * 0.04 }) }} />
          ))}
        </View>
      );
    }
    if (item.type === 'font') return <Text allowFontScaling={false} style={{ fontSize: size * 0.62, fontWeight: '900', color: SILHOUETTE }}>あ</Text>;
    if (isStage(item.id)) return <StageThumb id={item.id} w={size} tint={SILHOUETTE} />;
    if (item.type === 'background' || item.type === 'room' || item.type === 'template' || item.type === 'widget') {
      return (
        <View style={{ width: size * 0.9, height: size * 0.9, borderRadius: size * 0.2, backgroundColor: SILHOUETTE, alignItems: 'center', justifyContent: 'center' }}>
          <ItemImg name={item.orn?.[0]} size={size * 0.5} tint="#3A3155" />
        </View>
      );
    }
    return <ItemImg name={itemImage(item)} size={size} tint={SILHOUETTE} />;
  }
  if (item.type === 'frame') {
    return <FramedPhoto oshi={{ name: '', colors: ['#FFE3EF', '#FFFFFF'] }} size={size * 0.9} frameId={item.id} />;
  }
  if (item.type === 'background' && hasArt(item.id, ART_BACKGROUNDS)) {
    return <ArtTile id={item.id} kind="background" size={size * 0.9} colors={item.colors} />;
  }
  if (item.type === 'effect' && hasArt(item.id, ART_EFFECTS)) {
    return <ArtTile id={item.id} kind="effect" size={size * 0.9} />;
  }
  if (isStage(item.id)) return <StageThumb id={item.id} w={size} />;
  if (isSprite3D(item.id)) return <ItemImg name={item.id} size={size} />;
  if (isWidgetSkin(item.id)) return <WidgetCard id={item.id} oshi={{ name: '', colors: ['#FFB3D0', '#FFE3EF'] }} width={size * 0.94} />;
  if (item.type === 'template' || item.type === 'font') return <DecoTile item={item} size={size} />;
  if (item.type === 'background' || item.type === 'room') {
    return (
      <LinearGradient colors={g(item.colors ?? ['#FFE3EF'])} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size * 0.9, height: size * 0.9, borderRadius: size * 0.2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#0000000F' }}>
        <ItemImg name={item.orn?.[0]} size={size * 0.5} />
      </LinearGradient>
    );
  }
  return <ItemImg name={itemImage(item)} size={size} />;
}

/** レア度つきのカード（コレクション・受け取り演出用） */
export function RarityCard({ item, size, owned = true, locked }: { item: Item; size: number; owned?: boolean; locked?: string }) {
  const r = RARITY[item.rarity];
  if (!owned) {
    // 未獲得: 暗いカードにシルエット＋レア度だけ光らせる
    return (
      <View style={{ width: size, alignItems: 'center' }}>
        <LinearGradient
          colors={['#4A3F6B', '#241D3B', '#120E22']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: size, height: size * 1.15, borderRadius: size * 0.16, padding: 3, borderWidth: 1.5, borderColor: item.rarity === 'R' ? '#5B5378' : r.glow, shadowColor: r.glow, shadowOpacity: item.rarity === 'R' ? 0 : 0.5, shadowRadius: 8 }}>
          <View style={{ flex: 1, borderRadius: size * 0.14, backgroundColor: '#8B80B533', alignItems: 'center', justifyContent: 'center' }}>
            <ItemIcon item={item} size={size * 0.66} silhouette />
            <Text style={{ position: 'absolute', fontSize: size * 0.3, fontWeight: '900', color: '#FFFFFF2E' }}>？</Text>
          </View>
          <View style={{ position: 'absolute', top: 4, left: 6, backgroundColor: r.glow, borderRadius: 6, paddingHorizontal: 5 }}>
            <Text style={{ color: '#fff', fontSize: Math.max(9, size * 0.12), fontWeight: '900' }}>{r.label}</Text>
          </View>
          {locked ? (
            <View style={{ position: 'absolute', bottom: 5, alignSelf: 'center', backgroundColor: '#000000AA', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}>
              <Text style={{ color: '#FFFFFF', fontSize: Math.max(9, size * 0.11), fontWeight: '800' }}>{locked}</Text>
            </View>
          ) : null}
        </LinearGradient>
      </View>
    );
  }
  const look = CARD_LOOK[item.rarity];
  return (
    <View style={{ width: size, alignItems: 'center', gap: 4 }}>
      <View style={{ width: size, height: size * 1.15, borderRadius: size * 0.16, shadowColor: r.glow, shadowOpacity: item.rarity === 'R' ? 0.18 : 0.5, shadowRadius: item.rarity === 'R' ? 4 : 10, shadowOffset: { width: 0, height: 3 } }}>
        {/* 金属のふち（明→暗→明で立体に） */}
        <LinearGradient colors={look.rim} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: size * 0.16, padding: Math.max(2.5, size * 0.035) }}>
          <View style={{ flex: 1, borderRadius: size * 0.13, overflow: 'hidden', borderWidth: 1, borderColor: '#FFFFFFCC', alignItems: 'center', justifyContent: 'center' }}>
            <LinearGradient colors={look.face} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            <ItemIcon item={item} size={size * 0.72} />
            {/* ツヤ */}
            <LinearGradient
              pointerEvents="none"
              colors={['#FFFFFF99', '#FFFFFF00']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.6, y: 0.5 }}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
          </View>
        </LinearGradient>
        {/* SR以上は角で星が光る */}
        {look.stars.map((p, k) => (
          <Text key={k} allowFontScaling={false} style={{ position: 'absolute', ...p, fontSize: size * (k ? 0.11 : 0.16), color: '#FFFFFF', textShadowColor: r.glow, textShadowRadius: 4 }}>
            ✦
          </Text>
        ))}
        {/* レア度の札 */}
        <LinearGradient
          colors={look.tag}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: 'absolute', top: size * 0.05, left: size * 0.06, borderRadius: 6, paddingHorizontal: 5, borderWidth: 1, borderColor: '#FFFFFFB0' }}>
          <Text style={{ color: '#FFFFFF', fontSize: Math.max(9, size * 0.12), fontWeight: '900', fontStyle: 'italic', textShadowColor: '#00000033', textShadowRadius: 2 }}>{r.label}</Text>
        </LinearGradient>
      </View>
    </View>
  );
}

/** レア度ごとのカードの見た目（ふち・面・札・星） */
const CARD_LOOK: Record<Item['rarity'], { rim: G; face: G; tag: G; stars: ViewStyle[] }> = {
  R: { rim: ['#DBEAFE', '#60A5FA', '#2563EB', '#93C5FD', '#EFF6FF'], face: ['#FFFFFF', '#EAF3FF'], tag: ['#93C5FD', '#2563EB'], stars: [] },
  SR: { rim: ['#FAE8FF', '#C084FC', '#7E22CE', '#E9D5FF', '#FDF4FF'], face: ['#FFFFFF', '#F7EDFF'], tag: ['#D8B4FE', '#7E22CE'], stars: [{ top: -6, right: -2 }] },
  SSR: { rim: ['#FFF6C9', '#F2C75C', '#B8841F', '#FFE9A3', '#D9A23A'], face: ['#FFFFFF', '#FFF6DF'], tag: ['#F2C75C', '#B8841F'], stars: [{ top: -6, right: -2 }] },
  UR: {
    rim: ['#FDE68A', '#F472B6', '#818CF8', '#5EEAD4', '#FDE68A', '#F472B6'],
    face: ['#FFF7E0', '#FFEAF4', '#ECEBFF', '#E6FFF9'],
    tag: ['#FDE68A', '#F59E0B', '#F472B6'],
    stars: [
      { top: -7, right: -3 },
      { bottom: -3, left: -2 },
    ],
  },
};

const OUTLINE_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.7, 0.7],
  [-0.7, 0.7],
  [0.7, -0.7],
  [-0.7, -0.7],
];

/** 切り抜き画像を白フチ＋影のステッカーとして描く */
export function CutoutSticker({ uri, size, outline = 4, shadow = true }: { uri: string; size: number; outline?: number; shadow?: boolean }) {
  return (
    <View style={{ width: size, height: size, shadowColor: '#000', shadowOpacity: shadow ? 0.25 : 0, shadowRadius: 6, shadowOffset: { width: 0, height: 4 } }}>
      {outline > 0
        ? OUTLINE_DIRS.map(([dx, dy], i) => (
            <Image
              key={i}
              source={{ uri }}
              tintColor="#FFFFFF"
              contentFit="contain"
              style={{ position: 'absolute', width: size, height: size, left: dx * outline, top: dy * outline }}
            />
          ))
        : null}
      <Image source={{ uri }} contentFit="contain" style={{ position: 'absolute', width: size, height: size }} />
    </View>
  );
}
