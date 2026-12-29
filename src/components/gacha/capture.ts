// 2Dで描いた景品を画像に写すときの準備（祭壇の3D・マイホームの3Dで使う）
import { Asset } from 'expo-asset';
import { Image as ExpoImage } from 'expo-image';

import { cutoutSource, photoSource, type GachaOshi } from './items';

/** 写す前に、推しの写真・切り抜きを読み込んでおく */
export async function preload(oshi?: GachaOshi) {
  const srcs = [photoSource(oshi), cutoutSource(oshi)];
  await Promise.all(
    srcs.map(async (src) => {
      if (!src) return;
      if (typeof src === 'number') await Asset.fromModule(src).downloadAsync();
      else if (typeof src === 'object' && 'uri' in src && src.uri) await ExpoImage.prefetch(src.uri);
    }),
  ).catch(() => {});
}

export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
