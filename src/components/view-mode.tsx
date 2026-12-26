// 全画面で「眺める」。入口のボタン、眺める画面の中身（3Dか平面の絵）、もどるボタンと案内。
// 眺める画面は別の画面（app/view.tsx）として開く。ふだんの画面の3D・見出し・タブの大きさは、眺めても変わらない。
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect } from 'expo-router';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, AppState, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { playSong } from '@/lib/song-player';
import { trail, useStallWatch } from '@/lib/trail';
import type { ThemeSong } from '@/lib/types';
import { awakeKeeper, clampFlat, zoomFlat, type Flat, type Size } from '@/lib/view-mode';

import { useReduceMotion } from './decor-art';
import { FocusStatusBar } from './focus-status-bar';
import type { AltarViewProps } from './gacha3d/altar3d';
import type { BagViewProps } from './gacha3d/bag3d';
import type { ViewSession } from './gacha3d/viewer';
import type { RoomViewProps } from './room3d';

const AltarFull = lazy(() => import('./gacha3d/altar3d').then((m) => ({ default: m.AltarFull })));
const BagFull = lazy(() => import('./gacha3d/bag3d').then((m) => ({ default: m.BagFull })));
const RoomFull = lazy(() => import('./room3d').then((m) => ({ default: m.RoomFull })));

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const AWAKE = 'view-mode';
/** 触らずに眺めていられる長さ。これを過ぎると動きを止め、画面が自動で消えるのも元に戻す */
export const REST_MS = 5 * 60_000;
/** ボタンと案内がうすくなるまで */
const HIDE_MS = 4500;
/** 3Dがこの時間で描けなければ、戻り方を知らせる */
const SLOW_MS = 10_000;

const ignore = () => {};

/** 何を眺めるか。押したときの飾りつけをそのまま渡す */
export type ViewTarget =
  | { kind: 'altar'; props: AltarViewProps }
  | { kind: 'bag'; props: BagViewProps }
  | { kind: 'room'; props: RoomViewProps; /** 流れていたテーマソング（眺めている間も続ける） */ song?: ThemeSong }
  /** 平面で表示しているとき。back は後ろに画面いっぱいに敷く物 */
  | { kind: 'flat'; node: ReactNode; back: ReactNode };

let target: ViewTarget | null = null;
let openedAt = 0;

