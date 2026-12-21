// 開封演出：光が集まる → 光の柱・衝撃波・放射光・光の粒 → カードが返る。10回は結果を1枚ずつめくる
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GACHA_RARITIES, GACHA_TYPE_LABELS, type GachaRarity } from '@/lib/gacha/catalog';
import { bestRarity, type PullResult } from '@/lib/gacha/engine';

import { FlatCard, HoloCard, sfx, Stage3D } from './holo';
import { CARD_RATIO, CardBack, GACHA_IMAGES, GachaItemView, RarityTag, type GachaOshi } from './items';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const RAINBOW = ['#FF7AB6', '#FFD36B', '#8EF0C4', '#6CC4FF', '#C49CFF'];

/** 写真が白く飛ばないように、ホロを弱めるアイテム */
export function holoFor(t: string) {
  return t === 'frame' ? 1 : t === 'sticker' ? 0.9 : 0.5;
}

type Phase = 'charge' | 'burst' | 'reveal' | 'list';

/** 開封ごとに key を変えて作り直す */
export function OpenSequence({ results, oshi, onClose }: { results: PullResult[]; oshi?: GachaOshi; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('charge');
  const [hint, setHint] = useState<string>(GACHA_RARITIES[0].glow);
  const [zoom, setZoom] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const best: GachaRarity = bestRarity(results);
  const many = results.length > 1;

  const [charge] = useState(() => new Animated.Value(0));
  const [flash] = useState(() => new Animated.Value(0));
  const [wave] = useState(() => new Animated.Value(0));
  const [rays] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [label] = useState(() => new Animated.Value(0));
  const [flip] = useState(() => new Animated.Value(0));

  const after = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const explode = () => {
    setPhase('burst');
    sfx('burst');
    if (best === 3) sfx('ur', 0.9);
    Haptics.notificationAsync(best >= 2 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    flash.setValue(0.6);
    Animated.parallel([
      Animated.timing(flash, { toValue: 0, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(wave, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(label, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }),
    ]).start();
    after(1500, reveal);
  };

  const reveal = () => {
    if (many) {
      setPhase('list');
      return;
    }
    setPhase('reveal');
    sfx('reveal');
    Animated.spring(flip, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true }).start();
  };

  useEffect(() => {
    // 最初は青。SR以上は銀、SSR以上は金、URは金から白に化ける
    if (best >= 1) after(500, () => setHint(GACHA_RARITIES[Math.min(best, 2)].glow));
    if (best === 3) after(1050, () => setHint('#FFFFFF'));
    sfx('charge', 0.6);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    Animated.timing(charge, { toValue: 1, duration: 1400, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
    Animated.loop(Animated.timing(rays, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })).start();
    after(1400, explode);
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    clear();
    flash.setValue(0);
    label.setValue(0);
    if (many) setPhase('list');
    else {
      setPhase('reveal');
      flip.setValue(1);
    }
  };

  const cw = Math.min(width * 0.72, 320);
  const glow = phase === 'charge' ? hint : best === 3 ? '#FFFFFF' : GACHA_RARITIES[best].glow;
  const one = results[0];

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#020815' }}>
        <Image source={GACHA_IMAGES.bg} style={fill} contentFit="cover" />
        <View style={[fill, { backgroundColor: '#020815', opacity: phase === 'charge' ? 0.7 : 0.45 }]} />

        {/* 放射光（回転） */}
        {phase !== 'charge' && phase !== 'list' ? (
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', left: width / 2 - height, top: height / 2 - height, width: height * 2, height: height * 2, opacity: 0.38, transform: [{ rotate: rays.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            {Array.from({ length: 12 }, (_, i) => (
              <View key={i} style={{ position: 'absolute', left: height - 18, top: 0, width: 36, height: height, transformOrigin: 'bottom', transform: [{ rotate: `${i * 30}deg` }] }}>
                <LinearGradient colors={[`${best === 3 ? RAINBOW[i % 5] : glow}00`, `${best === 3 ? RAINBOW[i % 5] : glow}88`]} style={{ flex: 1 }} />
              </View>
            ))}
          </Animated.View>
        ) : null}

        {/* 光の柱 */}
        {phase === 'burst' || phase === 'reveal' ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - cw * 0.45, width: cw * 0.9, top: 0, bottom: 0, opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.6, 0.22] }) }}>
            <LinearGradient colors={[`${glow}00`, `${glow}99`, '#FFFFFFBB', `${glow}99`, `${glow}00`]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
          </Animated.View>
        ) : null}

        {/* 集まる光の粒 */}
        {phase === 'charge'
          ? PARTS.map((p, i) => (
              <Animated.View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: width / 2,
                  top: height / 2,
                  width: p.s,
                  height: p.s,
                  borderRadius: p.s,
                  backgroundColor: glow,
                  shadowColor: glow,
                  shadowOpacity: 1,
                  shadowRadius: 6,
                  opacity: charge.interpolate({ inputRange: [0, 0.2, 0.9, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: charge.interpolate({ inputRange: [0, 1], outputRange: [Math.cos(p.a) * p.r * width, 0] }) },
                    { translateY: charge.interpolate({ inputRange: [0, 1], outputRange: [Math.sin(p.a) * p.r * width, 0] }) },
                  ],
                }}
              />
            ))
          : null}

        {/* 衝撃波 */}
        {phase === 'burst' || phase === 'reveal' ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: width / 2 - 100,
              top: height / 2 - 100,
              width: 200,
              height: 200,
              borderRadius: 100,
              borderWidth: 6,
              borderColor: glow,
              opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
              transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.2, 4] }) }],
            }}
          />
        ) : null}

        {/* 飛び散る光の粒 */}
        {phase === 'burst' || phase === 'reveal'
          ? PARTS.map((p, i) => (
              <Animated.View
                key={`b${i}`}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: width / 2,
                  top: height / 2,
                  width: p.s * 1.3,
                  height: p.s * 1.3,
                  borderRadius: p.s,
                  backgroundColor: best === 3 ? RAINBOW[i % 5] : i % 3 ? glow : '#FFFFFF',
                  opacity: burst.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
                  transform: [
                    { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(p.a) * p.r * width * 1.3] }) },
                    { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(p.a) * p.r * width * 1.3 + 60] }) },
                  ],
                }}
              />
            ))
          : null}

        {/* 中央：裏面 → カード */}
        {phase === 'charge' || phase === 'burst' ? (
          <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
            <Animated.View
              style={{
                shadowColor: glow,
                shadowOpacity: 1,
                shadowRadius: 20,
                transform: [{ scale: charge.interpolate({ inputRange: [0, 0.85, 1], outputRange: [0.7, 0.9, 1.05] }) }, { rotate: charge.interpolate({ inputRange: [0, 0.8, 0.85, 0.9, 0.95, 1], outputRange: ['0deg', '0deg', '-2deg', '2deg', '-2deg', '0deg'] }) }],
                opacity: phase === 'burst' ? 0 : 1,
              }}>
              <View style={{ width: cw * 0.8, height: cw * 0.8 * CARD_RATIO }}>
                <FlatCard w={cw * 0.8} h={cw * 0.8 * CARD_RATIO}>
                  <CardBack w={cw * 0.8} oshi={oshi} glow={glow} />
                </FlatCard>
              </View>
            </Animated.View>
          </View>
        ) : null}

        {/* レア度の大きな文字 */}
        {phase === 'burst' ? (
          <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
            <Animated.Text
              style={{
                fontSize: 84,
                fontWeight: '900',
                fontStyle: 'italic',
                color: '#FFFFFF',
                textShadowColor: glow === '#FFFFFF' ? '#C49CFF' : glow,
                textShadowRadius: 24,
                opacity: label,
                transform: [{ scale: label.interpolate({ inputRange: [0, 1], outputRange: [2.4, 1] }) }],
              }}>
              {GACHA_RARITIES[best].label}
            </Animated.Text>
          </View>
        ) : null}

        {/* 1回の結果 */}
        {phase === 'reveal' ? (
          <View style={[fill, { alignItems: 'center', justifyContent: 'center', gap: 18 }]}>
            <Stage3D>
              <Animated.View style={{ transform: [{ perspective: 900 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['100deg', '0deg'] }) }, { scale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
                <HoloCard w={cw} h={cw * CARD_RATIO} rarity={one.item.rarity} holo={holoFor(one.item.type)}>
                  <GachaItemView item={one.item} oshi={oshi} w={cw} />
                </HoloCard>
              </Animated.View>
            </Stage3D>
            <ItemCaption result={one} />
            <Text style={{ color: '#BFE3FF', fontSize: 12 }}>カードをなぞると傾きます</Text>
          </View>
        ) : null}

        {/* 10回の結果 */}
        {phase === 'list' ? <ResultGrid results={results} oshi={oshi} top={insets.top + 70} onOpen={setZoom} /> : null}

        {/* 閃光 */}
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: best === 3 ? '#FFFFFF' : glow, opacity: flash }]} />

        {/* 上：スキップ / 下：とじる */}
        {phase === 'charge' || phase === 'burst' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="演出をスキップ" onPress={skip} style={{ position: 'absolute', right: 16, top: insets.top + 10, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFFFFF22', borderWidth: 1, borderColor: '#FFFFFF55' }}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>スキップ ››</Text>
          </Pressable>
        ) : (
          <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 20 }}>
            <Pressable accessibilityRole="button" onPress={onClose} style={{ borderRadius: 999, overflow: 'hidden' }}>
              <LinearGradient colors={['#FFE9A3', '#F2C75C', '#D9A23A']} style={{ paddingVertical: 15, alignItems: 'center' }}>
                <Text style={{ color: '#4A2E00', fontWeight: '900', fontSize: 17 }}>OK</Text>
              </LinearGradient>
            </Pressable>
          </View>
        )}

        {zoom !== null ? <Zoom results={results} index={zoom} oshi={oshi} onIndex={setZoom} onClose={() => setZoom(null)} /> : null}
      </View>
    </Modal>
  );
}

