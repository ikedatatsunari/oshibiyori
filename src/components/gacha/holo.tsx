// なぞると傾いて光るカード（ホロ・光の帯・ラメ）。新しいネイティブ部品なしで、グラデーションの重ね合わせで作る
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { useReduceMotion } from '@/components/decor-art';
import { Glint } from '@/components/gacha/card-frame';
import type { GachaRarity } from '@/lib/gacha/catalog';

const SFX = {
  charge: require('../../../assets/gacha/charge.wav'),
  burst: require('../../../assets/gacha/burst.wav'),
  reveal: require('../../../assets/gacha/reveal.wav'),
  ur: require('../../../assets/gacha/ur.wav'),
  flip: require('../../../assets/gacha/flip.wav'),
  // 3Dの開封演出
  'open-rise': require('../../../assets/gacha/open-rise.wav'),
  'open-step': require('../../../assets/gacha/open-step.wav'),
  'open-hush': require('../../../assets/gacha/open-hush.wav'),
  'open-boom': require('../../../assets/gacha/open-boom.wav'),
  'open-tape': require('../../../assets/gacha/open-tape.wav'),
  'open-shine': require('../../../assets/gacha/open-shine.wav'),
  'open-turn': require('../../../assets/gacha/open-turn.wav'),
  'open-ur': require('../../../assets/gacha/open-ur.wav'),
};
export type SfxName = keyof typeof SFX;
const players: Partial<Record<SfxName, AudioPlayer>> = {};

/** 効果音（消音スイッチ中は鳴らない） */
export function sfx(name: SfxName, volume = 0.8) {
  try {
    const p = (players[name] ??= createAudioPlayer(SFX[name]));
    p.volume = volume;
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // 音が出せなくても演出は続ける
  }
}

/** 鳴らす前に用意しておく（鳴らす瞬間に読み込むと、音が遅れて絵も一瞬止まる） */
export function warmSfx(names: SfxName[]) {
  for (const n of names) {
    try {
      players[n] ??= createAudioPlayer(SFX[n]);
    } catch {
      // 音が出せなくても演出は続ける
    }
  }
}

/** 鳴っている音を止める（演出を飛ばしたとき） */
export function hushSfx(names: SfxName[]) {
  for (const n of names) {
    try {
      players[n]?.pause();
    } catch {
      // 止められなくても、数秒で終わる
    }
  }
}

const HOLO = [0, 0.13, 0.22, 0.33];
/** 触っていないときのホロの強さ（触っているときに対して） */
const HOLO_IDLE = 0.3;

/** まとめて描く絵のまわりにとる透明な余白（pt） */
const FLAT_PAD = 2;

/**
 * カードの絵を1枚の絵にまとめて描く（iOSのラスタライズ）。
 * 傾けたり回したりすると、iOSは中の線・ふち・文字を1つずつ斜めに描くため、ふちがギザギザにちらつく。
 * 1枚の絵にしてから傾けると、なめらかに補間される。まわりに透明な余白をとって、外側のふちもなめらかにする。
 * 親は w × h の大きさにしておく（この部品は余白の分だけ外にはみ出して置く）。
 */
