// 3D（three.js）の土台・iOS版。web 版は gl.web.tsx（撮影・ブラウザ確認用）
import '@/lib/polyfills';
import { Asset } from 'expo-asset';
import { GLView } from 'expo-gl';
import { Image as ExpoImage } from 'expo-image';
import * as THREE from 'three';

import { livePhotoUri } from '@/lib/photos';

export { Canvas, useFrame, useThree } from '@react-three/fiber/native';

export type Src = string | number;

/** 読めない画像の代わり（1枚の失敗で全体を落とさない） */
export function placeholderTex() {
  const t = new THREE.DataTexture(new Uint8Array([230, 230, 238, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

/**
 * expo-image でサイズを取り、expo-gl が直接読める形（data.localUri）でテクスチャを作る。
 * （3Dマイホームと同じ読み方。RN の Image.getSize は端末内の写真で失敗することがある）
 */
export async function loadTexture(src: Src): Promise<THREE.Texture> {
  try {
    let uri: string;
    if (typeof src === 'number') {
      const a = await Asset.fromModule(src).downloadAsync();
      uri = a.localUri ?? a.uri;
    } else {
      uri = livePhotoUri(src);
    }
    const ref = await ExpoImage.loadAsync(uri);
    const width = Math.round(ref.width * (ref.scale || 1));
    const height = Math.round(ref.height * (ref.scale || 1));
    ref.release?.();
    const t = new THREE.Texture();
    t.image = { data: { localUri: uri }, width, height };
    t.flipY = true;
    (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  } catch (e) {
    console.warn('3D texture load failed', src, e);
    return placeholderTex();
  }
}

/** いま描いている3Dを画像にする（写真に保存する用） */
export async function snapshotGL(gl: THREE.WebGLRenderer): Promise<string | null> {
  const ctx = gl.getContext();
  const r = await GLView.takeSnapshotAsync(ctx as never, { format: 'png' });
  return typeof r.uri === 'string' ? r.uri : null;
}

export const GL_PROPS = { antialias: true } as const;
