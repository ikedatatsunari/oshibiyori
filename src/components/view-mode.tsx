// 全画面で「眺める」。入口のボタン、眺めている間の戻るボタンと案内、暗くしてから切り替える幕、平面の絵用の拡大。
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, AppState, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { awakeKeeper, clampFlat, zoomFlat, type Flat, type Size } from '@/lib/view-mode';

import type { ViewSession } from './gacha3d/viewer';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const AWAKE = 'view-mode';
/** 触らずに眺めていられる長さ。これを過ぎると動きを止め、画面が自動で消えるのも元に戻す */
export const REST_MS = 5 * 60_000;
/** ボタンと案内が自動で消えるまで */
const HIDE_MS = 4500;

const ignore = () => {};

/** 「眺める」の始まりと終わり。session を3Dに渡すと、その3Dが全画面用の動きになる */
export function useViewMode() {
  const { width: w, height: h } = useWindowDimensions();
  const [on, setOn] = useState(false);
  const [resting, setResting] = useState(false);
  const [controls, setControls] = useState(true);
  const [curtain] = useState(() => new Animated.Value(0));
  const reader = useRef(false);
  const busy = useRef(false);
  /** この画面が前に出ているか。離れたあとに幕の動きが終わっても、眺め始めない */
  const here = useRef(false);
  const timers = useRef<{ hide?: ReturnType<typeof setTimeout>; open?: ReturnType<typeof setTimeout> }>({});
  const [awake] = useState(() =>
    awakeKeeper({
      on: () => void activateKeepAwakeAsync(AWAKE).catch(ignore),
      off: () => void deactivateKeepAwake(AWAKE).catch(ignore),
      onRest: () => setResting(true),
      restMs: REST_MS,
    }),
  );

  const show = useCallback((v: boolean) => {
    clearTimeout(timers.current.hide);
    setControls(v);
    // 読み上げを使っているときは、戻るボタンを隠さない
    if (v && !reader.current) timers.current.hide = setTimeout(() => setControls(false), HIDE_MS);
  }, []);
  const touch = useCallback(() => {
    setResting(false);
    awake.touch();
  }, [awake]);

  // 画面を離れたとき・片付いたときは、幕の途中でも必ず終わりにする
  useFocusEffect(
    useCallback(() => {
      const t = timers.current;
      here.current = true;
      return () => {
        here.current = false;
        clearTimeout(t.hide);
        clearTimeout(t.open);
        curtain.stopAnimation();
        curtain.setValue(0);
        busy.current = false;
        awake.close();
        setOn(false);
      };
    }, [awake, curtain]),
  );

  // 幕を下ろしてから、画面の広さを変える
  const change = (next: boolean) => {
    if (busy.current || !here.current) return;
    busy.current = true;
    Haptics.selectionAsync().catch(ignore);
    Animated.timing(curtain, { toValue: 1, duration: 160, useNativeDriver: true }).start(({ finished }) => {
      // 途中で離れると finished = false で呼ばれる。すぐ戻ってきていても、眺め始めない
      if (!finished || !here.current) {
        busy.current = false;
        return;
      }
      setOn(next);
      if (next) {
        show(true);
        setResting(false);
        awake.open();
      } else awake.close();
      timers.current.open = setTimeout(() => {
        busy.current = false;
        Animated.timing(curtain, { toValue: 0, duration: 520, useNativeDriver: true }).start();
      }, 180);
    });
  };

  useEffect(() => {
    if (!on) return;
    const t = timers.current;
    AccessibilityInfo.isScreenReaderEnabled()
      .then((v) => {
        reader.current = v;
        show(true);
      })
      .catch(ignore);
    AccessibilityInfo.announceForAccessibility('全画面で眺めています。戻るには「もどる」を押します');
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        // アプリに戻ったときは、眺めている所のまま、戻り方をもう一度見せる
        show(true);
        touch();
      }
    });
    return () => {
      sub.remove();
      clearTimeout(t.hide);
    };
  }, [on, show, touch]);

  const tap = useCallback(() => show(!controls || reader.current), [show, controls]);
  const session = useMemo<ViewSession | null>(() => (on ? { size: { w, h }, resting, onTouch: touch, onTap: tap } : null), [on, w, h, resting, touch, tap]);
  return { on, session, controls, curtain, enter: () => change(true), exit: () => change(false) };
}
export type ViewMode = ReturnType<typeof useViewMode>;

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

/** 眺めている間に重ねる、戻るボタンと使い方。しばらくすると消え、画面をタップするとまた出る */
export function ViewOverlay({ view, flat = false }: { view: ViewMode; flat?: boolean }) {
  const insets = useSafeAreaInsets();
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    Animated.timing(fade, { toValue: view.controls ? 1 : 0, duration: view.controls ? 180 : 450, useNativeDriver: true }).start();
  }, [fade, view.controls]);
  return (
    <>
      {view.on ? (
        <Animated.View pointerEvents={view.controls ? 'box-none' : 'none'} style={{ ...fill, opacity: fade }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="もどる"
            hitSlop={12}
            onPress={view.exit}
            style={({ pressed }) => ({ position: 'absolute', top: Math.max(insets.top, 14) + 6, right: 16, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 16, borderRadius: 999, backgroundColor: '#160F22CC', borderWidth: 1, borderColor: '#FFFFFF44', transform: [{ scale: pressed ? 0.95 : 1 }] })}>
            <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontSize: 14, fontWeight: '800' }}>✕ もどる</Text>
          </Pressable>
          <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: Math.max(insets.bottom, 14) + 14, alignItems: 'center' }}>
            <View style={{ backgroundColor: '#160F22CC', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10, gap: 3 }}>
              <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>{flat ? '2本指で拡大・なぞって動かす' : 'なぞって回す・2本指で寄る・2回タップで近くへ'}</Text>
              <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFFFFFBB', fontSize: 12, textAlign: 'center' }}>画面をタップすると「もどる」が出ます</Text>
            </View>
          </View>
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" style={{ ...fill, backgroundColor: '#07040C', opacity: view.curtain }} />
    </>
  );
}

/** 平面で表示しているときの全画面。2本指で拡大し、拡大した所をなぞって動かす */
export function FlatViewer({ session, back, children }: { session: ViewSession; /** 後ろに画面いっぱいに敷く物 */ back: ReactNode; children: ReactNode }) {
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
