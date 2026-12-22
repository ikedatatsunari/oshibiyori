// 3D（three.js）の土台・ブラウザ版（品質管理の撮影・確認用）。iOS版は gl.tsx
import '@/lib/polyfills';
import { Asset } from 'expo-asset';
import * as THREE from 'three';

export { Canvas, useFrame, useThree } from '@react-three/fiber';

export type Src = string | number;

export function placeholderTex() {
  const t = new THREE.DataTexture(new Uint8Array([230, 230, 238, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

export async function loadTexture(src: Src): Promise<THREE.Texture> {
  try {
    const uri = typeof src === 'number' ? Asset.fromModule(src).uri : src;
    const t = await new THREE.TextureLoader().loadAsync(uri);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  } catch (e) {
    console.warn('3D texture load failed', src, e);
    return placeholderTex();
  }
}

export async function snapshotGL(gl: THREE.WebGLRenderer): Promise<string | null> {
  return gl.domElement.toDataURL('image/png');
}

export const GL_PROPS = { antialias: true, preserveDrawingBuffer: true } as const;
