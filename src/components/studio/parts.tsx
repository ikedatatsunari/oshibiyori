// 「画像を作る」のテンプレートで共通に使う部品。大きさはすべて u()（配置の単位 × 書き出しの倍率）で決める。
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { CutoutSticker, DecoratedPhoto } from '@/components/decor';
import { SoftGlow } from '@/components/gacha/card-frame';
import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { gradientColors, lighten, readableTextColor } from '@/lib/colors';
import { nameInitial } from '@/lib/oshi-photo';
import { fitText, type PhotoView } from '@/lib/studio';
import type { Anniversary, Oshi } from '@/lib/types';

export type G = [string, string, ...string[]];
export const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 選んだフォント（太さの指定を打ち消したもの）。標準なら null */
export type FontStyle = { fontFamily: string; fontWeight: 'normal' } | null;

/** テンプレートに渡すもの一式 */
export type Ctx = {
  /** 配置の単位 → 実際の大きさ */
  u: (n: number) => number;
  w: number;
  h: number;
  oshi: Oshi;
  /** 推し色（2色以上。背景アイテムを選んでも推し色のまま） */
  colors: G;
  /** 背景の上にのせる文字の色 */
  fg: string;
  F: FontStyle;
  view: PhotoView;
  anniversary?: Anniversary;
  today: Date;
  /** 次の記念日までの日数（なければ null） */
  days: number | null;
  /** 表示する日付（記念日がなければ今日） */
  date: Date;
  /** 記念日の日付（なければ空） */
  dateText: string;
  head: string;
  sub: string;
  /** 「誕生日 あと12日」など。記念日がなければ空 */
  count: string;
  /** 背景アイテムを選んでいるか（場面つきのテンプレートは、選んだら場面の代わりに背景を見せる） */
  hasBg: boolean;
  /** 写真のすぐ上に重ねるエフェクト（全面が写真のテンプレートで、文字の前に置く） */
  fx: ReactNode;
};

export const ymd = (d: Date) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

/** 明るい色（文字にすると読みにくい色）は、濃い色に替える */
export function inkOf(c: string, dark = '#2B2233'): string {
  return readableTextColor(c) === '#FFFFFF' ? c : dark;
}

