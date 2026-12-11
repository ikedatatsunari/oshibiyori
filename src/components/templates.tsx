import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentRef, Ref } from 'react';
import { Text, View } from 'react-native';

import { gradientColors, lighten, readableTextColor } from '@/lib/colors';
import { APP_NAME } from '@/lib/config';
import { itemById } from '@/lib/items';
import { DecoratedPhoto, Scatter } from './decor';
import { countdownLabel, nextOccurrence, diffDays, startOfDay, yearsAt } from '@/lib/dates';
import type { Anniversary, Oshi } from '@/lib/types';

export type TemplateKind = 'celebrate' | 'countdown' | 'wallpaper' | 'polaroid' | 'ticket' | 'header';

export const TEMPLATES: { kind: TemplateKind; label: string; size: { w: number; h: number } }[] = [
  { kind: 'celebrate', label: 'お祝い', size: { w: 320, h: 320 } },
  { kind: 'countdown', label: 'カウントダウン', size: { w: 320, h: 400 } },
  { kind: 'wallpaper', label: '壁紙', size: { w: 300, h: 650 } },
  { kind: 'polaroid', label: 'チェキ風', size: { w: 300, h: 370 } },
  { kind: 'ticket', label: 'チケット風', size: { w: 360, h: 180 } },
  { kind: 'header', label: 'Xヘッダー', size: { w: 375, h: 125 } },
];

/** iOS 標準搭載のフォント（ダウンロード不要）。英字専用のものは日本語部分が標準フォントになる */
export const FONTS: { id: string; label: string; family?: string }[] = [
  { id: 'default', label: '標準' },
  { id: 'maru', label: '丸ゴシック', family: 'HiraMaruProN-W4' },
  { id: 'bold', label: '極太', family: 'HiraginoSans-W8' },
  { id: 'mincho', label: '明朝', family: 'HiraMinProN-W6' },
  { id: 'pop', label: 'ポップ（英字）', family: 'ChalkboardSE-Bold' },
  { id: 'script', label: '筆記体（英字）', family: 'SnellRoundhand-Bold' },
  { id: 'elegant', label: 'エレガント（英字）', family: 'Didot-Bold' },
];

export type TemplateHandle = ComponentRef<typeof View>;
type Props = { kind: TemplateKind; oshi: Oshi; anniversary?: Anniversary; today: Date; font?: string; ref?: Ref<TemplateHandle> };

function headline(a: Anniversary | undefined): string {
  if (a?.milestone) return `${a.milestone.toLocaleString('en-US')} DAYS`;
  switch (a?.kind) {
    case 'birthday':
      return 'HAPPY BIRTHDAY';
    case 'debut':
      return 'HAPPY ANNIVERSARY';
    case 'oshi-start':
      return 'THANK YOU FOR';
    default:
      return 'SPECIAL DAY';
  }
}

function subline(a: Anniversary | undefined, on: Date): string {
  if (!a) return '';
  if (a.milestone) return a.kind === 'oshi-start' ? `${a.title}、ありがとう` : `${a.title}おめでとう`;
  if (!a.repeatYearly) return a.title;
  const n = yearsAt(a.date, on);
  if (n <= 0) return a.title;
  if (a.kind === 'birthday') return `${n}歳のお誕生日おめでとう`;
  if (a.kind === 'oshi-start') return `推して${n}年目`;
  return `${n}周年おめでとう`;
}

function Sparkles({ color }: { color: string }) {
  const pos = [
    { top: 14, left: 18, size: 18 },
    { top: 40, right: 26, size: 12 },
    { bottom: 60, left: 30, size: 10 },
    { bottom: 24, right: 20, size: 20 },
    { top: 120, left: 8, size: 9 },
  ];
  return (
    <>
      {pos.map((p, i) => (
        <Text key={i} style={{ position: 'absolute', ...p, fontSize: p.size, color, opacity: 0.9 }}>
          ✦
        </Text>
      ))}
    </>
  );
}

function Photo({ oshi, size, radius, ring }: { oshi: Oshi; size: number; radius: number; ring: string }) {
  // 飾り付けしていればフレーム・スタンプ付きで描く
  if (oshi.decor?.frame || oshi.decor?.stickers?.length) {
    return <DecoratedPhoto oshi={oshi} size={size + 8} decor={oshi.decor} round={radius >= size / 2 - 1} />;
  }
  return (
    <View style={{ width: size + 8, height: size + 8, borderRadius: radius + 4, backgroundColor: ring, padding: 4 }}>
      {oshi.photoUri ? (
        <Image source={{ uri: oshi.photoUri }} style={{ width: size, height: size, borderRadius: radius }} contentFit="cover" />
      ) : (
        <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: '#FFFFFF55', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: size * 0.4, color: '#fff' }}>♡</Text>
        </View>
      )}
    </View>
  );
}

