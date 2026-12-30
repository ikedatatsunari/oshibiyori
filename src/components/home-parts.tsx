import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { CHARA } from '@/lib/chara';
import { gradientColors, lighten, readableTextColor } from '@/lib/colors';
import { countdownLabel, dayCountSince, formatJP, type UpcomingItem } from '@/lib/dates';
import { itemArt, itemById } from '@/lib/items';
import { isStage } from '@/lib/stages';
import { T } from '@/lib/theme';
import type { HomeTheme, Oshi } from '@/lib/types';

import { CutoutSticker, FramedPhoto, ItemImg } from './decor';
import { useReduceMotion } from './decor-art';
import { SoftGlow } from './gacha/card-frame';
import { GlossBand, HOME_ART, HomePanel, HomeWindow, RIM, STAND_Y } from './home-look';
import { StageArt } from './home-stage';

type G = [string, string, ...string[]];

function baseColors(theme: HomeTheme | undefined, oshi?: Oshi): { bg: G; text: string; card: string; sub: string } {
  // 背景アイテムを敷くとき: 暗い絵（星空）は白い文字、明るい絵は濃い文字
  if (theme?.bgItem) {
    const it = itemById(theme.bgItem);
    if (it?.type === 'background') {
      const c = gradientColors(it.tint ? (oshi?.colors ?? [T.accent]) : (it.colors ?? ['#FFE3EF']));
      return it.dark ? { bg: c, text: '#FFFFFF', card: '#FFFFFF1A', sub: '#D8D0F0' } : { bg: c, text: T.text, card: '#FFFFFFE6', sub: T.sub };
    }
  }
  switch (theme?.bg) {
    case 'pastel': {
      const b = oshi?.colors[0] ?? T.accent;
      return { bg: [lighten(b, 0.82), '#FFFFFF', lighten(oshi?.colors[1] ?? b, 0.85)], text: T.text, card: '#FFFFFFE6', sub: T.sub };
    }
    case 'night':
      return { bg: ['#1B1630', '#2A2147', '#120E22'], text: '#FFFFFF', card: '#FFFFFF14', sub: '#C9C0E0' };
    case 'ryusei':
      return { bg: CHARA.theme.bg as G, text: '#FFFFFF', card: '#0A1633CC', sub: CHARA.theme.text };
    default: {
      const c = gradientColors(oshi?.colors ?? [T.accent]);
      return { bg: [lighten(c[0], 0.55), lighten(c[c.length - 1], 0.8), '#FFF7FB'], text: T.text, card: '#FFFFFFE6', sub: T.sub };
    }
  }
}

/** ホームの背景色と、背景にじかにのせる文字の色。ライブの光は会場を暗くするので、文字は白 */
export function themeColors(theme: HomeTheme | undefined, oshi?: Oshi) {
  const c = baseColors(theme, oshi);
  return theme?.fxItem === 'fx-live' && c.text !== '#FFFFFF' ? { ...c, text: '#FFFFFF', sub: '#E4DDF2' } : c;
}

/** ホームに置けるスタンプの数 */
export const MAX_HOME_STICKERS = 4;
/** スタンプの場所。x は幅に対する左から、y は窓の高さに対する下から、s は幅に対する大きさ、r は傾き */
const STICKER_SPOTS = [
  { x: 0.02, y: 0.78, s: 0.15, r: -14 },
  { x: 0.83, y: 0.8, s: 0.14, r: 12 },
  { x: 0.07, y: 0.38, s: 0.17, r: -10 },
  { x: 0.77, y: 0.36, s: 0.16, r: 14 },
] as const;

