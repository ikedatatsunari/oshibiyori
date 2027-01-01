// 動く3Dのアイテムを画面に出す部品。
// 前もってきれいに描いた立体のコマを1枚に並べておき、窓の中でその絵をずらして見せる。
// 位置をずらして、となりのコマと重ねるだけなので、その場で3Dを描くより軽く、熱も電池も使いにくい。
// 動かすのは <Live3D> で囲んだ画面だけ。一覧・画像の書き出しなど、ほかの場所は止まった絵になる
import { Asset } from 'expo-asset';
import { modelId } from 'expo-device';
import { Image, type ImageRef } from 'expo-image';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, Easing, PixelRatio, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { holdUntilGl } from '@/lib/gl-open';
import { startQuality } from '@/lib/gl-quality';
import { blendTable, sheetScale, type StillLoads } from '@/lib/item3d';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useVisible } from '@/lib/use-visible';

import type { Loop3DAsset } from './item3d-assets';

const Live = createContext(false);
/** 画面が隠れたので止めているだけ。もどったら、止まった所から続ける */
const Paused = createContext(false);
/** 動く絵を出しておいてよいか。画面が隠れてからも、切り替えの動きが終わるまでは出しておく */
const Keep = createContext(false);
/** 写し取る前に、止まった絵が読み終わるのを待つ（開封の3Dのカードの表） */
const Loads = createContext<StillLoads | null>(null);
export const StillLoadsScope = Loads.Provider;
/** 動かしてよい場所か */
export const useLive3D = () => use(Live);
/** 動く絵を出しておいてよいか（動かしている間と、画面が隠れてすぐの間） */
export const useKeep3D = () => use(Keep);

/** 画面が隠れてから、動く絵を外すまでの時間。画面の切り替えの動きの間に、絵が替わるのを見せない */
const HOLD_MS = 450;

