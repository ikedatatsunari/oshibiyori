// 開封演出：光が集まる → 光の柱・衝撃波・放射光・光の粒 → カードが裏から表に返る。10回は裏向きに並べて1枚ずつめくる
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { equipArea } from '@/lib/equip';
import { GACHA_RARITIES, typeLabel, type GachaItem, type GachaRarity } from '@/lib/gacha/catalog';
import { beatsOf, cuesOf, edgesOf, showOf } from '@/lib/gacha/open-show';
import { bigFlow, flipLength, planTen, tapTen, tenCues } from '@/lib/gacha/open-ten';
import { bestRarity, newGachaState, ownedFor, type PullResult } from '@/lib/gacha/engine';

import { useReduceMotion } from '../decor-art';

import { dockHeight, EquipDock, EquippedMark, useArmed, useEquip, type EquipSession } from './equip-dock';
import { GoodsPhotoEditor, PhotoButton } from './goods-photo-editor';
import { FlatCard, FlipFaces, flipAnim, HoloCard, UrRim } from './holo';
import { RarityCrest, SoftRays } from './card-frame';
import { openSong, sfx, songOf, touch, warmSfx } from './sound';
import { CARD_RATIO, CardBack, GACHA_IMAGES, GachaItemView, ShardIcon, type GachaOshi } from './items';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const RAINBOW = ['#FF7AB6', '#FFD36B', '#8EF0C4', '#6CC4FF', '#C49CFF'];
const BACK_GLOW = '#6CC4FF';

/** 写真が白く飛ばないように、ホロを弱めるアイテム */
export function holoFor(t: string) {
  return t === 'frame' ? 1 : t === 'sticker' ? 0.9 : 0.5;
}

/** レア度の光の色（URは虹の代わりに薄紫） */
function glowOf(r: GachaRarity) {
  return r === 3 ? '#E9D8FF' : GACHA_RARITIES[r].glow;
}

const seconds = () => Date.now() / 1000;
/** 曲が鳴り出すのを待つ長さの上限 */
const SONG_WAIT_MS = 350;
/** めくり始めてから、カードが真横を向くまで（flipAnim の前半）と、めくる音の鳴らし始めから山まで */
const EDGE_MS = 200;
const FAST_EDGE_MS = 140;
const TURN_TOP_MS = 80;

type Phase = 'charge' | 'burst' | 'reveal' | 'list';