/** 窓から推しが飛び出すヒーロー */
export function OshiHero({ oshi, onPressCutout, onPressEdit, font, stickers, stageItem }: { oshi: Oshi; onPressCutout: () => void; onPressEdit: () => void; font?: TextStyle | null; stickers?: string[]; /** 着せ替えのステージ。なければ、はじめからの白い出窓 */ stageItem?: string }) {
  const { width } = useWindowDimensions();
  const w = width - 32;
  const winH = w * 0.78;
  const c = gradientColors(oshi.colors);
  const stage = isStage(stageItem) ? stageItem : undefined;
  const hero = oshi.heroUri; // 「画像を作る」で作ってホームに設定した画像
  const cut = hero ? undefined : oshi.cutoutUri;
  const pop = cut ? w * 0.34 : 0; // 窓の上に飛び出す高さ
  const feet = (w / 2) * STAND_Y;
  // 台に落ちる、推しの影
  const shadow = cut ? <SoftGlow color="#1A1030" style={{ left: w * 0.27, width: w * 0.46, bottom: feet - w * 0.035, height: w * 0.085, opacity: 0.75 }} /> : null;
  const framed =
    hero || cut ? null : (
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: winH, alignItems: 'center', justifyContent: 'center' }}>
        <FramedPhoto oshi={oshi} size={winH * 0.62} frameId={oshi.decor?.frame} />
      </View>
    );
  // きせかえで選んだスタンプ（推しの後ろ）と、飛び出す推し
  const standing = (
    <>
      {stickers?.slice(0, MAX_HOME_STICKERS).map((id, i) => (
        <ItemImg key={id} name={itemArt(id)} size={w * STICKER_SPOTS[i].s} style={{ position: 'absolute', left: w * STICKER_SPOTS[i].x, bottom: winH * STICKER_SPOTS[i].y, transform: [{ rotate: `${STICKER_SPOTS[i].r}deg` }] }} />
      ))}
      {cut ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: feet, height: winH + pop - feet, alignItems: 'center', justifyContent: 'flex-end' }}>
          {/* ステージの飾りが見えるよう、少しだけ小さく立たせる */}
          <CutoutSticker uri={cut} size={(winH + pop - feet) * (stage ? 0.88 : 1)} outline={5} />
        </View>
      ) : null}
    </>
  );
  return (
    <View style={{ width: w, height: winH + pop, alignSelf: 'center' }}>
      {stage ? (
        <View style={{ position: 'absolute', left: -w * 0.05, bottom: -w * 0.03 }}>
          <StageArt key={stage} id={stage} w={w * 1.1}>
            <View style={{ position: 'absolute', left: w * 0.05, bottom: w * 0.03, width: w, height: winH + pop }}>
              {shadow}
              {hero ? <HeroPanel uri={hero} label={`${oshi.name}のホーム画像`} maxW={w * 0.66} maxH={winH * 0.86} bottom={feet} /> : framed}
              {standing}
            </View>
          </StageArt>
        </View>
      ) : (
        <>
          <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
            <HomeWindow w={w} h={winH} colors={oshi.colors} hero={hero} heroLabel={`${oshi.name}のホーム画像`}>
              {stickers?.length || hero ? null : (
                <>
                  <ItemImg name="sparkles" size={44} style={{ position: 'absolute', top: '22%', left: '14%', opacity: 0.9 }} />
                  <ItemImg name="glowing_star" size={30} style={{ position: 'absolute', top: '38%', right: '12%', opacity: 0.9 }} />
                </>
              )}
              {framed}
              {shadow}
            </HomeWindow>
          </View>
          {standing}
        </>
      )}
      {hero || cut ? null : (
        <Pressable accessibilityRole="button" onPress={onPressCutout} style={{ position: 'absolute', left: 12, bottom: 14, backgroundColor: '#FFFBF5', borderRadius: 999, borderWidth: 1.4, borderColor: '#D9B062', paddingHorizontal: 12, paddingVertical: 7 }}>
          <Text style={[{ color: '#D92B78', fontWeight: '800', fontSize: 12 }, font]}>✂︎ 切り抜いて飛び出させる</Text>
        </Pressable>
      )}
      {/* 写真の右下に「編集」 */}
      <Pressable accessibilityRole="button" accessibilityLabel="推しの写真を編集" hitSlop={8} onPress={onPressEdit} style={{ position: 'absolute', right: 12, bottom: 14, borderRadius: 999, borderWidth: 1.4, borderColor: '#F3D489', overflow: 'hidden' }}>
        <GlossBand colors={[deep(c[0]), deep(c[0], 0.4)]} style={{ paddingHorizontal: 12, paddingVertical: 7 }}>
          <Text style={[{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }, font]}>✎ 編集</Text>
        </GlossBand>
      </Pressable>
    </View>
  );
}