/** 見えている間と、隠れてから少しの間 true。通知を開いただけのとき（アプリの絵が見えている）は外さない */
function useHeld(visible: boolean) {
  const [held, setHeld] = useState(visible);
  if (visible && !held) setHeld(true);
  useEffect(() => {
    if (visible) return;
    // 通知を開いただけなら、時間が来ても持ったまま。3Dの画面へ移るときは、すぐ手放す
    const stop = holdUntilGl(HOLD_MS, () => {
      if (AppState.currentState !== 'inactive') setHeld(false);
    });
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') setHeld(false);
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [visible]);
  return visible || held;
}

/**
 * この中の3Dのアイテムを動かす。「視差効果を減らす」がオンのとき・古い機種では、止まった絵のまま。
 * 画面が見えていないときは、その場で止めて、もどったら続きから動かす。
 * on=false で一時的に止める（画像に保存するときなど。はじめの並びにもどす）
 */
export function Live3D({ on = true, children }: { on?: boolean; children: ReactNode }) {
  const visible = useVisible();
  const held = useHeld(visible);
  const reduce = useReduceMotion();
  const can = on && !reduce && startQuality(modelId) === 'high';
  return (
    <Live value={can && visible}>
      <Paused value={can && !visible}>
        <Keep value={can && held}>{children}</Keep>
      </Paused>
    </Live>
  );
}

/** Live3D の中の一部だけを止める（on=false） */
export function Allow3D({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <Live value={use(Live) && on}>
      <Paused value={use(Paused) && on}>
        <Keep value={use(Keep) && on}>{children}</Keep>
      </Paused>
    </Live>
  );
}

// ブラウザの部品は、true のままだと繰り返しが1回で終わる
const NATIVE = Platform.OS !== 'web';

/** 0〜1 をくり返す値（表に通して使う） */
export type Cycle = Pick<Animated.Value, 'interpolate'>;

/** 0→1 をくり返す値。画面が隠れて止まったときは、その場で止まり、続きから動く。ほかの理由で動かさないときは 0 */
export function useCycle(secs: number, on: boolean): Cycle {
  const paused = use(Paused);
  // 途中から続けられるよう、「始めた所」と「そこから進んだ分」を足して、1を超えたら0にもどす
  const [c] = useState(() => {
    const from = new Animated.Value(0);
    const gone = new Animated.Value(0);
    return { from, gone, now: Animated.modulo(Animated.add(from, gone), 1) as Cycle };
  });
  const start = useRef(0);
  const stop = useRef(0);
  useEffect(() => {
    if (!on) return;
    start.current = stop.current;
    c.from.setValue(start.current);
    c.gone.setValue(0);
    const a = Animated.loop(Animated.timing(c.gone, { toValue: 1, duration: secs * 1000, easing: Easing.linear, useNativeDriver: NATIVE, isInteraction: false }));
    a.start();
    return () => a.stop();
  }, [c, secs, on]);
  useEffect(() => {
    if (on) return;
    if (paused) {
      // iPhone の側で動いているので、止まった所を聞いておく
      c.gone.stopAnimation((x) => {
        stop.current = (start.current + x) % 1;
      });
      return;
    }
    start.current = stop.current = 0;
    c.from.setValue(0);
    c.gone.setValue(0);
  }, [c, on, paused]);
  return c.now;
}

/* ───────── コマを並べた絵 ───────── */

type SheetImage = { ref: ImageRef | null; wait: Promise<ImageRef | null>; users: number };
/** いま使っている、コマを並べた絵。同じ絵を何個並べても、読むのも持つのも1枚だけ */
const sheets = new Map<string, SheetImage>();

/**
 * コマを並べた絵を読む（読めるまで・読めないときは null）。width は、画面の点で数えた必要な横幅。
 * 部品に任せると、置いた数だけ縮めた写しを作り、始まりに引っかかるので、1枚を読んで使い回す。
 * 小さく出すだけのときは、はじめから縮めて読む（sheetScale）
 */
function useSheet(asset: Loop3DAsset, width: number): ImageRef | number | null {
  const src = asset.loop;
  const { width: w, height: h } = Asset.fromModule(src);
  const k = w && h ? sheetScale(w, h, asset, width) : 1;
  const max = w && k < 1 ? w * k : undefined;
  const [got, setGot] = useState<ImageRef | null>(null);
  useEffect(() => {
    if (!NATIVE) return;
    const key = `${src}/${max ?? ''}`;
    let s = sheets.get(key);
    if (!s) {
      const made: SheetImage = { ref: null, users: 0, wait: Image.loadAsync(src, max ? { maxWidth: max } : undefined).then((r) => (made.ref = r)).catch(() => null) };
      sheets.set(key, (s = made));
    }
    const mine = s;
    mine.users++;
    let here = true;
    mine.wait.then((r) => here && setGot(r));
    return () => {
      here = false;
      setGot(null);
      // 使う物がなくなったら、読み終わるのを待って片付ける
      if (--mine.users > 0) return;
      sheets.delete(key);
      mine.wait.then((r) => r?.release());
    };
  }, [src, max]);
  return NATIVE ? got : src;
}

/** これより小さい絵は、動かしても見えないので止めておく */
const MIN_MOVING = 40;
/** 止まった絵から動く絵へ替わる時間 */
const FADE_MS = 240;

type Props = { asset: Loop3DAsset; size: number; /** 正方形でない絵の高さ */ height?: number; style?: StyleProp<ViewStyle>; /** 影絵にする色（未入手の形だけを見せるとき） */ tint?: string; /** 同じ絵をいくつも出すとき、始まりをずらす（0〜1） */ phase?: number; /** これより小さければ止めておく */ min?: number };

/** 写し取る前に待ってもらう絵を1枚ふやす。返された関数を、読み終えたとき（読めなかったときも）に呼ぶ */
export function useStillLoad() {
  const loads = use(Loads);
  const [loaded] = useState(() => loads?.begin());
  useEffect(() => loaded, [loaded]);
  return loaded;
}

/** 立体のアイテム1つ */
export function Loop3D({ asset, size, height = size, style, tint, phase, min = MIN_MOVING }: Props) {
  const keep = use(Keep) && !tint && size >= min;
  // 動く絵がすっかり出るまでは、止まった絵を見せておく（読めなければ、そのまま止まった絵）
  const [shown, setShown] = useState(false);
  // 写し取る場所では、止まった絵を読み終えたことを知らせる（読めなかったときも待たせない）
  const loaded = useStillLoad();
  return (
    <View pointerEvents="none" style={[{ width: size, height }, style]}>
      <Image source={asset.still} style={{ width: size, height, opacity: keep && shown ? 0 : 1 }} contentFit="contain" tintColor={tint} onLoad={loaded} onError={loaded} />
      {keep ? <Sheet asset={asset} size={size} height={height} phase={phase} onShown={setShown} /> : null}
    </View>
  );
}

function Sheet({ asset, size: want, height: tall, phase, onShown }: { asset: Loop3DAsset; size: number; height: number; phase?: number; onShown: (shown: boolean) => void }) {
  // となりのコマがはみ出さないよう、画面の点にそろえる
  const size = PixelRatio.roundToNearestPixel(want);
  const height = PixelRatio.roundToNearestPixel(tall);
  const image = useSheet(asset, PixelRatio.getPixelSizeForLayoutSize(size * asset.cols));
  // ブラウザでは、部品が読み終えたときを待つ
  const [drawn, setDrawn] = useState(0);
  const ready = NATIVE ? !!image : drawn > 1;
  const v = useCycle(asset.secs, use(Live) && ready);
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!ready) return;
    const a = Animated.timing(fade, { toValue: 1, duration: FADE_MS, useNativeDriver: NATIVE, isInteraction: false });
    a.start(({ finished }) => finished && onShown(true));
    return () => a.stop();
  }, [ready, fade, onShown]);
  // 外れたら、次に出すときは止まった絵から
  useEffect(() => () => onShown(false), [onShown]);
  const layers = useMemo(
    () =>
      blendTable(asset, size, phase, height).map((t) => ({
        opacity: v.interpolate({ inputRange: t.on, outputRange: t.opacity }),
        transform: [{ translateX: v.interpolate({ inputRange: t.at, outputRange: t.x }) }, { translateY: v.interpolate({ inputRange: t.at, outputRange: t.y }) }],
      })),
    [asset, size, height, phase, v],
  );
  const sheet = { width: size * asset.cols, height: height * Math.ceil(asset.frames / asset.cols) };
  if (!image) return null;
  return (
    <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: size, height, overflow: 'hidden', opacity: fade }}>
      {layers.map((moving, i) => (
        <Animated.View key={i} style={[{ position: 'absolute', left: 0, top: 0 }, sheet, moving]}>
          <Image source={image} style={sheet} contentFit="fill" onLoad={NATIVE ? undefined : () => setDrawn((n) => n + 1)} />
        </Animated.View>
      ))}
    </Animated.View>
  );
}
