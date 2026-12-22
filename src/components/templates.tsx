import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { Text, View } from 'react-native';

import { gradientColors, lighten, readableTextColor } from '@/lib/colors';
import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { APP_NAME } from '@/lib/config';
import { itemById } from '@/lib/items';
import { DecoratedPhoto, ItemImg, Scatter, stickerImages } from './decor';
import { ART_BACKGROUNDS, ART_EFFECTS, BackgroundArt, EffectArt } from './decor-art';
import { countdownLabel, nextOccurrence, diffDays, startOfDay, yearsAt } from '@/lib/dates';
import type { Anniversary, Oshi } from '@/lib/types';

export type TemplateKind =
  | 'celebrate'
  | 'countdown'
  | 'wallpaper'
  | 'polaroid'
  | 'ticket'
  | 'header'
  | 'tcg'
  | 'magazine'
  | 'uchiwa'
  | 'neon'
  | 'film'
  | 'letter'
  | 'story'
  | 'icon'
  | 'bday'
  | 'stage'
  | 'ryusei'
  | 'ryusei-wall';

export const TEMPLATES: { kind: TemplateKind; label: string; size: { w: number; h: number } }[] = [
  { kind: 'celebrate', label: 'お祝い', size: { w: 320, h: 320 } },
  { kind: 'ryusei', label: '💙龍青コラボ', size: { w: 320, h: 400 } },
  { kind: 'ryusei-wall', label: '💙龍青コラボ壁紙', size: { w: 300, h: 650 } },
  { kind: 'countdown', label: 'カウントダウン', size: { w: 320, h: 400 } },
  { kind: 'wallpaper', label: '壁紙', size: { w: 300, h: 650 } },
  { kind: 'polaroid', label: 'チェキ風', size: { w: 300, h: 370 } },
  { kind: 'ticket', label: 'チケット風', size: { w: 360, h: 180 } },
  { kind: 'header', label: 'Xヘッダー', size: { w: 375, h: 125 } },
  { kind: 'tcg', label: 'トレカ風', size: { w: 300, h: 420 } },
  { kind: 'magazine', label: '雑誌の表紙風', size: { w: 300, h: 400 } },
  { kind: 'uchiwa', label: 'うちわ風', size: { w: 340, h: 360 } },
  { kind: 'neon', label: 'ネオン', size: { w: 320, h: 320 } },
  { kind: 'film', label: 'フィルム風', size: { w: 360, h: 210 } },
  { kind: 'letter', label: 'お手紙', size: { w: 320, h: 400 } },
  { kind: 'story', label: 'ストーリー', size: { w: 270, h: 480 } },
  { kind: 'icon', label: 'アイコン', size: { w: 300, h: 300 } },
  { kind: 'bday', label: 'バースデー', size: { w: 320, h: 380 } },
  { kind: 'stage', label: 'ステージ', size: { w: 320, h: 400 } },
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
  { id: 'zenmaru', label: 'ふんわり丸', family: 'ZenMaruGothic' },
  { id: 'mplus', label: 'まるもじ太', family: 'MPLUSRounded' },
  { id: 'dela', label: 'デラゴシック', family: 'DelaGothicOne' },
  { id: 'reggae', label: 'レゲエ', family: 'ReggaeOne' },
  { id: 'rocknroll', label: 'ロックンロール', family: 'RocknRollOne' },
  { id: 'yusei', label: 'マジック手書き', family: 'YuseiMagic' },
  { id: 'hachimaru', label: 'はちまるポップ', family: 'HachiMaruPop' },
  { id: 'dot', label: 'ドット', family: 'DotGothic16' },
  { id: 'mochiy', label: 'もちっとポップ', family: 'MochiyPopOne' },
  { id: 'rampart', label: '立体', family: 'RampartOne' },
];

export type TemplateHandle = ComponentRef<typeof View>;
type Props = { kind: TemplateKind; oshi: Oshi; anniversary?: Anniversary; today: Date; font?: string; ref?: Ref<TemplateHandle>; children?: ReactNode };

