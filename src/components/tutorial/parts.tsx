// 案内の部品: 光るボタン、龍青の吹き出し、選ぶ板
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { T } from '@/lib/theme';

import { SoftGlow } from '../gacha/card-frame';
import { GoldRing, HomePanel } from '../home-look';

export const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
/** 文字を大きくする設定で、案内の中の字を大きくする上限（ボタンが画面からはみ出さないように） */
export const FONT_MAX = 1.3;
const GOLD = ['#FFF6C9', '#F2C75C', '#D9A23A'] as const;
const LIGHT = '#FFD978';

/** 光の強さ（0→1→0）と、広がる輪（0→1）。一時停止・「視差効果を減らす」では止まり、光ったままになる */
type Beat = { glow: Animated.Value; ring: Animated.Value; still: boolean };
const BeatContext = createContext<Beat | null>(null);

export function BeatScope({ still, children }: { still: boolean; children: ReactNode }) {
  const [v] = useState(() => ({ glow: new Animated.Value(1), ring: new Animated.Value(0) }));
  useEffect(() => {
    if (still) {
      v.glow.setValue(1);
      v.ring.setValue(0);
      return;
    }
    v.glow.setValue(0);
    v.ring.setValue(0);
    const loops = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(v.glow, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v.glow, { toValue: 0, duration: 750, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
      Animated.loop(Animated.timing(v.ring, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true })),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [still, v]);
  return <BeatContext value={{ ...v, still }}>{children}</BeatContext>;
}

function useBeat(): Beat {
  const b = use(BeatContext);
  if (!b) throw new Error('BeatScope missing');
  return b;
}

/** 囲んだ物を光らせる。後ろにやわらかい光、ふちに金の線、外へ広がる輪。on=false なら何も足さない */
export function Glow({ on = true, halo = true, radius, hint, style, children }: { on?: boolean; /** 後ろのやわらかい光。何も囲まずに画面の一部を指すときは、中が白くなるので消す */ halo?: boolean; radius: number; /** 右上に出す短い札（「ここをタップ」など） */ hint?: string; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const b = useBeat();
  return (
    <View style={style}>
      {on && halo ? (
        <Animated.View pointerEvents="none" style={[fill, { opacity: b.glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) }]}>
          <View style={{ position: 'absolute', left: -34, right: -34, top: -30, bottom: -30 }}>
            <SoftGlow color={LIGHT} style={{ left: 0, top: 0, width: '100%', height: '100%' }} />
            <SoftGlow color="#FFFFFF" style={{ left: '6%', top: '12%', width: '88%', height: '76%', opacity: 0.7 }} />
          </View>
        </Animated.View>
      ) : null}
      {children ? <View>{children}</View> : null}
      {on ? (
        <>
          <Animated.View pointerEvents="none" style={[fill, { left: -4, right: -4, top: -4, bottom: -4, borderRadius: radius + 4, borderWidth: 2.5, borderColor: '#FFF3C4', opacity: b.glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }]} />
          {b.still ? null : (
            <Animated.View
              pointerEvents="none"
              style={[
                fill,
                {
                  left: -4,
                  right: -4,
                  top: -4,
                  bottom: -4,
                  borderRadius: radius + 4,
                  borderWidth: 2,
                  borderColor: LIGHT,
                  opacity: b.ring.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
                  transform: [{ scaleX: b.ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }, { scaleY: b.ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.4] }) }],
                },
              ]}
            />
          )}
          {hint ? <TapHint label={hint} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** 幕の暗さ。まわりの様子はうっすら分かり、紹介する所だけが目に入る */
const SHADE = '#050913CC';

/**
 * 画面をおおう暗い幕に、角の丸い窓を1つあける。
 * 上下左右の4枚と、四すみの小さな絵で作る。太いふち（borderWidth）1つでまん中をあけると、iPhone ではふちの太さの2倍の大きさの
 * 絵を描こうとして、幕が出ない（2026-12-30）
 */
export function Veil({ hole, radius: r }: { hole: { x: number; y: number; w: number; h: number } | null; radius: number }) {
  if (!hole) return <View pointerEvents="none" style={[fill, { backgroundColor: SHADE }]} />;
  const { x, y, w, h } = hole;
  const side = { position: 'absolute', backgroundColor: SHADE } as const;
  return (
    <View pointerEvents="none" style={fill}>
      <View style={[side, { left: 0, right: 0, top: 0, height: y }]} />
      <View style={[side, { left: 0, right: 0, top: y + h, bottom: 0 }]} />
      <View style={[side, { left: 0, width: x, top: y, height: h }]} />
      <View style={[side, { left: x + w, right: 0, top: y, height: h }]} />
      {[0, 1, 2, 3].map((i) => {
        const right = i % 2 === 1;
        const bottom = i > 1;
        return (
          <View key={i} style={{ position: 'absolute', left: right ? x + w - r : x, top: bottom ? y + h - r : y, width: r, height: r, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: right ? -2 * r : -r, top: bottom ? -2 * r : -r, width: 4 * r, height: 4 * r, borderRadius: 2 * r, borderWidth: r, borderColor: SHADE }} />
          </View>
        );
      })}
    </View>
  );
}

function TapHint({ label }: { label: string }) {
  const b = useBeat();
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -30, alignSelf: 'center', alignItems: 'center', transform: [{ translateY: b.glow.interpolate({ inputRange: [0, 1], outputRange: [0, b.still ? 0 : 5] }) }] }}>
      <View style={{ backgroundColor: '#FF5C9A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, borderWidth: 1.5, borderColor: '#FFFFFF' }}>
        <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 12 }}>
          {label}
        </Text>
      </View>
      <View style={{ width: 0, height: 0, marginTop: -1, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FFFFFF' }} />
    </Animated.View>
  );
}

/** 次に押してほしい、金色のボタン。押せるときだけ光る */
export function GlowButton({ title, onPress, disabled, hint, style }: { title: string; onPress: () => void; disabled?: boolean; hint?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Glow on={!disabled} radius={999} hint={hint} style={style}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
        <LinearGradient colors={GOLD} style={{ borderRadius: 999, minHeight: 52, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFFCC', overflow: 'hidden' }}>
          <LinearGradient pointerEvents="none" colors={['#FFFFFF99', '#FFFFFF00']} style={{ position: 'absolute', left: 12, right: 12, top: 2, height: '45%', borderRadius: 999 }} />
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={FONT_MAX} style={{ color: '#4A2E00', fontWeight: '900', fontSize: 17, textAlign: 'center' }}>
            {title}
          </Text>
        </LinearGradient>
      </Pressable>
    </Glow>
  );
}

/** 光らないほうのボタン。暗い場所では白い字とふち、白い板の上では濃い字 */
export function PlainButton({ title, onPress, onPanel, disabled, style }: { title: string; onPress: () => void; onPanel?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        { borderRadius: 999, minHeight: 46, paddingVertical: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: onPanel ? '#C79538' : '#FFFFFF77', backgroundColor: onPanel ? '#FFFFFF' : '#0A163399', opacity: pressed ? 0.7 : 1 },
        style,
      ]}>
      <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: onPanel ? T.text : '#FFFFFF', fontWeight: '800', fontSize: 15, textAlign: 'center' }}>
        {title}
      </Text>
    </Pressable>
  );
}

/** 龍青の吹き出し。段やセリフが変わると、ふわっと入れ替わる */
export function Bubble({ line, small, still }: { line: string; small?: string; still: boolean }) {
  const [v] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return v.setValue(1);
    v.setValue(0);
    const a = Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    // 動きが途中で止まっても、セリフが見えないままにしない
    const safety = setTimeout(() => v.setValue(1), 600);
    return () => {
      a.stop();
      clearTimeout(safety);
    };
  }, [line, still, v]);
  return (
    <HomePanel radius={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 10, paddingRight: 14 }}>
      <View style={{ width: 58, height: 58 }}>
        <Image source={CHARA_IMAGES.ryusei_icon} style={{ width: 58, height: 58, borderRadius: 29 }} contentFit="cover" />
        <GoldRing size={58} width={2} />
      </View>
      <View accessible accessibilityLabel={`${CHARA.shortName}「${line.replace(/\n/g, '')}」${small ?? ''}`} style={{ flex: 1, gap: 1 }}>
        <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#0F6FC4', fontWeight: '900', fontSize: 12 }}>
          {CHARA.shortName}
        </Text>
        <Animated.View style={{ opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
          <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.text, fontWeight: '700', fontSize: 16, lineHeight: 23 }}>
            {line}
          </Text>
          {small ? (
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.sub, fontSize: 12, lineHeight: 17, marginTop: 2 }}>
              {small}
            </Text>
          ) : null}
        </Animated.View>
      </View>
    </HomePanel>
  );
}

/** 下のボタンの並び。もどる（あれば）と、次に押すボタン */
export function Actions({ onBack, children }: { onBack?: () => void; children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      {onBack ? <PlainButton title="もどる" onPress={onBack} /> : null}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}
