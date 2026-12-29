// 動く3Dのアイテムを画面に出す部品。
// 前もってきれいに描いた立体のコマを1枚に並べておき、窓の中でその絵をずらして見せる。
// 位置をずらすだけなので、その場で3Dを描くより軽く、熱も電池も使いにくい。
// 動かすのは <Live3D> で囲んだ画面だけ。一覧・画像の書き出しなど、ほかの場所は止まった絵になる
import { modelId } from 'expo-device';
import { Image } from 'expo-image';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, PixelRatio, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { startQuality } from '@/lib/gl-quality';
import { stepTable, type StillLoads } from '@/lib/item3d';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useVisible } from '@/lib/use-visible';

import type { Loop3DAsset } from './item3d-assets';

const Live = createContext(false);
/** 写し取る前に、止まった絵が読み終わるのを待つ（開封の3Dのカードの表） */
const Loads = createContext<StillLoads | null>(null);
export const StillLoadsScope = Loads.Provider;
/** 動かしてよい場所か */
export const useLive3D = () => use(Live);

/**
 * この中の3Dのアイテムを動かす。画面が見えていないとき・「視差効果を減らす」がオンのとき・古い機種では、止まった絵のまま。
 * on=false で一時的に止める（画像に保存するときなど）
 */
export function Live3D({ on = true, children }: { on?: boolean; children: ReactNode }) {
  const visible = useVisible();
  const reduce = useReduceMotion();
  return <Live value={on && visible && !reduce && startQuality(modelId) === 'high'}>{children}</Live>;
}

/** Live3D の中の一部だけを止める（on=false） */
export function Allow3D({ on, children }: { on: boolean; children: ReactNode }) {
  return <Live value={use(Live) && on}>{children}</Live>;
}

// ブラウザの部品は、true のままだと繰り返しが1回で終わる
const NATIVE = Platform.OS !== 'web';

/** 0→1 をくり返す値。動かさないときは 0 */
export function useCycle(secs: number, on: boolean) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return;
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: secs * 1000, easing: Easing.linear, useNativeDriver: NATIVE, isInteraction: false }));
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [v, secs, on]);
  return v;
}

/** これより小さい絵は、動かしても見えないので止めておく */
const MIN_MOVING = 40;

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
  const live = use(Live) && !tint && size >= min;
  // 動く絵を読み終えるまでは、止まった絵を見せておく（読めなければ、そのまま止まった絵）
  const [ready, setReady] = useState(false);
  const moving = live && ready;
  // 写し取る場所では、止まった絵を読み終えたことを知らせる（読めなかったときも待たせない）
  const loaded = useStillLoad();
  return (
    <View pointerEvents="none" style={[{ width: size, height }, style]}>
      <Image source={asset.still} style={{ width: size, height, opacity: moving ? 0 : 1 }} contentFit="contain" tintColor={tint} onLoad={loaded} onError={loaded} />
      {live ? <Sheet asset={asset} size={size} height={height} phase={phase} on={moving} onReady={() => setReady(true)} /> : null}
    </View>
  );
}

function Sheet({ asset, size: want, height: tall, phase, on, onReady }: { asset: Loop3DAsset; size: number; height: number; phase?: number; on: boolean; onReady: () => void }) {
  // となりのコマがはみ出さないよう、画面の点にそろえる
  const size = PixelRatio.roundToNearestPixel(want);
  const height = PixelRatio.roundToNearestPixel(tall);
  const v = useCycle(asset.secs, on);
  const move = useMemo(() => {
    const t = stepTable(asset, size, phase, height);
    return [{ translateX: v.interpolate({ inputRange: t.at, outputRange: t.x }) }, { translateY: v.interpolate({ inputRange: t.at, outputRange: t.y }) }];
  }, [asset, size, height, phase, v]);
  const rows = Math.ceil(asset.frames / asset.cols);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: size, height, overflow: 'hidden', opacity: on ? 1 : 0 }}>
      <Animated.View style={{ width: size * asset.cols, height: height * rows, transform: move }}>
        <Image source={asset.loop} style={{ width: size * asset.cols, height: height * rows }} contentFit="fill" onLoad={onReady} />
      </Animated.View>
    </View>
  );
}