/** 「画像を作る」で作った画像を、ステージの上に金の額で立てる（切り取らず、全部見せる） */
function HeroPanel({ uri, label, maxW, maxH, bottom }: { uri: string; label: string; maxW: number; maxH: number; bottom: number }) {
  const [ratio, setRatio] = useState(3 / 4);
  const h = Math.min(maxH, maxW / ratio);
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom, alignItems: 'center' }}>
      <View style={{ shadowColor: '#0A0828', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, borderRadius: 14, backgroundColor: RIM[1] }}>
        <LinearGradient colors={RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 14, padding: 4 }}>
          <Image source={{ uri }} contentFit="cover" accessibilityLabel={label} onLoad={(e) => e.source.height > 0 && setRatio(e.source.width / e.source.height)} style={{ width: h * ratio, height: h, borderRadius: 10 }} />
        </LinearGradient>
      </View>
    </View>
  );
}

/** 推し色を暗くした色（白い文字をのせる） */
function deep(hex: string, k = 0.55): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('')}`;
}

/** 推しの会員証「推し証」 */
export function OshiCard({ oshi, index, next, birthday, start, font, onPress, fromZero }: { oshi: Oshi; index: number; next?: UpcomingItem; birthday?: UpcomingItem; start?: string; font?: TextStyle | null; onPress: () => void; fromZero?: boolean }) {
  // 次の記念日が誕生日なら、上の大きい札だけにする（同じ「あと何日」を2つ並べない）
  const bday = birthday?.anniversary.id === next?.anniversary.id ? undefined : birthday;
  const c = gradientColors(oshi.colors);
  const main = readableTextColor(c[0]) === '#FFFFFF' ? c[0] : '#2B2233';
  // 帯の右端は2色目なので、白い文字には影をつけて読めるようにする
  const band: TextStyle = { color: readableTextColor(c[0]), ...(readableTextColor(c[0]) === '#FFFFFF' ? { textShadowColor: '#00000099', textShadowRadius: 3 } : {}) };
  const tile = (label: string, value: string, sub?: string, hot?: boolean) => {
    const on = readableTextColor(c[0]);
    const body = (
      <>
        <Text style={[{ fontSize: 11, color: hot ? on : T.sub, fontWeight: '700' }, font]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[{ fontSize: 22, fontWeight: '900', color: hot ? on : T.text }, font]} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {sub ? (
          <Text style={{ fontSize: 10, color: hot ? on : T.sub }} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </>
    );
    const box = { borderRadius: 14, borderWidth: 1.2, padding: 9, gap: 2 } as const;
    // 当日は推し色のつやのある板、ほかは白い板のくぼみ
    return hot ? (
      <GlossBand colors={[c[0]]} radius={14} style={[box, { flex: 1, borderColor: '#D9B062' }]}>
        {body}
      </GlossBand>
    ) : (
      <LinearGradient colors={[lighten(c[0], 0.8), lighten(c[0], 0.92)]} style={[box, { flex: 1, borderTopColor: '#C9AE7C', borderLeftColor: '#DCC79C', borderRightColor: '#EBDCBC', borderBottomColor: '#F6ECD6' }]}>
        {body}
      </LinearGradient>
    );
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${oshi.name}の推し証`} onPress={onPress}>
      <HomePanel radius={22} rim={2}>
        <GlossBand colors={oshi.colors} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1.6, borderColor: '#D9B062' }}>
          <Text style={[band, { fontWeight: '900', letterSpacing: 2 }, font]}>推し証</Text>
          <Text style={[band, { fontSize: 10, fontWeight: '700' }]}>有効期限 ずっと　会員番号 No.{String(index + 1).padStart(3, '0')}</Text>
        </GlossBand>
        <View style={{ padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <FramedPhoto oshi={oshi} size={58} frameId={oshi.decor?.frame} />
            <View style={{ flex: 1 }}>
              <Text style={[{ fontSize: 24, fontWeight: '900', color: main }, font]} numberOfLines={1} adjustsFontSizeToFit>
                {oshi.name}
              </Text>
              <View style={{ flexDirection: 'row', gap: 4, marginTop: 4 }}>
                {oshi.colors.map((col, i) => (
                  <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: col, borderWidth: 1, borderColor: '#C79538' }} />
                ))}
              </View>
            </View>
            {/* 推し認定の勲章（まん中は推し色で染まる） */}
            <View style={{ width: 54, height: 54, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }] }}>
              <View style={{ position: 'absolute', left: 6, top: 6, right: 6, bottom: 6, borderRadius: 24, backgroundColor: c[0] }} />
              <Image source={HOME_ART.emblem} contentFit="contain" style={{ position: 'absolute', left: -5, top: -5, width: 64, height: 64 }} />
              <Text maxFontSizeMultiplier={1.15} style={[{ color: readableTextColor(c[0]), fontSize: 11, fontWeight: '900', textAlign: 'center', lineHeight: 13 }, font]}>推し{'\n'}認定</Text>
            </View>
          </View>
          {next ? tile(`✦ ${next.anniversary.title}`, next.days === 0 ? '今日！' : countdownLabel(next.days), formatJP(next.date), next.days === 0) : null}
          {bday || start ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {bday ? tile('誕生日まで', bday.days === 0 ? '今日！' : `あと${bday.days}日`, formatJP(bday.date), bday.days === 0) : null}
              {start ? tile(oshi.countText?.before || '推し始めて', `${dayCountSince(start, new Date(), fromZero).toLocaleString()}${oshi.countText?.after || '日'}`) : null}
            </View>
          ) : null}
        </View>
        {/* 下の角の飾り */}
        {[false, true].map((right) => (
          <Image key={String(right)} source={HOME_ART.corner} contentFit="contain" style={{ position: 'absolute', bottom: 1, width: 40, height: 40, opacity: 0.9, ...(right ? { right: 1 } : { left: 1 }), transform: [{ scaleX: right ? -1 : 1 }, { scaleY: -1 }] }} />
        ))}
      </HomePanel>
    </Pressable>
  );
}