/** 眺める画面を開く */
export function openView(t: ViewTarget) {
  // 続けて押しても、画面は1つだけ開く
  if (Date.now() - openedAt < 1200) return;
  openedAt = Date.now();
  target = t;
  trail(`眺める ${t.kind} を押した`);
  Haptics.selectionAsync().catch(ignore);
  router.push('/view');
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** 眺める画面。もどるボタンは3Dとは別に置き、3Dが動かなくてもいつでも押せる */
export function ViewScreen() {
  const [t] = useState(() => target);
  const win = useWindowDimensions();
  // 3Dの大きさは、開いたときの画面の大きさのまま変えない
  const [size] = useState<Size>(() => ({ w: win.width, h: win.height }));
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  const [phase, setPhase] = useState<'wait' | 'slow' | 'live' | 'failed'>(t?.kind === 'flat' ? 'live' : 'wait');
  // 3Dを開き直した回数
  const [attempt, setAttempt] = useState(0);
  const [resting, setResting] = useState(false);
  const [bright, setBright] = useState(true);
  const [reader, setReader] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const [awake] = useState(() =>
    awakeKeeper({
      on: () => void activateKeepAwakeAsync(AWAKE).catch(ignore),
      off: () => void deactivateKeepAwake(AWAKE).catch(ignore),
      onRest: () => setResting(true),
      restMs: REST_MS,
    }),
  );
  useStallWatch(true, '眺める');

  useEffect(() => {
    if (!t) leave();
  }, [t]);
  useEffect(() => {
    trail('眺める画面を開いた');
    AccessibilityInfo.isScreenReaderEnabled().then(setReader).catch(ignore);
    AccessibilityInfo.announceForAccessibility('全画面で眺めています。戻るには「もどる」を押します');
    return () => trail('眺める画面を閉じた');
  }, []);
  useFocusEffect(
    useCallback(() => {
      awake.open();
      return () => awake.close();
    }, [awake]),
  );
  // 前の画面が曲を止めたあとに、続きを流す（戻ったら前の画面が受け持つ）
  const song = t?.kind === 'room' ? t.song : undefined;
  useEffect(() => {
    if (!song) return;
    const timer = setTimeout(() => void playSong(song), 400);
    return () => clearTimeout(timer);
  }, [song]);
  useEffect(() => {
    if (phase !== 'wait') return;
    const timer = setTimeout(() => {
      trail('眺める 3Dがまだ描けない');
      setPhase('slow');
    }, SLOW_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const touch = useCallback(() => {
    setResting(false);
    awake.touch();
  }, [awake]);
  // アプリに戻ったときは、戻り方をもう一度はっきり見せる
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      setBright(true);
      touch();
    });
    return () => sub.remove();
  }, [touch]);
  // 絵が出てからしばらくすると案内を消し、もどるボタンはうすくする（消さないので、いつでも押せる）
  const show = bright || reader || phase !== 'live';
  useEffect(() => {
    Animated.timing(fade, { toValue: show ? 1 : 0, duration: show ? 180 : 600, useNativeDriver: true }).start();
    if (!show || reader || phase !== 'live') return;
    const timer = setTimeout(() => setBright(false), HIDE_MS);
    return () => clearTimeout(timer);
  }, [fade, show, reader, phase]);

  const session = useMemo<ViewSession>(
    () => ({
      size,
      still,
      resting,
      onTouch: touch,
      onTap: () => setBright((b) => !b),
      onFrame: () => setPhase('live'),
      onFail: (m) => {
        trail(`眺める 3Dの失敗 ${m.slice(0, 80)}`);
        setPhase('failed');
      },
    }),
    [size, still, resting, touch],
  );
  if (!t) return null;
  const flat = t.kind === 'flat';
  return (
    <View onAccessibilityEscape={leave} style={{ flex: 1, backgroundColor: '#07040C', overflow: 'hidden' }}>
      <FocusStatusBar light hidden />
      <View style={{ position: 'absolute', top: 0, left: 0, width: size.w, height: size.h }}>
        <Suspense key={attempt} fallback={null}>
          {phase === 'failed' ? null : t.kind === 'altar' ? (
            <AltarFull {...t.props} session={session} />
          ) : t.kind === 'bag' ? (
            <BagFull {...t.props} session={session} />
          ) : t.kind === 'room' ? (
            <RoomFull {...t.props} session={session} />
          ) : (
            <FlatViewer session={session} back={t.back}>
              {t.node}
            </FlatViewer>
          )}
        </Suspense>
      </View>
      {phase === 'live' ? null : (
        <View style={{ ...fill, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 18, backgroundColor: '#07040C' }}>
          <Text style={{ color: '#FFFFFFCC', fontWeight: '700', textAlign: 'center', lineHeight: 22 }}>
            {phase === 'wait' ? '準備しています…' : phase === 'slow' ? '準備に時間がかかっています。\n「もどる」で前の画面に戻れます。' : '全画面の3Dを開けませんでした。\n「もどる」で前の画面に戻れます。'}
          </Text>
          {phase === 'failed' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                trail('眺める もう一度開く');
                setAttempt((n) => n + 1);
                setPhase('wait');
              }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 22, borderRadius: 999, borderWidth: 1, borderColor: '#FFFFFF66' }}>
              <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontWeight: '800' }}>もう一度</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: Math.max(insets.bottom, 14) + 14, alignItems: 'center', opacity: fade }}>
        {phase === 'live' ? (
          <View style={{ backgroundColor: '#160F22CC', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10 }}>
            <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>{flat ? '2本指で拡大・なぞって動かす' : 'なぞって回す・2本指で寄る・2回タップで近くへ'}</Text>
          </View>
        ) : null}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', top: Math.max(insets.top, 14) + 6, right: 16, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="もどる"
          hitSlop={14}
          onPress={leave}
          style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#160F22CC', borderWidth: 1, borderColor: '#FFFFFF44', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontSize: 14, fontWeight: '800' }}>✕ もどる</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** 四すみのかぎ（全画面の印） */
