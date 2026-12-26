import { LinearGradient } from 'expo-linear-gradient';
import { memo, useMemo, type ComponentRef, type ReactNode, type Ref } from 'react';
import { View } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { countdownLabel, diffDays, nextOccurrence, startOfDay, yearsAt } from '@/lib/dates';
import { itemById } from '@/lib/items';
import { FONTS, PHOTO_VIEW, templateDef, type PhotoView, type TemplateKind } from '@/lib/studio';
import type { Anniversary, Oshi } from '@/lib/types';

import { Scatter } from './decor';
import { ART_BACKGROUNDS, ART_EFFECTS, BackgroundArt, EffectArt } from './decor-art';
import { Glint } from './gacha/card-frame';
import { BASIC, type Layers } from './studio/basic';
import { darken, Depth, fill, ymd, type Ctx } from './studio/parts';
import { PREMIUM } from './studio/premium';

export { FONTS, TEMPLATES, type TemplateKind } from '@/lib/studio';

export type TemplateHandle = ComponentRef<typeof View>;
type Props = {
  kind: TemplateKind;
  oshi: Oshi;
  anniversary?: Anniversary;
  today: Date;
  font?: string;
  /** 配置の1単位の大きさ。書き出すときは大きく、一覧の見本では小さくする（文字も絵も、その大きさで描き直すのでぼけない） */
  k?: number;
  photo?: PhotoView;
  ref?: Ref<TemplateHandle>;
  children?: ReactNode;
};

const BODIES: Partial<Record<TemplateKind, Layers>> = { ...BASIC, ...PREMIUM };

/** テンプレートで選んだフォントの style（自由入力の文字にも使う） */
export function fontStyle(font?: string) {
  const fam = FONTS.find((f) => f.id === font)?.family;
  // 独自フォントは太さ指定があると標準フォントに戻ることがあるので、太さを打ち消す
  return fam ? { fontFamily: fam, fontWeight: 'normal' as const } : null;
}

function headline(a: Anniversary | undefined): string {
  if (a?.milestone) return `${a.milestone.toLocaleString('en-US')} DAYS`;
  switch (a?.kind) {
    case 'birthday':
      return 'HAPPY BIRTHDAY';
    case 'debut':
      return 'HAPPY ANNIVERSARY';
    case 'oshi-start':
      return 'THANK YOU';
    default:
      return 'SPECIAL DAY';
  }
}

function subline(a: Anniversary | undefined, on: Date): string {
  if (!a) return '';
  if (a.milestone) return a.kind === 'oshi-start' ? `${a.title}、ありがとう` : `${a.title}おめでとう`;
  if (!a.repeatYearly || a.noYear) return a.title;
  const n = yearsAt(a.date, on);
  if (n <= 0) return a.title;
  if (a.kind === 'birthday') return `${n}歳のお誕生日おめでとう`;
  if (a.kind === 'oshi-start') return `推して${n}年目`;
  return `${n}周年おめでとう`;
}

/** エフェクトを選んでいないとき（おまかせ）の小さなきらめき */
const SPARKLES: [number, number, number][] = [[0.09, 0.09, 26], [0.9, 0.17, 18], [0.13, 0.78, 15], [0.92, 0.9, 28], [0.05, 0.42, 13], [0.95, 0.55, 14]];

/**
 * 画像のテンプレート。下から順に、地（テンプレートの地・背景アイテム・推し色）→ 写真の後ろのエフェクト → 中身 → 写真の手前のエフェクト。
 * 全面が写真のテンプレート（full）は、エフェクトを中身の側で写真のすぐ上に置く（ctx.fx）
 */
export function TemplateView({ kind, oshi, anniversary, today, font, k = 1, photo = PHOTO_VIEW, ref, children }: Props) {
  const def = templateDef(kind);
  const w = def.size.w * k;
  const h = def.size.h * k;
  const fxId = oshi.decor?.effect;
  const bgId = oshi.decor?.background;
  const bg = bgId && ART_BACKGROUNDS.includes(bgId) ? itemById(bgId) : undefined;
  const own = gradientColors(oshi.colors);
  const next = anniversary ? nextOccurrence(anniversary, today) : null;
  const days = next ? diffDays(startOfDay(today), next) : null;
  const art = !!fxId && ART_EFFECTS.includes(fxId);
  const effect = (layer?: 'back' | 'front') => (art ? <EffectArt id={fxId} animated={false} colors={oshi.colors} layer={layer} focus={def.focus} /> : null);
  const L = BODIES[kind]!;
  const ground = bg && !bg.tint ? gradientColors(bg.colors ?? own) : own;
  const ctx: Ctx = {
    u: (n) => n * k,
    w,
    h,
    oshi,
    colors: own,
    // 暗い絵の上は白、明るい絵の上は濃い文字。選んでいなければ推し色に合わせる
    fg: bg?.dark || (!bg && !!L.base) ? '#FFFFFF' : readableTextColor(ground[0]),
    F: fontStyle(font),
    view: photo,
    anniversary,
    today,
    days,
    date: next ?? today,
    dateText: next ? ymd(next) : '',
    head: headline(anniversary),
    sub: subline(anniversary, next ?? today),
    count: anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : '',
    hasBg: !!bg,
    fx: def.full ? effect() : null,
  };
  const small = def.size.h < 200;
  return (
    <View ref={ref} collapsable={false} style={{ width: w, height: h, overflow: 'hidden', backgroundColor: ground[0] }}>
      {def.full ? null : bg ? (
        <>
          <LinearGradient colors={ground} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          <BackgroundArt id={bgId} colors={oshi.colors} />
          {/* 白い文字が、明るい柄の上でも読めるように上下を少し暗くする */}
          {L.veil ? L.veil(ctx) : ctx.fg === '#FFFFFF' ? <LinearGradient colors={bg.tint ? [`${darken(own[0], 0.5)}66`, `${darken(own[0], 0.5)}1F`, `${darken(own[0], 0.5)}80`] : ['#0A081840', '#0A081800', '#0A08185C']} locations={[0, 0.42, 0.85]} style={fill} /> : null}
        </>
      ) : L.base ? (
        L.base(ctx)
      ) : (
        <>
          <LinearGradient colors={own} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          <Depth ctx={ctx} focus={def.focus} />
        </>
      )}
      {def.full || fxId === 'none' ? null : art ? (
        effect('back')
      ) : fxId ? (
        <Scatter icons={itemById(fxId)?.orn ?? []} size={(small ? 12 : 18) * k} />
      ) : kind === 'film' || kind === 'record' ? null : (
        SPARKLES.map(([x, y, s], i) => <Glint key={i} s={s * k * (small ? 0.8 : 1.2)} style={{ left: x * w - s * k * 0.6, top: y * h - s * k * 0.6 }} />)
      )}
      {L.body(ctx)}
      {def.full ? null : <View pointerEvents="none" style={fill}>{effect('front')}</View>}
      {children}
    </View>
  );
}

/** 一覧の見本（幅 w に合わせて小さく描く） */
export const TemplateThumb = memo(function TemplateThumb({ kind, oshi, w, h, anniversary, today, photo }: { kind: TemplateKind; oshi: Oshi; w: number; h?: number; anniversary?: Anniversary; today?: Date; photo?: PhotoView }) {
  const now = useMemo(() => new Date(), []);
  const { size } = templateDef(kind);
  const k = Math.min(w / size.w, (h ?? Infinity) / size.h);
  return <TemplateView kind={kind} oshi={oshi} anniversary={anniversary} today={today ?? now} k={k} photo={photo} />;
});
