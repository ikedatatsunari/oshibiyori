// 開封演出の入口。3Dで見せるか、平面で見せるかを決める。
// 引いた物は、ここへ来る前にもう保存されている（gacha/index.tsx の doPull）。演出の途中でアプリが閉じても失われない。
import { modelId } from 'expo-device';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Modal, useWindowDimensions, View } from 'react-native';

import { Load3DBoundary } from '@/components/gacha3d/use3d';
import type { PullResult } from '@/lib/gacha/engine';
import { createGlGuard, useGlStart } from '@/lib/gl-guard';
import { startQuality } from '@/lib/gl-quality';
import { trail } from '@/lib/trail';

import { GLOW_IMG } from './card-frame';
import { oshiMain, type GachaOshi } from './items';
import { FlatOpen } from './open-sequence';

// three.js は、3Dで見せるときだけ読み込む
const loadOne = () => import('./open-show-view');
const loadTen = () => import('./open-ten-view');
const Show3D = lazy(loadOne);
const Ten3D = lazy(loadTen);

/** ガチャの画面を開いて少ししたら、3Dの演出の部品を読んでおく（引いてから読むと、そのぶん始まりが遅れる） */
export function warmOpening() {
  if (startQuality(modelId) !== 'high') return () => {};
  const t = setTimeout(() => void Promise.all([loadOne(), loadTen()]).catch(() => {}), 1200);
  return () => clearTimeout(t);
}

type Props = { results: PullResult[]; oshi?: GachaOshi; /** 下の画面の背景まで溶け終わった。ここで OpenSequence を外し、下の画面の中身を出す */ onClose: () => void };
/**
 * 閉じ方: 開封の画面の上に「下の画面とまったく同じ背景」（backdrop）が浮かんできて、覆いきってから画面を外す。外す前と後で見える物が同じなので、切り替わりが見えない。
 * 開封の画面と下の画面の中身は、同時に見せない（重なると二重にちらついて見える）。
 * onCover: 開封の画面が覆いきった。下の中身を隠す。onLeave: 閉じ始めた。隠したまま、次に見せる中身に替えておく
 */
type Cover = { backdrop: ReactNode; onCover?: () => void; onLeave?: () => void };
const MELT_MS = 240;

/** 演出は短いので、最初のコマから2.5秒見せて離れれば、うまく動いたとみなす */
const guard = createGlGuard('gacha-open', 2500);

/** 開封ごとに key を変えて作り直す */
export function OpenSequence({ results, oshi, backdrop, onClose, onCover, onLeave }: Props & Cover) {
  const [back] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  const [melting, setMelting] = useState(false);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    onLeave?.();
    setMelting(true);
  };
  const closed = useRef(onClose);
  useEffect(() => {
    closed.current = onClose;
  });
  useEffect(() => {
    if (!melting) return;
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      closed.current();
    };
    // 時計ではなく、最後のコマが出た知らせで外す（混んで遅れても、途中で外さない）。知らせが来ないときだけ時間で閉じる
    Animated.timing(back, { toValue: 1, duration: MELT_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(({ finished }) => finished && end());
    const t = setTimeout(end, MELT_MS + 600);
    return () => {
      over = true;
      clearTimeout(t);
    };
  }, [melting, back]);
  const p = { results, oshi, onClose: close };
  const [glow] = useState(() => ({ v: new Animated.Value(0), from: Date.now() }));
  const wait = <Waiting glow={glow} color={oshiMain(oshi)} />;
  // 「視差効果を減らす」は少し遅れて届く。届く前に3Dを始めないよう、決まるまで待つ
  const [calm, setCalm] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((v) => live && setCalm(v));
    return () => {
      live = false;
    };
  }, []);
  // iPhone XR・XS より前の機種は、はじめから平面で見せる
  const wants3D = startQuality(modelId) === 'high';
  return (
    <Modal
      visible
      transparent
      animationType={melting ? 'none' : 'fade'}
      onShow={() => {
        if (!closing.current) onCover?.();
      }}
      onRequestClose={close}
      statusBarTranslucent>
      <View accessibilityViewIsModal pointerEvents={melting ? 'none' : 'auto'} style={{ flex: 1, backgroundColor: '#03040E' }}>
        {!wants3D || calm ? <FlatOpen {...p} /> : calm === null ? <View style={{ flex: 1 }}>{wait}</View> : <Try3D {...p} glow={glow} />}
        {/* はじめから置いて、絵を読み終えておく */}
        <Animated.View pointerEvents="none" style={[fill, { opacity: back }]}>
          {backdrop}
        </Animated.View>
      </View>
    </Modal>
  );
}

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 幕の光の進みぐあい（0〜1、時間どおり）と、始めた時刻 */
type Glow = { v: Animated.Value; from: number };
const GLOW_MS = 3000;
/** だんだんゆっくりふくらむ */
const SWELL = [0, 0.1, 0.2, 0.35, 0.5, 0.7, 1];
const swell = (f: (p: number) => number) => ({ inputRange: SWELL, outputRange: SWELL.map((t) => f(1 - (1 - t) ** 3)) });
const GLOW_OPACITY = swell((p) => (p < 0.6 ? p / 1.2 : 0.35 + p / 4));
const GLOW_SCALE = swell((p) => 0.35 + 0.65 * p);