/** 色を暗くする */
export function darken(hex: string, k: number): string {
  const h = hex.replace('#', '').slice(0, 6);
  return '#' + [0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
}

/**
 * 推しの写真を w×h の窓いっぱいに。位置と大きさは「写真」の調整に従う。
 * 写真がなければ切り抜き、それもなければ推し色の地に名前の頭文字
 */
export function Pic({ ctx, w, h, view, style }: { ctx: Pick<Ctx, 'oshi' | 'colors' | 'view' | 'F'>; w: number; h: number; view?: Partial<PhotoView>; style?: StyleProp<ViewStyle> }) {
  const { oshi, colors } = ctx;
  const v = { ...ctx.view, ...view };
  // 写真 → 龍青なら同梱の絵 → 切り抜き → 頭文字
  const src = oshi.photoUri ? { uri: oshi.photoUri } : oshi.id === CHARA.id ? CHARA_IMAGES.ryusei_upper : undefined;
  const box: ViewStyle = { position: 'absolute', width: w * v.zoom, height: h * v.zoom, left: -(v.zoom - 1) * w * (0.5 + v.x / 2), top: -(v.zoom - 1) * h * (0.5 + v.y / 2) };
  const pos = { left: `${50 + v.x * 50}%`, top: `${50 + v.y * 50}%` } as const;
  return (
    <View style={[{ width: w, height: h, overflow: 'hidden', backgroundColor: colors[0] }, style]}>
      {src ? (
        <Image source={src} contentFit="cover" contentPosition={pos} style={box as object} />
      ) : (
        <NoPhoto ctx={ctx} w={w} h={h}>
          {oshi.cutoutUri ? <Image source={{ uri: oshi.cutoutUri }} contentFit="contain" contentPosition="bottom" style={box as object} /> : null}
        </NoPhoto>
      )}
    </View>
  );
}

/** 写真のない推し: 推し色の地に光と頭文字（中身があれば頭文字の代わりに置く） */
function NoPhoto({ ctx, w, h, children }: { ctx: Pick<Ctx, 'colors' | 'oshi' | 'F'>; w: number; h: number; children?: ReactNode }) {
  const m = Math.min(w, h);
  const c = ctx.colors;
  return (
    <>
      <LinearGradient colors={[lighten(c[0], 0.25), c[0], c[c.length - 1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      <SoftGlow color="#FFFFFF" style={{ left: w / 2 - m * 0.75, top: h / 2 - m * 0.95, width: m * 1.5, height: m * 1.5, opacity: 0.55 }} />
      {children ?? (
        <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ position: 'absolute', width: m * 0.72, height: m * 0.72, borderRadius: m, borderWidth: Math.max(1, m * 0.008), borderColor: '#FFFFFF99' }} />
          <Text allowFontScaling={false} style={[{ fontSize: m * 0.42, lineHeight: m * 0.6, fontWeight: '900', color: readableTextColor(c[0]), opacity: 0.92 }, ctx.F]}>{nameInitial(ctx.oshi.name)}</Text>
        </View>
      )}
    </>
  );
}

/** 丸や角丸の写真。白いふち、推し色の細い輪、影。フレームやスタンプを選んでいれば、その飾りつき */
export function Photo({ ctx, size, radius }: { ctx: Ctx; size: number; radius: number }) {
  const { oshi, u, colors } = ctx;
  const round = radius >= size / 2 - 1;
  if (oshi.decor?.frame || oshi.decor?.stickers?.length) {
    return <DecoratedPhoto oshi={oshi} size={size + u(8)} decor={oshi.decor} round={round} photo={(s) => <Pic ctx={ctx} w={s} h={s} />} />;
  }
  const pad = u(5);
  const line = u(1.5);
  const R = radius + pad + line;
  return (
    <View style={{ borderRadius: R, backgroundColor: '#FFFFFF', shadowColor: darken(colors[0], 0.6), shadowOpacity: 0.38, shadowRadius: u(12), shadowOffset: { width: 0, height: u(6) } }}>
      <LinearGradient colors={[lighten(colors[0], 0.3), colors[colors.length - 1], lighten(colors[0], 0.55)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: R, padding: line }}>
        <View style={{ borderRadius: R - line, padding: pad, backgroundColor: '#FFFFFF' }}>
          <Pic ctx={ctx} w={size - line * 2} h={size - line * 2} style={{ borderRadius: radius }} />
        </View>
      </LinearGradient>
    </View>
  );
}

/** 切り抜きがあれば、白いふちつきで立たせる。なければ null */
export function Cutout({ ctx, size, outline }: { ctx: Ctx; size: number; outline?: number }) {
  return ctx.oshi.cutoutUri ? <CutoutSticker uri={ctx.oshi.cutoutUri} size={size} outline={outline ?? ctx.u(3)} /> : null;
}

/**
 * 幅に収まる文字。長いときは小さくし、lines=2 なら2行に分ける。
 * font=false は、テンプレートの飾りの英字など、選んだフォントを使わない文字
 */
export function T({
  ctx,
  children,
  size,
  width,
  color,
  weight = '900',
  lines = 1,
  spacing = 0,
  align = 'center',
  font = true,
  style,
}: {
  ctx: Pick<Ctx, 'F' | 'u'>;
  children: string;
  size: number;
  width: number;
  color: string;
  weight?: TextStyle['fontWeight'];
  lines?: 1 | 2;
  spacing?: number;
  align?: 'left' | 'center' | 'right';
  font?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { u } = ctx;
  const n = Array.from(children).length;
  const f = fitText(children, u(size), Math.max(u(20), u(width) - n * u(spacing)), lines);
  return (
    <>
      {f.lines.map((l, i) => (
        <Text
          key={i}
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[{ width: u(width), color, fontSize: f.size, lineHeight: f.size * 1.36, fontWeight: weight, letterSpacing: u(spacing), textAlign: align }, font ? ctx.F : null, style]}>
          {l}
        </Text>
      ))}
    </>
  );
}

/** 文字の両わきに細い線を引く（見出しの飾り） */
export function RuleText({ ctx, children, size, color, spacing = 2, style }: { ctx: Ctx; children: string; size: number; color: string; spacing?: number; style?: StyleProp<TextStyle> }) {
  const { u } = ctx;
  const line = <View style={{ width: u(22), height: Math.max(1, u(1)), backgroundColor: color, opacity: 0.7 }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(7) }}>
      {line}
      <Text allowFontScaling={false} numberOfLines={1} style={[{ color, fontSize: u(size), lineHeight: u(size * 1.36), letterSpacing: u(spacing), fontWeight: '800' }, ctx.F, style]}>{children}</Text>
      {line}
    </View>
  );
}

/** 無地のグラデーションに奥行きをつける: 上からの光、やわらかい玉、四すみの暗がり */
export function Depth({ ctx, focus = 0.45 }: { ctx: Pick<Ctx, 'w' | 'h' | 'colors'>; focus?: number }) {
  const { w, h, colors } = ctx;
  const m = Math.min(w, h);
  const c = lighten(colors[0], 0.6);
  return (
    <>
      <SoftGlow color="#FFFFFF" style={{ left: w / 2 - m * 0.8, top: h * focus - m * 0.8, width: m * 1.6, height: m * 1.6, opacity: 0.42 }} />
      {([[-0.08, -0.06, 0.5, 0.5], [0.72, -0.1, 0.42, 0.36], [0.66, 0.66, 0.6, 0.4], [-0.16, 0.7, 0.46, 0.34]] as const).map(([x, y, s, o], i) => (
        <SoftGlow key={i} color={c} style={{ left: x * w, top: y * h, width: m * s * 1.4, height: m * s * 1.4, opacity: o }} />
      ))}
      <LinearGradient colors={['#00000000', `${darken(colors[colors.length - 1], 0.6)}30`]} locations={[0.55, 1]} style={fill} />
    </>
  );
}

/** 紙などの質感を重ねる */
export function Texture({ src, opacity = 1 }: { src: number; opacity?: number }) {
  return <Image source={src} contentFit="cover" style={[fill, { opacity }]} />;
}

export const main = (colors: string[]) => gradientColors(colors)[0];