/** テンプレートで選んだフォントの style（自由入力の文字にも使う） */
export function fontStyle(font?: string) {
  const fam = FONTS.find((f) => f.id === font)?.family;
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
      return 'THANK YOU FOR';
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

export function TemplateView({ kind, oshi, anniversary, today, font, ref, children }: Props) {
  const fam = FONTS.find((f) => f.id === font)?.family;
  // 独自フォントは太さ指定があると標準フォントに戻ることがあるので、太さを打ち消す
  const F = fam ? { fontFamily: fam, fontWeight: 'normal' as const } : null;
  const fxId = oshi.decor?.effect;
  const fx = itemById(fxId)?.orn ?? [];
  // 背景アイテム（絵のあるもの）を選んでいれば、その色と絵を敷く
  const bgId = oshi.decor?.background;
  const bgArt = !!bgId && (ART_BACKGROUNDS as readonly string[]).includes(bgId);
  const colors = gradientColors(bgArt ? (itemById(bgId)?.colors ?? oshi.colors) : oshi.colors);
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
      {bgArt ? <BackgroundArt id={bgId} /> : null}
      {fxId === 'none' ? null : fxId && (ART_EFFECTS as readonly string[]).includes(fxId) ? (
        <EffectArt id={fxId} animated={false} />
      ) : fx.length ? (
        <Scatter icons={fx} size={kind === 'header' ? 12 : 18} />
      ) : (
        <Sparkles color={kind === 'wallpaper' ? '#FFFFFFAA' : '#FFFFFF'} />
      )}

      {kind === 'celebrate' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 }}>
          <Text style={[{ color: fg, fontSize: 20, fontWeight: '900', letterSpacing: 2 }, F]}>{headline(anniversary)}</Text>
          <Photo oshi={oshi} size={140} radius={70} ring={ring} />
          <Text style={[{ color: fg, fontSize: 24, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={[{ color: fg, fontSize: 13, fontWeight: '700' }, F]}>{subline(anniversary, next ?? today)}</Text>
          <Text style={[{ color: fg, fontSize: 12, opacity: 0.85 }, F]}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'countdown' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 }}>
          <Photo oshi={oshi} size={110} radius={24} ring={ring} />
          <Text style={[{ color: fg, fontSize: 16, fontWeight: '800', marginTop: 6 }, F]} numberOfLines={1}>
            {oshi.name}の{anniversary?.title ?? '記念日'}まで
          </Text>
          <Text style={[{ color: fg, fontSize: 64, fontWeight: '900', lineHeight: 72 }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {days === null ? '—' : days === 0 ? 'TODAY' : `${days}`}
          </Text>
          <Text style={[{ color: fg, fontSize: 15, fontWeight: '800' }, F]}>{days === null ? '' : days === 0 ? 'おめでとう！' : 'DAYS TO GO'}</Text>
          <Text style={[{ color: fg, fontSize: 12, opacity: 0.85 }, F]}>{dateText}</Text>
        </View>
      ) : null}

      {kind === 'wallpaper' ? (
        <View style={{ flex: 1, alignItems: 'center', paddingTop: 300, gap: 10 }}>
          <Photo oshi={oshi} size={170} radius={85} ring={ring} />
          <Text style={[{ color: fg, fontSize: 22, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          {anniversary && days !== null ? (
            <Text style={[{ color: fg, fontSize: 13, fontWeight: '700' }, F]}>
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
            <Text style={[{ color: '#2B2233', fontSize: 18, fontWeight: '800', textAlign: 'center' }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {anniversary ? subline(anniversary, next ?? today) || anniversary.title : oshi.name}
            </Text>
            <Text style={[{ color: '#7A6E85', fontSize: 11, textAlign: 'center' }, F]}>
              {oshi.name} · {dateText || `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}`}
            </Text>
          </View>
          {stickerImages(oshi.decor).slice(0, 2).map((n, i) => (
            <ItemImg key={n + i} name={n} size={56} style={{ position: 'absolute', ...(i === 0 ? { top: 14, right: 20 } : { bottom: 18, left: 18 }) }} />
          ))}
        </View>
      ) : null}

      {kind === 'ticket' ? (
        <View style={{ flex: 1, flexDirection: 'row', margin: 12, backgroundColor: '#FFFFFFE6', borderRadius: 14, overflow: 'hidden' }}>
          <View style={{ flex: 1, padding: 14, justifyContent: 'space-between' }}>
            <Text style={[{ color: colors[0] === '#FFFFFF' ? '#2B2233' : colors[0], fontSize: 11, fontWeight: '900', letterSpacing: 2 }, F]}>{headline(anniversary)}</Text>
            <Text style={[{ color: '#2B2233', fontSize: 22, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <Text style={[{ color: '#2B2233', fontSize: 12, fontWeight: '700' }, F]} numberOfLines={1}>
              {anniversary?.title ?? 'SPECIAL DAY'}
            </Text>
            <Text style={[{ color: '#7A6E85', fontSize: 11 }, F]}>{dateText}  ADMIT ONE ♡</Text>
          </View>
          <View style={{ width: 1, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: '#D9CCD6', marginVertical: 10 }} />
          <View style={{ width: 110, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Photo oshi={oshi} size={70} radius={35} ring={ring} />
            <Text style={[{ color: '#2B2233', fontSize: 11, fontWeight: '800' }, F]}>{days === null ? '' : days === 0 ? 'TODAY' : `あと${days}日`}</Text>
          </View>
        </View>
      ) : null}

      {kind === 'header' ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 24, gap: 12 }}>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[{ color: fg, fontSize: 20, fontWeight: '900' }, F]} numberOfLines={1}>
              {oshi.name}
            </Text>
            <Text style={[{ color: fg, fontSize: 11, fontWeight: '700', opacity: 0.9 }, F]}>
              {anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : '推し活中'}
            </Text>
          </View>
          <Photo oshi={oshi} size={76} radius={38} ring={ring} />
        </View>
      ) : null}

      {kind === 'tcg' ? (
        <View style={{ flex: 1, padding: 12 }}>
          <LinearGradient colors={['#FDE68A', '#F472B6', '#818CF8', '#5EEAD4']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: 18, padding: 6 }}>
            <View style={{ flex: 1, borderRadius: 13, backgroundColor: '#FFFFFFF0', overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10 }}>
                <Text style={[{ color: '#2B2233', fontSize: 18, fontWeight: '900' }, F]} numberOfLines={1}>
                  {oshi.name}
                </Text>
                <Text style={[{ color: '#F59E0B', fontSize: 14, fontWeight: '900' }, F]}>SSR</Text>
              </View>
              <View style={{ margin: 10, borderRadius: 10, overflow: 'hidden', height: 220, backgroundColor: colors[0] }}>
                {oshi.photoUri ? <Image source={{ uri: oshi.photoUri }} style={{ flex: 1 }} contentFit="cover" /> : <Text style={{ fontSize: 90, color: fg, textAlign: 'center', marginTop: 50 }}>♡</Text>}
                <LinearGradient colors={['#FFFFFF66', '#FFFFFF00', '#FFFFFF44']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
              </View>
              <View style={{ paddingHorizontal: 12, gap: 4 }}>
                <Text style={[{ color: '#2B2233', fontSize: 13, fontWeight: '800' }, F]} numberOfLines={1}>
                  ★ {anniversary ? subline(anniversary, next ?? today) || anniversary.title : '最推し'}
                </Text>
                <Text style={[{ color: '#7A6E85', fontSize: 11 }, F]} numberOfLines={2}>
                  {dateText ? `${dateText} · ` : ''}推しへの愛 ∞ / 尊さ MAX
                </Text>
              </View>
              <View style={{ position: 'absolute', bottom: 8, left: 12, flexDirection: 'row', gap: 4 }}>
                {oshi.colors.slice(0, 5).map((c, i) => (
                  <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c, borderWidth: 1, borderColor: '#0002' }} />
                ))}
              </View>
            </View>
          </LinearGradient>
        </View>
      ) : null}

      {kind === 'magazine' ? (
        <View style={{ flex: 1 }}>
          {oshi.photoUri ? <Image source={{ uri: oshi.photoUri }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          <LinearGradient colors={['#00000000', '#00000099']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 180 }} />
          <Text style={[{ color: '#FFFFFF', fontSize: 52, fontWeight: '900', letterSpacing: -1, paddingHorizontal: 14, paddingTop: 10, textShadowColor: '#0006', textShadowRadius: 6 }, F]} numberOfLines={1} adjustsFontSizeToFit>
            OSHI
          </Text>
          <Text style={[{ color: '#FFFFFF', fontSize: 11, fontWeight: '700', paddingHorizontal: 16 }, F]}>{dateText || `${today.getFullYear()}.${today.getMonth() + 1}`} SPECIAL ISSUE</Text>
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 18, gap: 4 }}>
            <Text style={[{ color: '#FFE066', fontSize: 13, fontWeight: '900' }, F]}>大特集</Text>
            <Text style={[{ color: '#FFFFFF', fontSize: 26, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <Text style={[{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }, F]} numberOfLines={1}>
              {anniversary ? `${anniversary.title}${days !== null ? ` ${countdownLabel(days)}` : ''}` : '推しのすべて、全部見せます'}
            </Text>
          </View>
        </View>
      ) : null}

      {kind === 'uchiwa' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 300, height: 300, borderRadius: 150, backgroundColor: '#FFFFFF', borderWidth: 8, borderColor: colors[colors.length - 1], alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <Text style={[{ color: colors[0] === '#F7F7F7' ? '#2B2233' : colors[0], fontSize: 60, fontWeight: '900', textShadowColor: '#0003', textShadowRadius: 2, textShadowOffset: { width: 2, height: 2 } }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {anniversary?.kind === 'birthday' ? 'おめでと' : 'こっちみて'}
            </Text>
            <Text style={[{ color: '#2B2233', fontSize: 34, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <Text style={[{ color: colors[0] === '#F7F7F7' ? '#2B2233' : colors[0], fontSize: 30, fontWeight: '900' }, F]}>{anniversary?.kind === 'birthday' ? '🎂' : 'ピースして'}</Text>
          </View>
          <View style={{ width: 26, height: 40, backgroundColor: '#E8D9C4', borderRadius: 6, marginTop: -6 }} />
        </View>
      ) : null}

      {kind === 'neon' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0B0B14', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <View style={{ borderRadius: 999, padding: 4, borderWidth: 3, borderColor: colors[0], shadowColor: colors[0], shadowOpacity: 1, shadowRadius: 16 }}>
            {oshi.photoUri ? <Image source={{ uri: oshi.photoUri }} style={{ width: 130, height: 130, borderRadius: 65 }} contentFit="cover" /> : <View style={{ width: 130, height: 130 }} />}
          </View>
          <Text style={[{ color: '#FFFFFF', fontSize: 30, fontWeight: '900', textShadowColor: colors[0], textShadowRadius: 14 }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={[{ color: lighten(colors[colors.length - 1], 0.3), fontSize: 14, fontWeight: '800', textShadowColor: colors[colors.length - 1], textShadowRadius: 10 }, F]}>
            {anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : 'LOVE FOREVER'}
          </Text>
        </View>
      ) : null}

      {kind === 'film' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#1A1A1A', justifyContent: 'center' }}>
          {[0, 1].map((row) => (
            <View key={row} style={{ position: 'absolute', left: 0, right: 0, [row ? 'bottom' : 'top']: 8, flexDirection: 'row', justifyContent: 'space-around' }}>
              {Array.from({ length: 14 }, (_, i) => (
                <View key={i} style={{ width: 12, height: 9, borderRadius: 2, backgroundColor: '#EEE' }} />
              ))}
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12 }}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ flex: 1, height: 130, backgroundColor: colors[i % colors.length], overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {i === 1 || !oshi.photoUri ? (
                  oshi.photoUri ? <Image source={{ uri: oshi.photoUri }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Text style={{ color: fg, fontSize: 40 }}>♡</Text>
                ) : (
                  <Text style={[{ color: readableTextColor(colors[i % colors.length]), fontSize: 15, fontWeight: '900', textAlign: 'center', padding: 6 }, F]} numberOfLines={3} adjustsFontSizeToFit>
                    {i === 0 ? oshi.name : (anniversary?.title ?? dateText ?? '♡')}
                  </Text>
                )}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {kind === 'letter' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFDF7', padding: 24, gap: 10 }}>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 10, backgroundColor: colors[0] }} />
          <Text style={[{ color: '#5B4A3A', fontSize: 20, fontWeight: '800', marginTop: 10 }, F]}>{oshi.name}へ</Text>
          {Array.from({ length: 6 }, (_, i) => (
            <View key={i} style={{ height: 1, backgroundColor: '#E9DFCF', marginTop: 24 }} />
          ))}
          <View style={{ position: 'absolute', top: 76, left: 24, right: 24, gap: 9 }}>
            <Text style={[{ color: '#5B4A3A', fontSize: 15, lineHeight: 25 }, F]}>
              {anniversary ? `${subline(anniversary, next ?? today) || anniversary.title}。` : ''}いつも元気と笑顔をありがとう。出会えて本当に幸せです。これからもずっと応援しています！
            </Text>
          </View>
          <View style={{ position: 'absolute', right: 22, bottom: 30, alignItems: 'flex-end', gap: 6 }}>
            <Photo oshi={oshi} size={74} radius={37} ring={ring} />
            <Text style={[{ color: '#8A7A68', fontSize: 11 }, F]}>{dateText || `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}`}</Text>
          </View>
        </View>
      ) : null}

      {kind === 'story' ? (
        <View style={{ flex: 1 }}>
          {oshi.photoUri ? <Image source={{ uri: oshi.photoUri }} style={{ position: 'absolute', top: 70, left: 20, right: 20, height: 250, borderRadius: 20 }} contentFit="cover" /> : null}
          <Text style={[{ color: fg, fontSize: 13, fontWeight: '800', textAlign: 'center', marginTop: 30 }, F]}>{dateText}</Text>
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 60, alignItems: 'center', gap: 8 }}>
            <Text style={[{ color: fg, fontSize: 30, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 }}>
              <Text style={[{ color: '#2B2233', fontSize: 15, fontWeight: '900' }, F]}>{anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : '今日も推しが尊い'}</Text>
            </View>
          </View>
        </View>
      ) : null}

      {kind === 'icon' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Photo oshi={oshi} size={220} radius={110} ring={ring} />
          <View style={{ position: 'absolute', bottom: 22, backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4, borderWidth: 2, borderColor: colors[0] }}>
            <Text style={[{ color: '#2B2233', fontSize: 14, fontWeight: '900' }, F]} numberOfLines={1}>
              {oshi.name}推し
            </Text>
          </View>
        </View>
      ) : null}

      {kind === 'bday' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Text style={[{ color: fg, fontSize: 28, fontWeight: '900', letterSpacing: 1 }, F]}>Happy Birthday</Text>
          <Photo oshi={oshi} size={150} radius={75} ring={ring} />
          <Text style={[{ color: fg, fontSize: 22, fontWeight: '900' }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={[{ color: fg, fontSize: 12, fontWeight: '700' }, F]}>{anniversary?.kind === 'birthday' ? subline(anniversary, next ?? today) : dateText}</Text>
          <ItemImg name="birthday_cake" size={74} style={{ position: 'absolute', bottom: 10, left: 12 }} />
          <ItemImg name="balloon" size={66} style={{ position: 'absolute', top: 14, right: 10 }} />
          <ItemImg name="wrapped_gift" size={56} style={{ position: 'absolute', bottom: 14, right: 16 }} />
        </View>
      ) : null}

      {kind === 'stage' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0E0B1E', alignItems: 'center' }}>
          <LinearGradient colors={[lighten(colors[0], 0.3) + 'CC', '#0E0B1E00']} style={{ position: 'absolute', top: 0, width: 220, height: 340, borderBottomLeftRadius: 110, borderBottomRightRadius: 110 }} />
          <View style={{ marginTop: 70 }}>
            <Photo oshi={oshi} size={150} radius={75} ring={ring} />
          </View>
          <Text style={[{ color: '#FFFFFF', fontSize: 26, fontWeight: '900', marginTop: 12 }, F]} numberOfLines={1} adjustsFontSizeToFit>
            {oshi.name}
          </Text>
          <Text style={[{ color: lighten(colors[0], 0.4), fontSize: 13, fontWeight: '800' }, F]}>{anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : 'ON STAGE'}</Text>
          <ItemImg name="microphone" size={64} style={{ position: 'absolute', bottom: 18, left: 18, transform: [{ rotate: '-20deg' }] }} />
          <ItemImg name="sparkles" size={52} style={{ position: 'absolute', top: 18, right: 18 }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 26, backgroundColor: '#2A2347' }} />
        </View>
      ) : null}

      {kind === 'ryusei' || kind === 'ryusei-wall' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <LinearGradient colors={CHARA.theme.bg as [string, string, ...string[]]} start={{ x: 0.6, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          {/* グリッド */}
          {Array.from({ length: 12 }, (_, i) => (
            <View key={`v${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: i * 30, width: 1, backgroundColor: '#1E9BFF14' }} />
          ))}
          {Array.from({ length: 24 }, (_, i) => (
            <View key={`h${i}`} style={{ position: 'absolute', left: 0, right: 0, top: i * 30, height: 1, backgroundColor: '#1E9BFF14' }} />
          ))}
          {/* 発光リング */}
          <View
            style={{
              position: 'absolute',
              left: kind === 'ryusei' ? 70 : 40,
              top: kind === 'ryusei' ? 40 : 150,
              width: kind === 'ryusei' ? 230 : 220,
              height: kind === 'ryusei' ? 230 : 220,
              borderRadius: 120,
              borderWidth: 4,
              borderColor: CHARA.theme.glow,
              shadowColor: CHARA.color,
              shadowOpacity: 1,
              shadowRadius: 18,
            }}
          />
          {/* あなたの推し */}
          <View style={{ position: 'absolute', left: kind === 'ryusei' ? 120 : 75, top: kind === 'ryusei' ? 80 : 185 }}>
            <Photo oshi={oshi} size={kind === 'ryusei' ? 150 : 150} radius={75} ring={CHARA.theme.glow} />
          </View>
          {/* 龍青 */}
          <Image source={CHARA_IMAGES.ryusei_chibi} style={{ position: 'absolute', left: kind === 'ryusei' ? 6 : 150, top: kind === 'ryusei' ? 150 : 330, width: 120, height: 182 }} contentFit="contain" />
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: kind === 'ryusei' ? 18 : 70, alignItems: kind === 'ryusei' ? 'flex-end' : 'center', gap: 4 }}>
            <Text style={[{ color: '#FFFFFF', fontSize: 24, fontWeight: '900', textShadowColor: CHARA.color, textShadowRadius: 12 }, F]} numberOfLines={1} adjustsFontSizeToFit>
              {oshi.name}
            </Text>
            <Text style={[{ color: CHARA.theme.text, fontSize: 13, fontWeight: '800', textShadowColor: CHARA.color, textShadowRadius: 8 }, F]} numberOfLines={1}>
              {anniversary && days !== null ? `${anniversary.title} ${countdownLabel(days)}` : CHARA.catch}
            </Text>
            <Text style={[{ color: '#7FCAFF', fontSize: 9, letterSpacing: 3 }, F]}>with {CHARA.shortName}</Text>
          </View>
        </View>
      ) : null}

      <Text style={{ position: 'absolute', bottom: 8, right: 10, fontSize: 9, color: fg, opacity: 0.7 }}>{APP_NAME}</Text>
      {children}
    </View>
  );
}