function ItemCaption({ result }: { result: PullResult }) {
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RarityTag r={result.item.rarity} size={16} />
        <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '900' }}>{result.item.name}</Text>
        {result.isNew ? (
          <View style={{ backgroundColor: '#FF5C9A', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 11 }}>NEW</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: '#BFE3FF', fontSize: 12 }}>{GACHA_TYPE_LABELS[result.item.type]}</Text>
    </View>
  );
}

/** 10回の結果。左上から1枚ずつめくる。タップで大きく */
function ResultGrid({ results, oshi, top, onOpen }: { results: PullResult[]; oshi?: GachaOshi; top: number; onOpen: (i: number) => void }) {
  const { width } = useWindowDimensions();
  const gap = 8;
  const w = (width - 32 - gap * 4) / 5;
  const [flips] = useState(() => results.map(() => new Animated.Value(0)));
  useEffect(() => {
    Animated.stagger(
      140,
      flips.map((f, i) =>
        Animated.timing(f, { toValue: 1, duration: 320, easing: Easing.out(Easing.back(1.5)), useNativeDriver: true }),
      ),
    ).start();
    const ids = results.map((_, i) => setTimeout(() => sfx(results[i].item.rarity >= 2 ? 'reveal' : 'flip', 0.5), i * 140));
    return () => ids.forEach(clearTimeout);
  }, [flips, results]);

  return (
    <View style={{ position: 'absolute', top, left: 16, right: 16, gap: 18 }}>
      <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 20, textAlign: 'center' }}>開封結果</Text>
      <Text style={{ color: '#BFE3FF', fontSize: 12, textAlign: 'center', marginTop: -12 }}>タップで大きく表示</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {results.map((r, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${GACHA_RARITIES[r.item.rarity].label} ${r.item.name}`} onPress={() => onOpen(i)}>
            <Animated.View
              style={{
                width: w,
                height: w * CARD_RATIO,
                shadowColor: GACHA_RARITIES[r.item.rarity].glow,
                shadowOpacity: r.item.rarity >= 2 ? 1 : 0,
                shadowRadius: 10,
                opacity: flips[i].interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                transform: [{ perspective: 600 }, { rotateY: flips[i].interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] }) }],
              }}>
              <FlatCard w={w} h={w * CARD_RATIO}>
                <GachaItemView item={r.item} oshi={oshi} w={w} />
              </FlatCard>
              {r.isNew ? (
                <View style={{ position: 'absolute', right: -4, top: -6, backgroundColor: '#FF5C9A', borderRadius: 5, paddingHorizontal: 4 }}>
                  <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 9 }}>NEW</Text>
                </View>
              ) : null}
            </Animated.View>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
        {[3, 2, 1, 0].map((r) => {
          const n = results.filter((x) => x.item.rarity === r).length;
          return n ? (
            <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <RarityTag r={r as GachaRarity} size={12} />
              <Text style={{ color: '#FFF', fontWeight: '800' }}>×{n}</Text>
            </View>
          ) : null;
        })}
      </View>
    </View>
  );
}

/** 1枚を大きく見る（前へ・次へ） */
export function Zoom({ results, index, oshi, onIndex, onClose }: { results: PullResult[]; index: number; oshi?: GachaOshi; onIndex: (i: number) => void; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cw = Math.min(width * 0.76, 340);
  const r = results[index];
  const nav = (d: number) => {
    sfx('flip', 0.4);
    onIndex((index + d + results.length) % results.length);
  };
  return (
    <View style={[fill, { backgroundColor: '#020815F2', alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
      <HoloCard key={index} w={cw} h={cw * CARD_RATIO} rarity={r.item.rarity} holo={holoFor(r.item.type)}>
        <GachaItemView item={r.item} oshi={oshi} w={cw} />
      </HoloCard>
      <ItemCaption result={r} />
      {results.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <RoundBtn label="‹" a11y="前へ" onPress={() => nav(-1)} />
          <Text style={{ color: '#BFE3FF', fontWeight: '800' }}>
            {index + 1} / {results.length}
          </Text>
          <RoundBtn label="›" a11y="次へ" onPress={() => nav(1)} />
        </View>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="とじる" onPress={onClose} style={{ position: 'absolute', right: 16, top: insets.top + 10, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF22', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '800' }}>×</Text>
      </Pressable>
    </View>
  );
}

function RoundBtn({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: '#FFFFFF66', backgroundColor: '#FFFFFF1A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFF', fontSize: 26, fontWeight: '700', marginTop: -3 }}>{label}</Text>
    </Pressable>
  );
}

const PARTS = Array.from({ length: 28 }, (_, i) => ({ a: (i / 28) * Math.PI * 2 + (i % 3) * 0.3, r: 0.45 + (i % 5) * 0.08, s: 3 + (i % 4) * 1.5 }));
