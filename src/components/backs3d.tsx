// 動く3Dの背景（SSR・UR）。光の向きや形が少しずつちがう3枚を、ゆっくり重ねかえて光を流す。
// 推し色で染まるもの（tint）は、白と黒の半透明だけの絵を推し色の上に重ねる
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Animated } from 'react-native';

import { gradientColors } from '@/lib/colors';
import { fadeTable, type Back3DId } from '@/lib/item3d';

import { useCycle, useKeep3D, useLive3D } from './item3d';
import { BACKS } from './item3d-assets';
import { StarryArt } from './starry';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export function Back3D({ id, colors, w, h }: { id: Back3DId; colors?: string[]; w: number; h: number }) {
  if (id === 'bg-starry') return <StarryArt w={w} h={h} />;
  const b = BACKS[id];
  return (
    <>
      {b.tint ? <LinearGradient colors={gradientColors(colors?.length ? colors : ['#F27BA8'])} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} /> : null}
      {/* 横長（Xヘッダーなど）では、絵の見どころが切れない高さを見せる */}
      <FadeLoop key={id} images={b.images} secs={b.secs} solid={!b.tint} wide={w / h > 1.3 ? b.wide : undefined} />
    </>
  );
}

/** 3枚の絵を順に重ねかえる。止まっているときは1枚目だけ。solid は、すき間のない絵（下の絵を隠せる） */
export function FadeLoop({ images, secs, solid = false, wide }: { images: readonly number[]; secs: number; solid?: boolean; wide?: `${number}%` }) {
  const keep = useKeep3D();
  const [ready, setReady] = useState(0);
  if (!keep && ready) setReady(0);
  const moving = keep && ready >= images.length - 1;
  const v = useCycle(secs, useLive3D() && moving);
  const at = wide ? ({ left: '50%', top: wide } as const) : 'center';
  return images.map((src, i) => {
    if (i && !keep) return null;
    const t = fadeTable(i, images.length, solid);
    return (
      <Animated.View key={i} pointerEvents="none" style={[fill, { opacity: moving ? v.interpolate({ inputRange: t.at, outputRange: t.out }) : i ? 0 : 1 }]}>
        <Image source={src} contentFit="cover" contentPosition={at} style={fill} onLoad={i ? () => setReady((n) => n + 1) : undefined} />
      </Animated.View>
    );
  });
}