/** 平面の開封演出。instant は、演出を飛ばして結果から見せる（3Dの演出が途中で描けなくなったとき） */
export function FlatOpen({ results, oshi, instant = false, onClose }: { results: PullResult[]; oshi?: GachaOshi; instant?: boolean; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // 推しがいないときは龍青のもの（ガチャ画面の pullOshiId と同じ）
  const session = useEquip(oshi?.id ?? 'ryusei');
  const [phase, setPhase] = useState<Phase>(instant ? (results.length > 1 ? 'list' : 'reveal') : 'charge');
  const [hint, setHint] = useState<string>(GACHA_RARITIES[0].glow);
  const [zoom, setZoom] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const best: GachaRarity = bestRarity(results);
  // 「視差効果を減らす」がオンなら、画面のゆれなし・閃光は弱く（ログインボーナスと同じ）
  const reduce = useReduceMotion();
  // 開封の動きは最初の描画で決めたタイマーから呼ぶので、設定は最新の値を ref で読む（設定の読み込みは少し遅れて届く）
  const reduceRef = useRef(reduce);
  const raysLoop = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    reduceRef.current = reduce;
    // 設定が開封の途中で届いたときも、光の筋はそこで止める
    if (reduce) raysLoop.current?.stop();
  }, [reduce]);
  const many = results.length > 1;
  const one = results[0];
  // 3Dの演出と同じ時間割・同じ曲で進める
  const [plan] = useState(() => planTen(results.map((x) => x.item.rarity)));
  const [show] = useState(() => (many ? plan.show : showOf(best)));
  const music = useRef<ReturnType<typeof openSong> | null>(null);

  const [charge] = useState(() => new Animated.Value(0));
  const [flash] = useState(() => new Animated.Value(0));
  const [wave] = useState(() => new Animated.Value(0));
  const [rays] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [label] = useState(() => new Animated.Value(0));
  const [backOut] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const [flip] = useState(() => new Animated.Value(instant ? 1 : 0));
  const [after1] = useState(() => new Animated.Value(instant ? 1 : 0));
  const [pulse] = useState(() => new Animated.Value(0));
  // 鼓動のふくらみと、息をのむ間の暗さ
  const [beat] = useState(() => new Animated.Value(0));
  const [dim] = useState(() => new Animated.Value(0));
  // 1回の結果: カードが出てくる動き、めくれた瞬間にはじける輪（SSR以上）
  const [enter] = useState(() => new Animated.Value(instant ? 1 : 0));
  const [ring] = useState(() => new Animated.Value(0));

  const after = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  // SSR以上は画面がゆれる
  const doShake = (strong: boolean) => {
    const a = strong ? 9 : 5;
    shake.setValue(0);
    Animated.sequence(
      [a, -a, a * 0.7, -a * 0.6, a * 0.35, -a * 0.2, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 45, easing: Easing.linear, useNativeDriver: true })),
    ).start();
  };

  const explode = () => {
    setPhase('burst');
    if (best >= 2 && !reduceRef.current) doShake(best === 3);
    flash.setValue(reduceRef.current ? 0.25 : best >= 2 ? 0.75 : 0.55);
    Animated.parallel([
      Animated.timing(flash, { toValue: 0, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(backOut, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(wave, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(burst, { toValue: 1, duration: 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(label, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
    ]).start();
  };

  const reveal = () => {
    if (many) {
      setPhase('list');
      return;
    }
    setPhase('reveal');
    // 大きな文字は消えながら、裏のカードが手前に出てくる（急に切り替わらないように）
    Animated.timing(label, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
    Animated.timing(enter, { toValue: 1, duration: 240, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    // 曲の「返る音」で真横を向き、「きらめき」で表が見える
    const toFace = (show.face - 0.1 - edgesOf(show).at(-1)!) * 1000;
    Animated.sequence([
      Animated.timing(flip, { toValue: 0.5, duration: EDGE_MS, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(flip, { toValue: 1, duration: toFace, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
    ]).start();
    after(EDGE_MS + toFace, () => {
      if (one.item.rarity >= 2 && !reduceRef.current) {
        ring.setValue(0);
        Animated.timing(ring, { toValue: 1, duration: 750, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      }
      Animated.timing(after1, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
  };

  /** 曲の from 秒の所から、時間割どおりに進める */
  const play = (from: number) => {
    const at = (t: number, f: () => void) => after(Math.max(0, (t - from) * 1000), f);
    const ease = (v: Animated.Value, toValue: number, duration: number, easing = Easing.inOut(Easing.quad)) => Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });
    for (const c of many ? tenCues(plan) : cuesOf(show)) if (c.touch) at(c.at, () => touch(c.touch!));
    // 最初は青。SR以上は銀、SSR以上は金、URは暗転の中で金から白に化ける
    show.steps.forEach((t, i) => at(t, () => setHint(GACHA_RARITIES[i + 1].glow)));
    if (show.hush !== null) {
      at(show.hush, () => ease(dim, 0.6, 180).start());
      at((show.hush + show.burst) / 2, () => setHint('#FFFFFF'));
    }
    beatsOf(show).forEach((t) => at(t, () => Animated.sequence([ease(beat, 1, 60, Easing.out(Easing.quad)), ease(beat, 0, 200)]).start()));
    // 区切りごとに光の粒を吸いこみ、色が上がると少しほどけて、また集まる
    const ends = [...show.gates, ...(show.hush === null ? [] : [{ hold: show.burst - 0.12, at: show.burst }])];
    ends.forEach((g, i) => {
      const prev = i ? ends[i - 1].at : 0;
      const fill = (ms: number) => ease(charge, 1, ms, Easing.in(Easing.quad));
      at(prev, () => (i ? Animated.sequence([ease(charge, 0.3, 350, Easing.out(Easing.quad)), fill((g.hold - prev) * 1000 - 350)]) : fill((g.hold - from) * 1000)).start());
    });
    show.gates.forEach((g) => {
      at(g.hold, () => ease(dim, 0.45, 160).start());
      if (g.at !== show.hush) at(g.at, () => ease(dim, 0, 140).start());
    });
    at(show.burst, () => {
      dim.setValue(0);
      explode();
    });
    at(many ? plan.leave[0] : edgesOf(show).at(-1)! - EDGE_MS / 1000, reveal);
  };

  useEffect(() => {
    warmSfx(['open-turn', 'reveal', 'open-tease', 'open-tease-brisk', 'open-rise']);
    const song = openSong(instant ? null : songOf(best, many));
    music.current = song;
    let poll = 0;
    if (!instant) {
      // 曲が鳴り出したら、その所に合わせて動き始める。鳴らないときは音なしで進める
      const pressed = Date.now();
      song.start();
      const wait = () => {
        const heard = song.heard();
        if (heard !== null || Date.now() - pressed > SONG_WAIT_MS) play(heard ?? 0);
        else poll = requestAnimationFrame(wait);
      };
      wait();
    }
    // くり返しのアニメは、閉じたら止める（光の筋や背後の光が出ないままのときは、自然には止まらない）。
    // 「視差効果を減らす」のときは光の筋を回さない（止まった筋のまま）
    raysLoop.current = reduceRef.current ? null : Animated.loop(Animated.timing(rays, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    const loops = [
      ...(raysLoop.current ? [raysLoop.current] : []),
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ),
    ];
    loops.forEach((l) => l.start());
    return () => {
      cancelAnimationFrame(poll);
      clear();
      song.close();
      loops.forEach((l) => l.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    clear();
    music.current?.fade();
    flash.setValue(0);
    dim.setValue(0);
    label.setValue(0);
    if (many) setPhase('list');
    else {
      setPhase('reveal');
      label.setValue(0);
      enter.setValue(1);
      flip.setValue(1);
      after1.setValue(1);
    }
  };

  const glow = phase === 'charge' ? hint : best === 3 ? '#FFFFFF' : GACHA_RARITIES[best].glow;
  const okH = okSpace(insets);
  const cw = oneCardWidth(width, height, insets, one.item);
  const ch = cw * CARD_RATIO;
  // めくり終わるまで（スキップの連打も含めて）は、タップしても装備しない
  const armed = useArmed(phase === 'reveal' ? 'one' : null, 1100);
  const oneGlow = glowOf(one.item.rarity);
  const shakeY = shake.interpolate({ inputRange: [-10, 10], outputRange: [4, -4] });

  return (
      <View style={{ flex: 1, backgroundColor: '#020815' }}>
        <Animated.View style={[fill, { transform: [{ translateX: shake }, { translateY: shakeY }, { scale: 1.03 }] }]}>
          <Image source={GACHA_IMAGES.bg} style={fill} contentFit="cover" />
        </Animated.View>
        <View pointerEvents="none" style={[fill, { backgroundColor: '#020815', opacity: phase === 'charge' ? 0.7 : 0.45 }]} />
        {/* 上下を暗く落として真ん中に目を集める */}
        <LinearGradient pointerEvents="none" colors={['#020815E6', '#02081500', '#02081500', '#020815F0']} locations={[0, 0.28, 0.7, 1]} style={fill} />

        {/* 放射光（回転） */}
        {phase !== 'charge' && phase !== 'list' ? (
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', left: width / 2 - height, top: height / 2 - height, width: height * 2, height: height * 2, opacity: phase === 'reveal' ? (one.item.rarity >= 2 ? 0.34 : 0.18) : 0.4, transform: [{ rotate: rays.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            <SoftRays x={height} y={height} len={height} width={height * 0.13} colors={best === 3 ? RAINBOW.slice(0, 5) : [glow]} angles={RAY_ANGLES} opacity={0.7} />
          </Animated.View>
        ) : null}

        {/* 光の柱 */}
        {phase === 'burst' || phase === 'reveal' ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: width / 2 - cw * 0.45, width: cw * 0.9, top: 0, bottom: 0, opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.6, 0.18] }) }}>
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
                  opacity: charge.interpolate({ inputRange: [0, 0.2, 0.9, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: charge.interpolate({ inputRange: [0, 1], outputRange: [Math.cos(p.a) * p.r * width, 0] }) },
                    { translateY: charge.interpolate({ inputRange: [0, 1], outputRange: [Math.sin(p.a) * p.r * width, 0] }) },
                  ],
                }}>
                <Spark s={p.s} color={glow} star={i % 4 === 0} />
              </Animated.View>
            ))
          : null}

        {/* 衝撃波（二重） */}
        {phase === 'burst' || phase === 'reveal'
          ? [0, 1].map((k) => (
              <Animated.View
                key={`w${k}`}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: width / 2 - 100,
                  top: height / 2 - 100,
                  width: 200,
                  height: 200,
                  borderRadius: 100,
                  borderWidth: k ? 2 : 6,
                  borderColor: k ? '#FFFFFF' : glow,
                  opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [k ? 0.8 : 1, 0] }),
                  transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.2, k ? 2.6 : 4] }) }],
                }}
              />
            ))
          : null}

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
                  opacity: burst.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
                  transform: [
                    { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(p.a) * p.r * width * 1.3] }) },
                    { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(p.a) * p.r * width * 1.3 + 60] }) },
                    { rotate: burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(i % 2 ? 1 : -1) * 160}deg`] }) },
                  ],
                }}>
                <Spark s={p.s * 1.3} color={best === 3 ? RAINBOW[i % 5] : i % 3 ? glow : '#FFFFFF'} star={i % 3 === 0} />
              </Animated.View>
            ))
          : null}

        {/* 息をのむ間は、カードのまわりが暗くなる */}
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#01030A', opacity: dim }]} />

        {/* 中央：裏面（光がはじけると大きくなって消える） */}
        {phase === 'charge' || phase === 'burst' ? (
          <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
            <Animated.View
              style={{
                shadowColor: glow,
                shadowOpacity: 1,
                shadowRadius: 20,
                opacity: backOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                transform: [
                  { scale: Animated.add(Animated.add(charge.interpolate({ inputRange: [0, 0.85, 1], outputRange: [0.7, 0.9, 1.05] }), beat.interpolate({ inputRange: [0, 1], outputRange: [0, 0.05] })), backOut.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] })) },
                  { rotate: charge.interpolate({ inputRange: [0, 0.8, 0.85, 0.9, 0.95, 1], outputRange: ['0deg', '0deg', '-2deg', '2deg', '-2deg', '0deg'] }) },
                ],
              }}>
              <View style={{ width: cw * 0.8, height: cw * 0.8 * CARD_RATIO }}>
                <FlatCard w={cw * 0.8} h={cw * 0.8 * CARD_RATIO}>
                  <CardBack w={cw * 0.8} oshi={oshi} glow={glow} />
                </FlatCard>
              </View>
            </Animated.View>
          </View>
        ) : null}

        {/* レア度の大きな文字（SR以上）。帯の上に出す */}
        {(phase === 'burst' || phase === 'reveal') && best >= 1 ? (
          <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
            <Animated.View style={{ position: 'absolute', left: 0, right: 0, height: 118, opacity: label.interpolate({ inputRange: [0, 1], outputRange: [0, 0.9] }), transform: [{ scaleX: label }] }}>
              {best === 3 ? (
                <LinearGradient colors={['#FF7AB600', '#FF7AB688', '#FFD36B88', '#000000AA', '#8EF0C488', '#6CC4FF88', '#C49CFF00']} locations={[0, 0.12, 0.3, 0.5, 0.7, 0.88, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
              ) : (
                <LinearGradient colors={['#00000000', `${glow}66`, '#00000099', `${glow}66`, '#00000000']} locations={[0, 0.15, 0.5, 0.85, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
              )}
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 1.5, backgroundColor: `${glow}CC` }} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5, backgroundColor: `${glow}CC` }} />
            </Animated.View>
            <Animated.Text
              style={{
                fontSize: 84,
                fontWeight: '900',
                fontStyle: 'italic',
                letterSpacing: 4,
                color: '#FFFFFF',
                textShadowColor: glow === '#FFFFFF' ? '#C49CFF' : glow,
                textShadowRadius: 22,
                opacity: label,
                transform: [{ scale: label.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }],
              }}>
              {GACHA_RARITIES[best].label}
            </Animated.Text>
            {/* 星（レア度の数）が少し遅れて並ぶ */}
            <Animated.Text
              allowFontScaling={false}
              style={{
                marginTop: -6,
                fontSize: 26,
                letterSpacing: 6,
                color: best === 3 ? '#FFFFFF' : '#FFE9A3',
                textShadowColor: glow === '#FFFFFF' ? '#C49CFF' : glow,
                textShadowRadius: 12,
                opacity: label.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' }),
                transform: [{ translateY: label.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
              }}>
              {'★'.repeat(best + 1)}
            </Animated.Text>
          </View>
        ) : null}

        {/* 1回の結果 */}
        {phase === 'reveal' ? (
          <View collapsable={false} style={[fill, { top: insets.top, bottom: okH, alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
            {/* めくれた瞬間にはじける輪（SSR以上。URは虹色の二重） */}
            {one.item.rarity >= 2
              ? [0, 1].slice(0, one.item.rarity === 3 ? 2 : 1).map((k) => (
                  <Animated.View
                    key={`rr${k}`}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      width: cw,
                      height: cw,
                      borderRadius: cw,
                      borderWidth: k ? 2 : 4,
                      borderColor: one.item.rarity === 3 ? (k ? '#8EF0C4' : '#FF9CC2') : oneGlow,
                      opacity: ring.interpolate({ inputRange: [0, 0.06, 1], outputRange: [0, 0.9, 0] }),
                      transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.5, k ? 1.9 : 2.5] }) }],
                    }}
                  />
                ))
              : null}
            <Animated.View style={{ width: cw, height: ch, opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }] }}>
              {/* 後ろの光（SR以上）。カードと同じ形の板を後ろに置き、その影をにじませてふちを光らせる */}
              {one.item.rarity >= 1 ? (
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 2,
                    top: 2,
                    width: cw - 4,
                    height: ch - 4,
                    borderRadius: cw * 0.05,
                    backgroundColor: oneGlow,
                    shadowColor: oneGlow,
                    shadowOpacity: 1,
                    shadowRadius: one.item.rarity >= 2 ? 30 : 18,
                    opacity: Animated.multiply(after1, pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.95] })),
                  }}
                />
              ) : null}
              <FlipFaces
                v={flip}
                w={cw}
                h={ch}
                back={
                  <FlatCard w={cw} h={ch}>
                    <CardBack w={cw} oshi={oshi} glow={oneGlow} />
                  </FlatCard>
                }
                front={
                  <HoloCard w={cw} h={ch} rarity={one.item.rarity} holo={holoFor(one.item.type)} onTap={armed ? () => tapEquip(session, one) : undefined}>
                    <GachaItemView item={one.item} oshi={oshi} w={cw} />
                    <Sweep v={after1} w={cw} h={ch} />
                  </HoloCard>
                }
              />
              {/* きらめき（SSR以上） */}
              {one.item.rarity >= 2 ? <Twinkles w={cw} h={ch} color={oneGlow} v={after1} rainbow={one.item.rarity === 3} /> : null}
            </Animated.View>
            <Animated.View style={{ alignItems: 'center', gap: 10, opacity: after1, transform: [{ translateY: after1.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
              <ItemCaption result={one} />
              <EquipDock item={one.item} oshi={oshi} session={session} armed={armed} width={Math.min(width - 24, 420)} />
            </Animated.View>
          </View>
        ) : null}

        {/* 10回の結果 */}
        {phase === 'list' ? <ResultGrid session={session} results={results} oshi={oshi} top={insets.top + 56} bottom={insets.bottom + 90} onOpen={setZoom} /> : null}

        {/* 閃光 */}
        <Animated.View pointerEvents="none" style={[fill, { backgroundColor: best === 3 ? '#FFFFFF' : glow, opacity: flash }]} />

        {/* 上：スキップ / 下：とじる */}
        {phase === 'charge' || phase === 'burst' ? (
          <SkipButton onPress={skip} />
        ) : (
          <OkButton onPress={onClose} />
        )}

        {zoom !== null ? <Zoom session={session} results={results} index={zoom} oshi={oshi} onIndex={setZoom} onClose={() => setZoom(null)} /> : null}
      </View>
  );
}

export function SkipButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="演出をスキップ" onPress={onPress} hitSlop={10} style={{ position: 'absolute', right: 16, top: insets.top + 10, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFFFFF22', borderWidth: 1, borderColor: '#FFFFFF55' }}>
      <Text style={{ color: '#FFF', fontWeight: '800' }}>スキップ ››</Text>
    </Pressable>
  );
}

/** 結果の下のOK。高さは okSpace */
export function OkButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 20 }}>
      <Pressable accessibilityRole="button" onPress={onPress} style={{ borderRadius: 999, overflow: 'hidden' }}>
        <LinearGradient colors={['#FFE9A3', '#F2C75C', '#D9A23A']} style={{ paddingVertical: 15, alignItems: 'center' }}>
          <Text style={{ color: '#4A2E00', fontWeight: '900', fontSize: 17 }}>OK</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

/** 1回の結果のカードの幅。カード・名前・装備の欄・OKが小さい iPhone でも重ならない大きさにする */
export function oneCardWidth(width: number, height: number, insets: { top: number; bottom: number }, item: GachaItem) {
  return Math.min(width * 0.72, 320, (height - insets.top - okSpace(insets) - dockHeight(equipArea(item)) - 112) / CARD_RATIO);
}
export const okSpace = (insets: { bottom: number }) => insets.bottom + 78;

/** 光の粒。star なら四方に光る星形（✦） */
function Spark({ s, color, star }: { s: number; color: string; star?: boolean }) {
  if (star) {
    return (
      <Text allowFontScaling={false} style={{ position: 'absolute', left: -s * 1.6, top: -s * 2.2, width: s * 3.2, textAlign: 'center', fontSize: s * 3.2, lineHeight: s * 4.4, color: '#FFFFFF', textShadowColor: color, textShadowRadius: s * 1.6 }}>
        ✦
      </Text>
    );
  }
  // 影を使わず、うすい大きな丸と芯の2枚で光って見せる（影は1コマごとに描き直しになり重い）
  return (
    <>
      <View style={{ position: 'absolute', left: -s * 1.3, top: -s * 1.3, width: s * 2.6, height: s * 2.6, borderRadius: s * 2, backgroundColor: color, opacity: 0.28 }} />
      <View style={{ position: 'absolute', left: -s / 2, top: -s / 2, width: s, height: s, borderRadius: s, backgroundColor: color }} />
    </>
  );
}

/** めくれた直後にカードの上を1回だけ走る光 */
function Sweep({ v, w, h }: { v: Animated.Value; w: number; h: number }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -h * 0.2,
        width: w * 0.45,
        height: h * 1.4,
        opacity: v.interpolate({ inputRange: [0, 0.1, 0.6, 0.75], outputRange: [0, 0.85, 0.85, 0], extrapolate: 'clamp' }),
        transform: [{ translateX: v.interpolate({ inputRange: [0, 0.7], outputRange: [-w * 0.6, w * 1.15], extrapolate: 'clamp' }) }, { rotate: '20deg' }],
      }}>
      <LinearGradient colors={['#FFFFFF00', '#FFFFFFCC', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/** カードのまわりでまたたく星 */
export function Twinkles({ w, h, color, v, rainbow }: { w: number; h: number; color: string; v: Animated.Value; rainbow?: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <>
      {TWINKLE.map((p, i) => {
        // 星ごとに光る時をずらす（0〜0.8の間で1回ずつ）
        const a = (i / TWINKLE.length) * 0.7;
        const inputRange = [0, a, a + 0.1, a + 0.2, 1];
        return (
          <Animated.View
            key={i}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: p.x * w,
              top: p.y * h,
              opacity: Animated.multiply(v, t.interpolate({ inputRange, outputRange: [0.15, 0.15, 1, 0.15, 0.15] })),
              transform: [{ scale: t.interpolate({ inputRange, outputRange: [0.5, 0.5, 1.2, 0.5, 0.5] }) }],
            }}>
            <Spark s={p.s} color={rainbow ? RAINBOW[i % 5] : color} star />
          </Animated.View>
        );
      })}
    </>
  );
}

const TWINKLE = [
  { x: -0.08, y: 0.06, s: 4 },
  { x: 1.07, y: 0.14, s: 5 },
  { x: 0.92, y: -0.04, s: 3 },
  { x: -0.06, y: 0.55, s: 3 },
  { x: 1.08, y: 0.62, s: 4 },
  { x: 0.1, y: 1.03, s: 5 },
  { x: 0.85, y: 1.04, s: 3 },
  { x: 0.5, y: -0.06, s: 3 },
];

/** カードのタップ。もう使っている物は、うっかり外れないよう何もしない（戻すのは下のボタンから） */
export function tapEquip(session: EquipSession, r: PullResult) {
  if (!session.stateOf(r.item).on) session.put(r.item);
}

export function ItemCaption({ result }: { result: PullResult }) {
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <RarityCrest r={result.item.rarity} size={16} />
        <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFF', fontSize: 19, fontWeight: '900' }}>{result.item.name}</Text>
        {result.isNew ? (
          <View style={{ backgroundColor: '#FF5C9A', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 11 }}>NEW</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text maxFontSizeMultiplier={1.2} style={{ color: '#BFE3FF', fontSize: 12 }}>{typeLabel(result.item)}・タップで装備、なぞると傾く</Text>
        {/* ダブりは、かけらになった数も出す（アイテムはそのまま使える） */}
        {result.shards ? (
          <View accessible accessibilityLabel={`ダブりのかけら${result.shards}個`} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <ShardIcon size={12} />
            <Text maxFontSizeMultiplier={1.2} style={{ color: '#C9FFF0', fontSize: 12, fontWeight: '800' }}>+{result.shards}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** 10回の結果。裏向きに並べてから左上から1枚ずつめくる。SSR以上は裏がレア度の色に光り、めくると光がはじける。タップで大きく */
function ResultGrid({ session, results, oshi, top, bottom, onOpen }: { session: EquipSession; results: PullResult[]; oshi?: GachaOshi; top: number; bottom: number; onOpen: (i: number) => void }) {
  const { width } = useWindowDimensions();
  const gap = GRID_GAP;
  const w = gridCardWidth(width);
  const h = w * CARD_RATIO;
  const [deal] = useState(() => results.map(() => new Animated.Value(0)));
  const [flips] = useState(() => results.map(() => new Animated.Value(0)));
  const [rings] = useState(() => results.map(() => new Animated.Value(0)));
  const [open, setOpen] = useState<boolean[]>(() => results.map(() => false));
  const [allOpen, setAllOpen] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const opened = useRef<boolean[]>(results.map(() => false));
  const sounds = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => sounds.current.forEach(clearTimeout), []);

  // めくる順番と溜めは、3Dの10回と同じ時間割を使う
  const [first] = useState(() => planTen(results.map((x) => x.item.rarity)));
  const plan = useRef(first);
  const from = useRef(0);
  /** 時間割の、いまの時刻（秒） */
  const clock = () => seconds() - from.current;
  const [teases] = useState(() => results.map(() => new Animated.Value(0)));
  const [front, setFront] = useState<number | null>(null);
  const [rained, setRained] = useState<boolean[]>(() => results.map(() => false));
  const started = useRef<boolean[]>(results.map(() => false));
  const tease = (i: number) => {
    const f = bigFlow(results[i].item.rarity, plan.current.brisk[i]);
    const at = (t: number, go: () => void) => sounds.current.push(setTimeout(() => opened.current[i] || go(), t * 1000));
    setFront(i);
    sfx(plan.current.brisk[i] ? 'open-tease-brisk' : 'open-tease', 0.75);
    Animated.timing(teases[i], { toValue: 1, duration: f.hold * 1000, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    f.beats.forEach((t, k) => at(t, () => touch(k === f.beats.length - 1 ? 'medium' : 'light')));
    if (f.rain !== null)
      at(f.rain, () => {
        setRained((x) => x.with(i, true));
        sfx('open-rise', 0.7);
        touch('heavy');
      });
    at(f.turn, () => flipOne(i));
  };
  /** 時間割どおりに、まだめくっていないカードを予約し直す */
  const arm = () => {
    timers.current.forEach(clearTimeout);
    timers.current = results.flatMap((_, i) =>
      started.current[i]
        ? []
        : setTimeout(
            () => {
              started.current[i] = true;
              if (plan.current.big[i]) tease(i);
              else flipOne(i);
            },
            Math.max(0, (plan.current.at[i] - clock()) * 1000),
          ),
    );
    const end = Math.max(...plan.current.at.map((a, i) => a + flipLength(plan.current, i)));
    timers.current.push(setTimeout(() => setAllOpen(true), (end - clock()) * 1000));
  };
  const tap = (i: number) => {
    if (started.current[i]) return;
    plan.current = tapTen(plan.current, i, clock());
    arm();
  };

  const flipOne = (i: number, fast = false) => {
    if (opened.current[i]) return;
    opened.current[i] = true;
    setOpen(opened.current.slice());
    const r = results[i].item.rarity;
    flipAnim(flips[i], fast).start();
    Animated.timing(teases[i], { toValue: 0, duration: 320, delay: fast ? 0 : 620, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    if (r >= 2) {
      rings[i].setValue(0);
      Animated.timing(rings[i], { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    if (fast) return;
    // めくる音の山は真横を向く所に、きらめきと手ごたえは表が見えた所に合わせる
    sounds.current.push(setTimeout(() => sfx('open-turn', 0.55), EDGE_MS - TURN_TOP_MS));
    if (r >= 2)
      sounds.current.push(
        setTimeout(() => {
          sfx('reveal', 0.6);
          Haptics.impactAsync(r === 3 ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        }, EDGE_MS),
      );
  };

  useEffect(() => {
    from.current = seconds() - first.leave[0];
    // 配る（裏向き）
    Animated.stagger(
      45,
      deal.map((d) => Animated.spring(d, { toValue: 1, friction: 7, tension: 80, useNativeDriver: true })),
    ).start();
    arm();
    return () => timers.current.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAll = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    sounds.current.push(setTimeout(() => sfx('open-turn', 0.8), FAST_EDGE_MS - TURN_TOP_MS));
    results.forEach((_, i) => flipOne(i, true));
    setAllOpen(true);
    setFront(null);
  };

  return (
    <View style={{ position: 'absolute', top, bottom, left: 16, right: 16, gap: 18, justifyContent: 'center' }}>
      <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 20, textAlign: 'center', letterSpacing: 2 }}>開封結果</Text>
      <Text style={{ color: '#BFE3FF', fontSize: 12, textAlign: 'center', marginTop: -12 }}>{allOpen ? 'タップで大きく表示・その場で装備' : 'タップでめくる'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {results.map((r, i) => {
          const rar = r.item.rarity;
          const g = glowOf(rar);
          // URも、めくる前は金のまま。溜めの最後に変わる
          const lit = rar === 3 && !rained[i] && !open[i] ? glowOf(2) : g;
          const backGlow = rar >= 2 ? lit : BACK_GLOW;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={open[i] ? `${GACHA_RARITIES[rar].label} ${r.item.name}${session.stateOf(r.item).on ? '、装備中' : ''}` : `${i + 1}枚目をめくる`}
              onPress={() => (open[i] ? onOpen(i) : tap(i))}
              style={{ zIndex: front === i ? 1 : 0 }}>
              <Animated.View
                style={{
                  width: w,
                  height: h,
                  opacity: deal[i],
                  transform: [{ translateY: deal[i].interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }, { scale: deal[i].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }, { scale: teases[i].interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }],
                }}>
                {/* 後ろの光（SSR以上） */}
                {rar >= 2 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 1,
                      top: 1,
                      width: w - 2,
                      height: h - 2,
                      borderRadius: w * 0.08,
                      backgroundColor: '#000',
                      shadowColor: lit,
                      shadowOpacity: 1,
                      shadowRadius: lit === g && rar === 3 ? 12 : 9,
                      // めくっている途中（カードが細いとき）は消す
                      opacity: flips[i].interpolate({ inputRange: [0, 0.3, 0.38, 0.62, 0.7, 1], outputRange: [1, 1, 0, 0, 1, 1], extrapolate: 'clamp' }),
                    }}
                  />
                ) : null}
                <FlipFaces
                  v={flips[i]}
                  w={w}
                  h={h}
                  back={
                    <FlatCard w={w} h={h}>
                      <CardBack w={w} oshi={oshi} glow={backGlow} />
                    </FlatCard>
                  }
                  front={
                    <SmallFace r={r} oshi={oshi} w={w} />
                  }
                />
                {/* めくったときにはじける輪（SSR以上） */}
                {rar >= 2 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: w / 2 - w * 0.5,
                      top: h / 2 - w * 0.5,
                      width: w,
                      height: w,
                      borderRadius: w,
                      borderWidth: 2,
                      borderColor: rar === 3 ? '#FFFFFF' : g,
                      opacity: rings[i].interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 1, 0] }),
                      transform: [{ scale: rings[i].interpolate({ inputRange: [0, 1], outputRange: [0.4, 2] }) }],
                    }}
                  />
                ) : null}
                {open[i] && session.stateOf(r.item).on ? <EquippedMark size={Math.min(20, w * 0.3)} /> : null}
                {r.isNew && open[i] ? (
                  <Animated.View style={{ position: 'absolute', right: -4, top: -6, backgroundColor: '#FF5C9A', borderRadius: 5, paddingHorizontal: 4, opacity: flips[i].interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }}>
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 9 }}>NEW</Text>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
      {allOpen ? (
        <RarityTotals results={results} />
      ) : (
        <OpenAllButton onPress={openAll} />
      )}
    </View>
  );
}

/** 10回の小さいカードの表 */
export function SmallFace({ r, oshi, w }: { r: PullResult; oshi?: GachaOshi; w: number }) {
  const h = w * CARD_RATIO;
  return (
    <>
      {r.item.rarity === 3 ? <UrRim w={w} h={h} /> : null}
      <FlatCard w={w} h={h}>
        <GachaItemView item={r.item} oshi={oshi} w={w} />
      </FlatCard>
    </>
  );
}

/** 出た枚数のまとめ */
export function RarityTotals({ results }: { results: PullResult[] }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
      {[3, 2, 1, 0].map((r) => {
        const n = results.filter((x) => x.item.rarity === r).length;
        return n ? (
          <View key={r} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <RarityCrest r={r as GachaRarity} size={12} />
            <Text style={{ color: '#FFF', fontWeight: '800' }}>×{n}</Text>
          </View>
        ) : null;
      })}
    </View>
  );
}

export function OpenAllButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999, backgroundColor: '#FFFFFF22', borderWidth: 1, borderColor: '#FFFFFF55' }}>
      <Text style={{ color: '#FFF', fontWeight: '800' }}>すべてめくる</Text>
    </Pressable>
  );
}

/** 10回の並びの、1枚の幅 */
export const GRID_GAP = 8;
export const gridCardWidth = (width: number) => (width - 32 - GRID_GAP * 4) / 5;

/** 1枚を大きく見る（前へ・次へ）。その場で装備もできる */
export function Zoom({ session, results, index, oshi, onIndex, onClose }: { session: EquipSession; results: PullResult[]; index: number; oshi?: GachaOshi; onIndex: (i: number) => void; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // カードの左右に前へ・次へ、下に名前と装備の欄。欄の高さはいちばん高い祭壇に合わせ、めくっても大きさが変わらないようにする
  const cw = Math.min(width - 124, 340, (height - insets.top - insets.bottom - 62 - dockHeight('altar') - 88 - 46) / CARD_RATIO);
  const r = results[index];
  const [photo, setPhoto] = useState(false);
  // 写真を選べるのは、いまいる推しで持っている推しグッズだけ
  const mine = session.data.oshis.find((o) => o.id === oshi?.id);
  const canPick = !!mine && r.item.type !== 'deco' && (ownedFor(session.data.gacha ?? newGachaState(), mine.id)[r.item.id] ?? 0) > 0;
  const armed = useArmed(index, 350);
  // ぱっと出さず、すっと手前に出す
  const [show] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(show, { toValue: 1, duration: 190, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [show]);
  const nav = (d: number) => {
    sfx('flip', 0.4);
    onIndex((index + d + results.length) % results.length);
  };
  return (
    <Animated.View style={[fill, { backgroundColor: '#020815F2', paddingTop: insets.top + 56, paddingBottom: insets.bottom + 6, alignItems: 'center', justifyContent: 'center', gap: 14, opacity: show }]}>
      <View style={{ width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        {results.length > 1 ? <RoundBtn label="‹" a11y="前へ" onPress={() => nav(-1)} /> : null}
        <HoloCard key={index} w={cw} h={cw * CARD_RATIO} rarity={r.item.rarity} holo={holoFor(r.item.type)} onTap={armed ? () => tapEquip(session, r) : undefined}>
          <GachaItemView item={r.item} oshi={oshi} w={cw} />
        </HoloCard>
        {results.length > 1 ? <RoundBtn label="›" a11y="次へ" onPress={() => nav(1)} /> : null}
      </View>
      <ItemCaption result={r} />
      {canPick ? <PhotoButton onPress={() => setPhoto(true)} /> : null}
      <View style={{ minHeight: dockHeight('altar') }}>
        <EquipDock key={index} item={r.item} oshi={oshi} session={session} armed={armed} width={Math.min(width - 24, 420)} />
      </View>
      {results.length > 1 ? (
        <Text style={{ position: 'absolute', top: insets.top + 20, color: '#BFE3FF', fontWeight: '800' }}>
          {index + 1} / {results.length}
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="とじる" onPress={onClose} style={{ position: 'absolute', right: 16, top: insets.top + 10, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF22', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '800' }}>×</Text>
      </Pressable>
      {photo && mine ? <GoodsPhotoEditor item={r.item} oshi={mine} onClose={() => setPhoto(false)} /> : null}
    </Animated.View>
  );
}

function RoundBtn({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: '#FFFFFF66', backgroundColor: '#FFFFFF1A', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFF', fontSize: 26, fontWeight: '700', marginTop: -3 }}>{label}</Text>
    </Pressable>
  );
}

/** 背景で回る放射光の向き */
const RAY_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);
const PARTS = Array.from({ length: 28 }, (_, i) => ({ a: (i / 28) * Math.PI * 2 + (i % 3) * 0.3, r: 0.45 + (i % 5) * 0.08, s: 3 + (i % 4) * 1.5 }));