/** 背景で降るエフェクト（推しの顔ハート・キラキラ・雪） */
/** 動く背景エフェクト（はじめから全部使える。ログイン日数での解放は 2026-12-26 にやめた） */
export const HOME_EFFECTS: { id: HomeTheme['effect']; label: string }[] = [
  { id: 'hearts', label: '推しハートが降る' },
  { id: 'sparkle', label: 'キラキラ' },
  { id: 'snow', label: '雪' },
  { id: 'rain', label: '雨' },
  { id: 'petals', label: '桜吹雪' },
  { id: 'notes', label: '音符' },
  { id: 'bubble', label: '吹き出し' },
  { id: 'uchiwa', label: 'ネオンうちわ' },
  { id: 'none', label: 'なし' },
];

const BUBBLE_WORDS = ['好き', '尊い', 'かわいい', '天才', '優勝', '最高', 'すき♡', '神'];
const UCHIWA_WORDS = ['推', 'LOVE', '最高', 'こっち見て', '尊い', '指さして', 'ビジュ良', '♡'];
const NEON = ['#FF5CA8', '#3FD0FF', '#FFE14D', '#B86BFF', '#5CFFB0'];

/** ネオンうちわ（縁が光るうちわに文字） */
function NeonUchiwa({ size, color, word }: { size: number; color: string; word: string }) {
  return (
    <View style={{ width: size, height: size * 1.45, alignItems: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: color, backgroundColor: '#14102466', alignItems: 'center', justifyContent: 'center', shadowColor: color, shadowOpacity: 1, shadowRadius: 8 }}>
        <Text style={{ color: '#FFFFFF', fontSize: word.length > 3 ? size * 0.17 : size * 0.3, fontWeight: '900', textAlign: 'center', textShadowColor: color, textShadowRadius: 6 }} numberOfLines={2}>
          {word}
        </Text>
      </View>
      <View style={{ width: 4, height: size * 0.45, backgroundColor: color, borderRadius: 2, shadowColor: color, shadowOpacity: 1, shadowRadius: 6 }} />
    </View>
  );
}

function Bubble({ size, word, color }: { size: number; word: string; color: string }) {
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <View style={{ backgroundColor: '#FFFFFFEE', borderRadius: size, paddingHorizontal: size * 0.35, paddingVertical: size * 0.18, borderWidth: 2, borderColor: color }}>
        <Text style={{ color, fontWeight: '900', fontSize: size * 0.42 }}>{word}</Text>
      </View>
      <View style={{ marginLeft: size * 0.4, width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color }} />
    </View>
  );
}

/**
 * ホームの降ってくる演出。front=true はカードの上に重ねるとき（文字が読めるよう、数を減らして薄くする）
 */