export function FlatCard({ w, h, r, children }: { w: number; h: number; r?: number; children: ReactNode }) {
  return (
    <View
      collapsable={false}
      shouldRasterizeIOS
      pointerEvents="none"
      style={{ position: 'absolute', left: -FLAT_PAD, top: -FLAT_PAD, width: w + FLAT_PAD * 2, height: h + FLAT_PAD * 2, padding: FLAT_PAD }}>
      <View style={{ width: w, height: h, borderRadius: r ?? w * 0.05, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}
/**
 * 立体に傾ける・めくる部品を入れる台。
 * iOSは、立体に傾けた層を「同じ親の中のほかの層」と奥行きでぶつけて描く。
 * 親が描画上まとめて省かれると、カードの奥側の半分が全画面の背景や暗幕の後ろに回って消える（半分だけ見える不具合）。
 * この台は必ず1枚の層として残し（collapsable=false）、傾けた層の相手をこの台の中だけにする。
 */
export function Stage3D({ w, h, children }: { w?: number; h?: number; children: ReactNode }) {
  return (
    <View collapsable={false} style={w !== undefined && h !== undefined ? { width: w, height: h } : undefined}>
      {children}
    </View>
  );
}
const RIM: [string, string, ...string[]] = ['#FF7AB6', '#FFD36B', '#8EF0C4', '#6CC4FF', '#C49CFF', '#FF7AB6', '#FFD36B', '#8EF0C4', '#6CC4FF', '#C49CFF', '#FF7AB6'];

/**
 * URだけの虹色のふち。カードの外側に細い輪をとり、中で虹のグラデーションをゆっくり回して色が流れるように見せる。
 * カードと同じ親の中で、カードより先（後ろ）に置く。画像は使わない。
 */
export function UrRim({ w, h, r }: { w: number; h: number; r?: number }) {
  const [spin] = useState(() => new Animated.Value(0));
  // 「視差効果を減らす」のときは回さない（虹色のふちは止まったまま出す）
  const reduce = useReduceMotion();
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, reduce]);
  const t = Math.max(2, Math.round(w * 0.016));
  const rr = (r ?? w * 0.05) + t;
  const d = Math.hypot(w, h) + t * 2;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -t, top: -t, width: w + t * 2, height: h + t * 2, borderRadius: rr, overflow: 'hidden' }}>
      <Animated.View
        style={{ position: 'absolute', left: (w + t * 2 - d) / 2, top: (h + t * 2 - d) / 2, width: d, height: d, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <LinearGradient colors={RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/**
 * 裏 → 表にめくる。v は 0（裏）→ 0.5（真横）→ 1（表）。1を少し越えると表が行き過ぎて戻る（ばねの揺れ）。
 * 表と裏はそれぞれ「台」に入った1枚の層なので、めくっている途中も絵が欠けない。
 */
export function FlipFaces({ v, w, h, back, front }: { v: Animated.Value; w: number; h: number; back: ReactNode; front: ReactNode }) {
  const backRot = v.interpolate({ inputRange: [0, 0.5], outputRange: ['0deg', '90deg'], extrapolate: 'clamp' });
  const frontRot = v.interpolate({ inputRange: [0.5, 1], outputRange: ['-90deg', '0deg'], extrapolateLeft: 'clamp' });
  // 見る距離はカードの幅に合わせる（小さいカードに遠い距離を使うと、めくりが横に縮むだけに見える）
  const perspective = Math.round(w * 2.6);
  // 手前に来る辺が大きく見えて隣のカードに重ならないよう、真横のあたりで少し小さくする
  const mid = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.84, 1], extrapolate: 'clamp' });
  return (
    <Stage3D w={w} h={h}>
      <Animated.View
        pointerEvents="none"
        style={{ position: 'absolute', width: w, height: h, backfaceVisibility: 'hidden', opacity: v.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0], extrapolate: 'clamp' }), transform: [{ perspective }, { rotateY: backRot }, { scale: mid }] }}>
        {back}
      </Animated.View>
      <Animated.View
        style={{ position: 'absolute', width: w, height: h, backfaceVisibility: 'hidden', opacity: v.interpolate({ inputRange: [0, 0.499, 0.5, 1], outputRange: [0, 0, 1, 1], extrapolate: 'clamp' }), transform: [{ perspective }, { rotateY: frontRot }, { scale: mid }] }}>
        {front}
      </Animated.View>
    </Stage3D>
  );
}

