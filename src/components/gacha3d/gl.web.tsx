// 3D（three.js）の土台・ブラウザ版（品質管理の撮影・確認用）。iOS版は gl.tsx
import '@/lib/polyfills';
import { Asset } from 'expo-asset';
import * as THREE from 'three';
import { Canvas as WebCanvas, useFrame as useAnyFrame, type RenderCallback } from '@react-three/fiber';
import { createElement, type ComponentProps } from 'react';

import { catchFrame, catchRender } from './catch-render';

export { useThree } from '@react-three/fiber';
export const useFrame = (each: RenderCallback) => useAnyFrame(catchFrame(each));

/** iPhone と同じく、縮めて見せても3Dの大きさを変えない（拡大・縮小の前の大きさを使う） */
export const Canvas = (p: ComponentProps<typeof WebCanvas>) => createElement(WebCanvas, { resize: { offsetSize: true }, ...p });

export const protectGL = catchRender;

export type Src = string | number;

/** ブラウザは画像を渡す直前に読み直さないので、知らせることはない */
export const onImageGone = (_: (src: Src) => void) => {};

export function placeholderTex() {
  const t = new THREE.DataTexture(new Uint8Array([230, 230, 238, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export async function loadTexture(src: Src): Promise<THREE.Texture | null> {
  try {
    const uri = typeof src === 'number' ? Asset.fromModule(src).uri : src;
    const t = await new THREE.TextureLoader().loadAsync(uri);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  } catch (e) {
    console.warn('3D texture load failed', src, e);
    return null;
  }
}

export async function snapshotGL(gl: THREE.WebGLRenderer): Promise<string | null> {
  return gl.domElement.toDataURL('image/png');
}

export const GL_PROPS = { antialias: true, preserveDrawingBuffer: true } as const;