export function TemplateView({ kind, oshi, anniversary, today, font, ref }: Props) {
  const F = font ? { fontFamily: FONTS.find((f) => f.id === font)?.family } : null;
  const fx = itemById(oshi.decor?.effect)?.ornaments ?? [];
  const colors = gradientColors(oshi.colors);
  const fg = readableTextColor(colors[0]);
  const t = TEMPLATES.find((x) => x.kind === kind)!.size;
  const next = anniversary ? nextOccurrence(anniversary, today) : null;
  const days = next ? diffDays(startOfDay(today), next) : null;
  const dateText = next ? `${next.getFullYear()}.${String(next.getMonth() + 1).padStart(2, '0')}.${String(next.getDate()).padStart(2, '0')}` : '';
  const ring = lighten(colors[colors.length - 1], 0.6);

  return (
    <View ref={ref} collapsable={false} style={{ width: t.w, height: t.h, overflow: 'hidden', backgroundColor: colors[0] }}>
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={kind === 'wallpaper' ? { x: 0.3, y: 1 } : { x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      {fx.length ? <Scatter icons={fx} size={kind === 'header' ? 12 : 18} /> : <Sparkles color={kind === 'wallpaper' ? '#FFFFFFAA' : '#FFFFFF'} />}

      {kind === 'celebrate' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
          <Text style={{ ...F, color: fg, fontSize: 20, fontWeight: '900', letterSpacing: 2 }}>{headline(anniversary)}</Text>
          <Photo oshi={oshi} size={140} radius={70} ring={ring} />
          <Text style={{ ...F, color: fg, fontSize: 24, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={{ ...F, color: fg, fontSize: 13, fontWeight: '700' }}>{subline(anniversary, next ?? today)}</Text>
          <Text style={{ ...F, color: fg, fontSize: 12, opacity: 0.85 }}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'countdown' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 }}>
          <Photo oshi={oshi} size={110} radius={24} ring={ring} />
          <Text style={{ ...F, color: fg, fontSize: 16, fontWeight: '800', marginTop: 6 }} numberOfLines={1}>
            {oshi.name}の{anniversary?.title ?? '記念日'}まで
          </Text>
          <Text style={{ ...F, color: fg, fontSize: 64, fontWeight: '900', lineHeight: 72 }} numberOfLines={1} adjustsFontSizeToFit>
            {days === null ? '—' : days === 0 ? 'TODAY' : `${days}`}
          </Text>
          <Text style={{ ...F, color: fg, fontSize: 15, fontWeight: '800' }}>{days === null ? '' : days === 0 ? 'おめでとう！' : 'DAYS TO GO'}</Text>
          <Text style={{ ...F, color: fg, fontSize: 12, opacity: 0.85 }}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'wallpaper' ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 300, gap: 10 }}>
          <Photo oshi={oshi} size={170} radius={85} ring={ring} />
          <Text style={{ ...F, color: fg, fontSize: 22, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          {anniversary && days !== null ? (
            <Text style={{ ...F, color: fg, fontSize: 13, fontWeight: '700' }}>
              {anniversary.title} {countdownLabel(days)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {kind === 'polaroid' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ backgroundColor: '#FFFFFF', padding: 14, paddingBottom: 10, borderRadius: 4, transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, gap: 8 }}>
            {oshi.photoUri ? (
              <Image source={{ uri: oshi.photoUri }} style={{ width: 220, height: 220 }} contentFit="cover" />
            ) : (
              <View style={{ width: 220, height: 220, backgroundColor: colors[0], alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 80, color: fg }}>♡</Text>
              </View>
            )}
            <Text style={{ ...F, color: '#2B2233', fontSize: 18, fontWeight: '800', textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>
              {anniversary ? subline(anniversary, next ?? today) || anniversary.title : oshi.name}
            </Text>
            <Text style={{ ...F, color: '#7A6E85', fontSize: 11, textAlign: 'center' }}>
              {oshi.name} · {dateText || `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}`}
            </Text>
          </View>
          {(oshi.decor?.stickers ?? []).slice(0, 2).map((id, i) => (
            <Text key={id} style={{ position: 'absolute', fontSize: 40, ...(i === 0 ? { top: 18, right: 26 } : { bottom: 22, left: 22 }) }}>
              {itemById(id)?.icon}
            </Text>
          ))}
        </View>
      ) : null}

      {kind === 'ticket' ? (
        <View style={{ flex: 1, flexDirection: 'row', margin: 12, backgroundColor: '#FFFFFFE6', borderRadius: 14, overflow: 'hidden' }}>
          <View style={{ flex: 1, padding: 14, justifyContent: 'space-between' }}>
            <Text style={{ ...F, color: colors[0] === '#FFFFFF' ? '#2B2233' : colors[0], fontSize: 11, fontWeight: '900', letterSpacing: 2 }}>{headline(anniversary)}</Text>
            <Text style={{ ...F, color: '#2B2233', fontSize: 22, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <Text style={{ ...F, color: '#2B2233', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>
              {anniversary?.title ?? 'SPECIAL DAY'}
            </Text>
            <Text style={{ ...F, color: '#7A6E85', fontSize: 11 }}>{dateText}  ADMIT ONE ♡</Text>
          </View>
          <View style={{ width: 1, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: '#D9CCD6', marginVertical: 10 }} />
          <View style={{ width: 110, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Photo oshi={oshi} size={70} radius={35} ring={ring} />
            <Text style={{ ...F, color: '#2B2233', fontSize: 11, fontWeight: '800' }}>{days === null ? '' : days === 0 ? 'TODAY' : `あと${days}日`}</Text>
          </View>
        </View>
      ) : null}

      {kind === 'header' ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 24, gap: 12 }}>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ ...F, color: fg, fontSize: 20, fontWeight: '900' }} numberOfLines={1}>
              {oshi.name}
            </Text>
            <Text style={{ ...F, color: fg, fontSize: 11, fontWeight: '700', opacity: 0.9 }}>
              {anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : '推し活中'}
            </Text>
          </View>
          <Photo oshi={oshi} size={76} radius={38} ring={ring} />
        </View>
      ) : null}

      <Text style={{ position: 'absolute', bottom: 8, right: 10, fontSize: 9, color: fg, opacity: 0.7 }}>{APP_NAME}</Text>
    </View>
  );
}
