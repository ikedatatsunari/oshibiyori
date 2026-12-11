import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentRef, Ref } from 'react';
import { Text, View } from 'react-native';

import { gradientColors, lighten, readableTextColor } from '@/lib/colors';
import { APP_NAME } from '@/lib/config';
import { countdownLabel, nextOccurrence, diffDays, startOfDay, yearsAt } from '@/lib/dates';
import type { Anniversary, Oshi } from '@/lib/types';

export type TemplateKind = 'celebrate' | 'countdown' | 'wallpaper';

export const TEMPLATES: { kind: TemplateKind; label: string; size: { w: number; h: number } }[] = [
  { kind: 'celebrate', label: 'お祝い', size: { w: 320, h: 320 } },
  { kind: 'countdown', label: 'カウントダウン', size: { w: 320, h: 400 } },
  { kind: 'wallpaper', label: '壁紙', size: { w: 300, h: 650 } },
];

export type TemplateHandle = ComponentRef<typeof View>;
type Props = { kind: TemplateKind; oshi: Oshi; anniversary?: Anniversary; today: Date; ref?: Ref<TemplateHandle> };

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

export function TemplateView({ kind, oshi, anniversary, today, ref }: Props) {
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
      <Sparkles color={kind === 'wallpaper' ? '#FFFFFFAA' : '#FFFFFF'} />

      {kind === 'celebrate' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
          <Text style={{ color: fg, fontSize: 20, fontWeight: '900', letterSpacing: 2 }}>{headline(anniversary)}</Text>
          <Photo oshi={oshi} size={140} radius={70} ring={ring} />
          <Text style={{ color: fg, fontSize: 24, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={{ color: fg, fontSize: 13, fontWeight: '700' }}>{subline(anniversary, next ?? today)}</Text>
          <Text style={{ color: fg, fontSize: 12, opacity: 0.85 }}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'countdown' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 }}>
          <Photo oshi={oshi} size={110} radius={24} ring={ring} />
          <Text style={{ color: fg, fontSize: 16, fontWeight: '800', marginTop: 6 }} numberOfLines={1}>
            {oshi.name}の{anniversary?.title ?? '記念日'}まで
          </Text>
          <Text style={{ color: fg, fontSize: 64, fontWeight: '900', lineHeight: 72 }} numberOfLines={1} adjustsFontSizeToFit>
            {days === null ? '—' : days === 0 ? 'TODAY' : `${days}`}
          </Text>
          <Text style={{ color: fg, fontSize: 15, fontWeight: '800' }}>{days === null ? '' : days === 0 ? 'おめでとう！' : 'DAYS TO GO'}</Text>
          <Text style={{ color: fg, fontSize: 12, opacity: 0.85 }}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'wallpaper' ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 300, gap: 10 }}>
          <Photo oshi={oshi} size={170} radius={85} ring={ring} />
          <Text style={{ color: fg, fontSize: 22, fontWeight: '900' }} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          {anniversary && days !== null ? (
            <Text style={{ color: fg, fontSize: 13, fontWeight: '700' }}>
              {anniversary.title} {countdownLabel(days)}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Text style={{ position: 'absolute', bottom: 8, right: 10, fontSize: 9, color: fg, opacity: 0.7 }}>{APP_NAME}</Text>
    </View>
  );
}