/** 3Dの用意ができるまでの幕。真っ暗で待たせず、推し色の光がふくらんでいく。lift で上がる */
function Waiting({ glow, lift, color }: { glow: Glow; lift?: Animated.Value; color: string }) {
  const { width } = useWindowDimensions();
  // 幕は用意が進むたびに作り直される。作り直すと動きが止まるので、始めてからの時間で続きから動かす
  useLayoutEffect(() => {
    const t = Math.min(1, (Date.now() - glow.from) / GLOW_MS);
    glow.v.setValue(t);
    Animated.timing(glow.v, { toValue: 1, duration: GLOW_MS * (1 - t), easing: Easing.linear, useNativeDriver: true }).start();
  }, [glow]);
  const s = width * 1.1;
  return (
    <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#03040E', alignItems: 'center', justifyContent: 'center', opacity: lift ? lift.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1 }]}>
      <Animated.View style={{ width: s, height: s, opacity: glow.v.interpolate(GLOW_OPACITY), transform: [{ scale: glow.v.interpolate(GLOW_SCALE) }] }}>
        <Image source={GLOW_IMG} style={{ width: s, height: s, tintColor: color }} />
      </Animated.View>
    </Animated.View>
  );
}

function Try3D({ glow, ...p }: Props & { glow: Glow }) {
  const [lift] = useState(() => new Animated.Value(0));
  const onStart = useCallback(() => Animated.timing(lift, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(), [lift]);
  const wait = <Waiting glow={glow} lift={lift} color={oshiMain(p.oshi)} />;
  const { state, ready, fail } = useGlStart(guard);
  // 3Dがやめになったとき、もう演出を見終わっていれば（飛ばしていれば）結果から見せる
  const [seen, setSeen] = useState(false);
  // この端末では遅い・始まらない。落ちたわけではないので、見張りの回数には数えない
  const [flat, setFlat] = useState(false);
  const giveUp = useCallback((why: string) => {
    trail(`3Dの開封をやめて平面にした（${why}）`);
    setFlat(true);
  }, []);
  const onSeen = useCallback(() => setSeen(true), []);
  if (flat || state === 'broken') return <FlatOpen {...p} instant={seen} />;
  return (
    <View style={{ flex: 1, backgroundColor: '#03040E' }}>
      {state === 'on' ? (
        <Load3DBoundary onFail={fail}>
          <Suspense fallback={wait}>
            {p.results.length > 1 ? (
              <Ten3D {...p} wait={wait} onReady={ready} onStart={onStart} onFail={fail} onGiveUp={giveUp} onSeen={onSeen} />
            ) : (
              <Show3D result={p.results[0]} oshi={p.oshi} onClose={p.onClose} wait={wait} onReady={ready} onStart={onStart} onFail={fail} onGiveUp={giveUp} onSeen={onSeen} />
            )}
          </Suspense>
        </Load3DBoundary>
      ) : (
        wait
      )}
    </View>
  );
}