/** 裏 → 表のめくり（前半は速く、後半はばねで少し行き過ぎて止まる） */
export function flipAnim(v: Animated.Value, fast = false) {
  return Animated.sequence([
    Animated.timing(v, { toValue: 0.5, duration: fast ? 140 : 200, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    Animated.spring(v, { toValue: 1, friction: fast ? 7 : 6, tension: fast ? 90 : 60, useNativeDriver: true }),
  ]);
}

/** 軽いタップとみなす長さ（ミリ秒）と、指が動いてよい幅（pt）。これより長い・大きいときは、傾けて遊んでいる */
const TAP_MS = 300;
const TAP_MOVE = 8;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/** 傾き・ホロ・光の帯をまとめたカード */
export function HoloCard({
  w,
  h,
  rarity,
  children,
  interactive = true,
  idle = true,
  radius,
  holo = 1,
  onTap,
}: {
  w: number;
  h: number;
  rarity: GachaRarity;
  children: ReactNode;
  interactive?: boolean;
  /** 触っていないときにゆっくり揺れる */
  idle?: boolean;
  radius?: number;
  /** ホロの強さ（写真が白っぽくなるアイテムは弱める） */
  holo?: number;
  /** なぞらずに、軽く押して離したとき */
  onTap?: () => void;
}) {
  const down = useRef({ x: 0, y: 0, at: 0 });
  const [tx] = useState(() => new Animated.Value(0));
  const [ty] = useState(() => new Animated.Value(0));
  // 指で触っている間は1、離すと0。ホロと光の帯は触って傾けている間だけ強くする
  const [touch] = useState(() => new Animated.Value(0));
  const loop = useRef<Animated.CompositeAnimation | null>(null);
  // 「視差効果を減らす」のときは、触っていない間のゆれをしない（指で傾けるのはそのまま）
  const reduce = useReduceMotion();

  const startIdle = () => {
    if (!idle || reduce) return;
    loop.current?.stop();
    loop.current = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(tx, { toValue: 0.45, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(ty, { toValue: -0.25, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
        Animated.parallel([
          Animated.timing(tx, { toValue: -0.45, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(ty, { toValue: 0.25, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      ]),
    );
    loop.current.start();
  };

  useEffect(() => {
    if (reduce) {
      tx.setValue(0);
      ty.setValue(0);
    }
    startIdle();
    return () => loop.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idle, reduce]);

  const pan = usePanGesture({
    runOnJS: true,
    enabled: interactive,
    minDistance: 0,
    onBegin: (e) => {
      down.current = { x: e.x, y: e.y, at: Date.now() };
      loop.current?.stop();
      // SSR以上は触れた瞬間に軽く手ごたえ
      if (rarity >= 2) Haptics.selectionAsync().catch(() => {});
      Animated.timing(touch, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    },
    onUpdate: (e) => {
      tx.setValue(clamp((e.x / w) * 2 - 1));
      ty.setValue(clamp((e.y / h) * 2 - 1));
    },
    onFinalize: (e) => {
      if (onTap && !e.canceled && Date.now() - down.current.at < TAP_MS && Math.hypot(e.x - down.current.x, e.y - down.current.y) < TAP_MOVE) onTap();
      Animated.timing(touch, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
      Animated.parallel([
        Animated.spring(tx, { toValue: 0, friction: 5, useNativeDriver: true }),
        Animated.spring(ty, { toValue: 0, friction: 5, useNativeDriver: true }),
      ]).start(({ finished }) => {
        // カードが閉じて途中で止まったときは、ゆれを再開しない（閉じたあとも動き続けるため）
        if (finished) startIdle();
      });
    },
  });

  const rotateY = tx.interpolate({ inputRange: [-1, 1], outputRange: ['-16deg', '16deg'] });
  const rotateX = ty.interpolate({ inputRange: [-1, 1], outputRange: ['12deg', '-12deg'] });
  // 帯の層は幅 2.4w。どちらに傾けても端がカードの中に入らない範囲で動かす
  const holoX = tx.interpolate({ inputRange: [-1, 1], outputRange: [-w * 1.4, 0] });
  const holoY = ty.interpolate({ inputRange: [-1, 1], outputRange: [-h * 0.4, 0] });
  const shineX = tx.interpolate({ inputRange: [-1, 1], outputRange: [-w * 1.1, w * 1.1] });
  const r = radius ?? w * 0.05;
  const holoOpacity = HOLO[rarity] * holo;
  // 触っていないときは弱く（絵が白くかすまないように）。触って傾けている間は元の強さ
  const holoLive = touch.interpolate({ inputRange: [0, 1], outputRange: [holoOpacity * HOLO_IDLE, holoOpacity] });
  const shineLive = touch.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.38] });

  return (
    <Stage3D w={w} h={h}>
      <GestureDetector gesture={pan}>
        <Animated.View style={{ width: w, height: h, transform: [{ perspective: 900 }, { rotateX }, { rotateY }] }}>
          <Animated.View
            style={{
              position: 'absolute',
              left: 6,
              right: 6,
              top: 10,
              bottom: -4,
              borderRadius: r,
              backgroundColor: '#000',
              opacity: 0.35,
              transform: [{ translateX: Animated.multiply(tx, -10) }, { translateY: Animated.multiply(ty, -6) }],
            }}
          />
          {/* URは虹色のふち */}
          {rarity === 3 ? <UrRim w={w} h={h} r={r} /> : null}
          {/* カードの絵（1枚の絵にまとめてから傾ける） */}
          <FlatCard w={w} h={h} r={r}>
            {children}
          </FlatCard>
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: w, height: h, borderRadius: r, overflow: 'hidden' }}>
            {/* ホロ（虹色を色覆い焼きで重ねる） */}
            {holoOpacity > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={{ position: 'absolute', top: 0, left: 0, width: w * 2.4, height: h * 1.4, opacity: holoLive, mixBlendMode: 'color-dodge', transform: [{ translateX: holoX }, { translateY: holoY }] }}>
                {/* 虹の帯のあいだを黒（色覆い焼きでは何も変えない）にして、帯だけが光る。絵全体に白い膜がかからない */}
                <LinearGradient colors={HOLO_BANDS} locations={HOLO_STOPS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }} style={{ flex: 1 }} />
              </Animated.View>
            ) : null}
            {/* 光の帯 */}
            <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -h * 0.2, width: w * 0.55, height: h * 1.4, transform: [{ translateX: shineX }, { rotate: '18deg' }], opacity: shineLive, mixBlendMode: 'screen' }}>
              <LinearGradient colors={['#FFFFFF00', '#FFFFFFAA', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
            </Animated.View>
            {/* きらめき（SSR以上）。傾きに合わせて順に光る十字の星。影なしで軽い */}
            {rarity >= 2
              ? GLITTER.map((g, i) => (
                  <Animated.View
                    key={i}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: g.x * w - g.s / 2,
                      top: g.y * h - g.s / 2,
                      width: g.s,
                      height: g.s,
                      opacity: tx.interpolate({ inputRange: [-1, g.p - 0.3, g.p, g.p + 0.3, 1], outputRange: [0, 0, 1, 0, 0], extrapolate: 'clamp' }),
                      transform: [{ scale: tx.interpolate({ inputRange: [-1, g.p - 0.3, g.p, g.p + 0.3, 1], outputRange: [0.4, 0.4, 1, 0.4, 0.4], extrapolate: 'clamp' }) }],
                    }}>
                    <Glint s={g.s} />
                  </Animated.View>
                ))
              : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </Stage3D>
  );
}

const HOLO_BANDS: [string, string, ...string[]] = ['#000000', '#FF7AB6', '#000000', '#FFD36B', '#000000', '#8EF0C4', '#000000', '#6CC4FF', '#000000', '#C49CFF', '#000000', '#FF7AB6', '#000000'];
const HOLO_STOPS: [number, number, ...number[]] = [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72, 0.8, 0.88, 1];

// 決まった位置のきらめき（傾きに合わせて順に光る）
const GLITTER = Array.from({ length: 14 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.678;
  const fx = a - Math.floor(a);
  const fy = b - Math.floor(b);
  return { x: 0.06 + fx * 0.88, y: 0.05 + fy * 0.8, s: 10 + (i % 3) * 6, p: fx * 1.4 - 0.7 };
});