export function FallingEffect({ kind, oshi, front = false }: { kind: HomeTheme['effect']; oshi?: Oshi; front?: boolean }) {
  const { width, height } = useWindowDimensions();
  const rain = kind === 'rain';
  const base = rain ? 22 : kind === 'uchiwa' || kind === 'bubble' ? 7 : 10;
  const N = front ? Math.ceil(base * 0.6) : base;
  const fade = front ? 0.55 : 1;
  const rising = kind === 'uchiwa' || kind === 'bubble' || kind === 'notes';
  const sizeOf = (i: number) => (kind === 'uchiwa' ? 64 + (i % 3) * 12 : kind === 'bubble' ? 30 + (i % 3) * 6 : 26 + ((i * 7) % 4) * 10);
  const [anims] = useState(() => Array.from({ length: 22 }, () => new Animated.Value(0)));
  // 「視差効果を減らす」がオンなら動かさず、画面に散らばった形で止める
  const reduce = useReduceMotion();
  useEffect(() => {
    if (kind === 'none') return;
    if (reduce) {
      // 画面の上から下までに散らして止める（y の式を逆に解いて、目標の高さになる値を入れる）
      anims.slice(0, N).forEach((a, i) => {
        const size = sizeOf(i);
        const yT = (0.06 + ((i * 0.618) % 1) * 0.82) * height;
        a.setValue(rising ? ((height + size * 1.5 - yT) * 2) / (2 * height + size * 3.5) : ((yT + size + 20) * 2) / (height * 2 + size * 2 + 20));
      });
      return;
    }
    const loops = anims.slice(0, N).map((a, i) => {
      a.setValue((i / N) * 1);
      const dur = rain ? 1400 + (i % 5) * 260 : 9000 + (i % 4) * 2200;
      return Animated.loop(Animated.timing(a, { toValue: 1 + i / N, duration: dur, easing: Easing.linear, useNativeDriver: true }));
    });
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, anims, N, rain, reduce, height]);
  if (kind === 'none') return null;
  const accent = oshi?.colors[0] ?? '#FF5C9A';
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, left: 0, width, height, overflow: 'hidden' }}>
      {anims.slice(0, N).map((a, i) => {
        const size = sizeOf(i);
        const x = (((i * 37) % 100) / 100) * (width - size);
        const y = rising
          ? a.interpolate({ inputRange: [0, 2], outputRange: [height + size * 1.5, -height - size * 2] })
          : a.interpolate({ inputRange: [0, 2], outputRange: [-size - 20, height * 2 + size] });
        const rot = rain ? '12deg' : a.interpolate({ inputRange: [0, 0.5, 1, 1.5, 2], outputRange: kind === 'uchiwa' || kind === 'bubble' ? ['-8deg', '8deg', '-8deg', '8deg', '-8deg'] : ['-20deg', '0deg', '20deg', '30deg', '40deg'] });
        const sway = kind === 'petals' || kind === 'bubble' || kind === 'notes' ? a.interpolate({ inputRange: [0, 0.5, 1, 1.5, 2], outputRange: [0, 18, 0, -18, 0] }) : 0;
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: x, opacity: (rain ? 0.55 : kind === 'uchiwa' ? 0.92 : 0.85) * fade, transform: [{ translateY: y }, { translateX: sway }, { rotate: rot }] }}>
            {kind === 'hearts' ? (
              <View style={{ width: size, height: size }}>
                <ItemImg name="pink_heart" size={size} />
                {oshi?.photoUri ? (
                  <Image source={{ uri: oshi.photoUri }} style={{ position: 'absolute', left: size * 0.22, top: size * 0.2, width: size * 0.56, height: size * 0.56, borderRadius: size }} contentFit="cover" />
                ) : null}
              </View>
            ) : rain ? (
              <View style={{ width: 2, height: 22 + (i % 3) * 8, borderRadius: 1, backgroundColor: '#BFE3FF' }} />
            ) : kind === 'uchiwa' ? (
              <NeonUchiwa size={size} color={i % 2 ? accent : NEON[i % NEON.length]} word={UCHIWA_WORDS[i % UCHIWA_WORDS.length]} />
            ) : kind === 'bubble' ? (
              <Bubble size={size} word={BUBBLE_WORDS[i % BUBBLE_WORDS.length]} color={i % 2 ? accent : NEON[(i + 1) % NEON.length]} />
            ) : (
              <ItemImg name={kind === 'snow' ? 'snowflake' : kind === 'petals' ? 'cherry_blossom' : kind === 'notes' ? (i % 2 ? 'musical_note' : 'musical_notes') : i % 2 ? 'sparkles' : 'glowing_star'} size={size * 0.8} />
            )}
          </Animated.View>
        );
      })}
    </View>
  );
}