function Corners({ size, color }: { size: number; color: string }) {
  const k = size * 0.36;
  const at = [
    { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2 },
    { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2 },
    { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2 },
    { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2 },
  ];
  return (
    <View style={{ width: size, height: size }}>
      {at.map((s, i) => (
        <View key={i} style={{ position: 'absolute', width: k, height: k, borderColor: color, ...s }} />
      ))}
    </View>
  );
}

/** 3D（または平面の絵）の右のすみに重ねる「眺める」ボタン。飾った物に重ならない方に置く */
export function ViewButton({ onPress, at = 'bottom' }: { onPress: () => void; at?: 'top' | 'bottom' }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="全画面で眺める"
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({ position: 'absolute', right: 12, [at]: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#160F22CC', borderWidth: 1, borderColor: '#FFFFFF55', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <Corners size={14} color="#FFFFFF" />
      <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>
        眺める
      </Text>
    </Pressable>
  );
}

/** 平面で表示しているときの全画面。2本指で拡大し、拡大した所をなぞって動かす */
function FlatViewer({ session, back, children }: { session: ViewSession; back: ReactNode; children: ReactNode }) {
  const { size } = session;
  const insets = useSafeAreaInsets();
  const [natural, setNatural] = useState<Size | null>(null);
  const [v] = useState(() => ({ scale: new Animated.Value(1), x: new Animated.Value(0), y: new Animated.Value(0) }));
  const now = useRef<Flat>({ scale: 1, x: 0, y: 0 });
  const from = useRef<{ f: Flat; at: { x: number; y: number }; fingers: number }>({ f: { scale: 1, x: 0, y: 0 }, at: { x: 0, y: 0 }, fingers: 0 });
  // 画面に入る、いちばん大きい倍率
  const fit = natural ? Math.min(size.w / natural.w, (size.h - insets.top - insets.bottom - 24) / natural.h) : 1;
  const content = natural ? { w: natural.w * fit, h: natural.h * fit } : size;
  const put = (f: Flat, smooth = false) => {
    now.current = f;
    for (const k of ['scale', 'x', 'y'] as const) {
      if (smooth) Animated.timing(v[k], { toValue: f[k], duration: 260, useNativeDriver: false }).start();
      else v[k].setValue(f[k]);
    }
  };
  const begin = (fingers: number, at = { x: 0, y: 0 }) => {
    session.onTouch();
    from.current = { f: now.current, at, fingers };
  };
  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    minDistance: 4,
    onActivate: () => begin(1),
    onUpdate: (e) => {
      const { f, fingers } = from.current;
      if (fingers === 1) put(clampFlat({ ...f, x: f.x + e.translationX, y: f.y + e.translationY }, content, size));
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onActivate: (e) => begin(2, { x: e.focalX, y: e.focalY }),
    onUpdate: (e) => {
      const { f, at, fingers } = from.current;
      if (fingers === 2) put(zoomFlat(f, f.scale * e.scale, at, { x: e.focalX, y: e.focalY }, content, size));
    },
  });
  const twice = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    onActivate: (e) => {
      begin(0);
      const p = { x: e.x, y: e.y };
      put(now.current.scale > 1.2 ? { scale: 1, x: 0, y: 0 } : zoomFlat(now.current, 2.4, p, { x: size.w / 2, y: size.h / 2 }, content, size), true);
    },
  });
  const once = useTapGesture({
    runOnJS: true,
    onActivate: () => {
      session.onTouch();
      session.onTap();
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, useExclusiveGestures(twice, once));
  return (
    <GestureDetector gesture={gesture}>
      <View style={{ ...fill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {back}
        <Animated.View pointerEvents="none" style={{ transform: [{ translateX: v.x }, { translateY: v.y }, { scale: v.scale }] }}>
          <View
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setNatural((n) => (n && Math.abs(n.w - width) < 1 && Math.abs(n.h - height) < 1 ? n : { w: width, h: height }));
            }}
            style={{ opacity: natural ? 1 : 0, transform: [{ scale: fit }] }}>
            {children}
          </View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
