// 3D（three.js）の土台・iOS版。web 版は gl.web.tsx（撮影・ブラウザ確認用）
import '@/lib/polyfills';
import { useFrame as useAnyFrame, type RenderCallback } from '@react-three/fiber/native';
import { Asset } from 'expo-asset';
import { File, FileMode } from 'expo-file-system';
import { GLView } from 'expo-gl';
import { Image as ExpoImage } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as THREE from 'three';

import { glFileUri, guardUploads, imageHead } from '@/lib/gl-image';
import { trail } from '@/lib/trail';
import { errorText, IMAGE } from '@/lib/trail-lines';

import { catchFrame, catchRender } from './catch-render';

export { Canvas, useThree } from '@react-three/fiber/native';
export const useFrame = (each: RenderCallback) => useAnyFrame(catchFrame(each));

export type Src = string | number;

/** 読めない素材（布・木目など）の代わり（1枚の失敗で全体を落とさない）。写真や絵には使わない */
export function placeholderTex() {
  const t = new THREE.DataTexture(new Uint8Array([230, 230, 238, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

// 動作の記録に残す、画像の通し番号と、これまでに渡した大きさの、のべ（縮小用の画像も含めた見積もり。片付けた分も引かないので、いま使っている量ではない）。
// いま使っている量の目安は、残っている枚数で見る
let loads = 0;
const sources = new Map<string, { n: number; src: Src }>();
let gone: (src: Src) => void = () => {};
/** 描画に渡す直前に読めなくなっていた画像を知らせる先 */
export const onImageGone = (f: typeof gone) => void (gone = f);
let sentBytes = 0;
/** 名前を残さず、どこから来た画像かだけを分ける */
const kindOf = (src: Src) => (typeof src === 'number' ? '同梱' : src.includes('/photos/') ? '写真' : '写した絵');

/** 大きさは先頭のほうに書いてある（写真の撮影情報が長くても収まる長さ） */
const HEAD_BYTES = 256 * 1024;
async function headOf(uri: string) {
  const f = new File(uri).open(FileMode.ReadOnly);
  try {
    return imageHead(await f.readBytes(HEAD_BYTES));
  } finally {
    f.close();
  }
}

/** 端末の画像を、expo-gl が読める形（file:// の JPEG・PNG で、見た目と同じ向き）にする */
async function readableFile(src: string, width: number, height: number) {
  const uri = glFileUri(src);
  const head = await headOf(uri).catch(() => null);
  if (head && head.width === width && head.height === height) return { uri, ...head };
  const made = await (await ImageManipulator.manipulate(uri).renderAsync()).saveAsync({ format: SaveFormat.PNG });
  const again = await headOf(glFileUri(made.uri));
  if (!again) throw new Error('unreadable image');
  trail('3D 画像を読める形に直した');
  return { uri: glFileUri(made.uri), ...again };
}

/** 描画に渡す前の見張りを付ける。onCreated で、最初に描く前に呼ぶ */
export function protectGL(renderer: THREE.WebGLRenderer, onFail?: (message: string) => void) {
  guardUploads(
    renderer.getContext() as unknown as Parameters<typeof guardUploads>[0],
    (uri, width, height) => {
      let ok = false;
      try {
        ok = new File(uri).exists;
      } catch {
        // 読めない場所
      }
      // 落ちるとしたらこの直後なので、渡す前に残す
      if (ok) sentBytes += (width * height * 4 * 4) / 3;
      if (ok) trail(`${IMAGE}${sources.get(uri)?.n ?? '?'} 渡す のべ${Math.round(sentBytes / 1e6)}MB いま${renderer.info.memory.textures}枚`);
      return ok;
    },
    (uri) => {
      const from = sources.get(uri);
      trail(`${IMAGE}${from?.n ?? '?'} ファイルがなく、とばした`);
      // 描いている途中なので、差し替えはこのコマが終わってから
      if (from) setTimeout(() => gone(from.src), 0);
    },
  );
  catchRender(renderer, onFail);
}

/**
 * expo-image でサイズを取り、expo-gl が直接読める形（data.localUri）でテクスチャを作る。
 * 読めなければ null。
 * （3Dマイホームと同じ読み方。RN の Image.getSize は端末内の写真で失敗することがある）
 */
export async function loadTexture(src: Src): Promise<THREE.Texture | null> {
  const n = ++loads;
  trail(`${IMAGE}${n} 読む ${kindOf(src)}`);
  try {
    let uri: string;
    if (typeof src === 'number') {
      const a = await Asset.fromModule(src).downloadAsync();
      uri = a.localUri ?? a.uri;
    } else {
      uri = src;
    }
    const ref = await ExpoImage.loadAsync(uri);
    let width = Math.round(ref.width * (ref.scale || 1));
    let height = Math.round(ref.height * (ref.scale || 1));
    ref.release?.();
    // アプリに同梱の画像は JPEG・PNG だけ（テストで確認）。端末の画像は、読める形かを確かめてから渡す
    if (typeof src === 'string') ({ uri, width, height } = await readableFile(src, width, height));
    trail(`${IMAGE}${n} 読めた ${width}x${height}`);
    sources.set(uri, { n, src });
    const t = new THREE.Texture();
    t.image = { data: { localUri: uri }, width, height };
    t.flipY = true;
    (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  } catch (e) {
    trail(`${IMAGE}${n} 読めない ${errorText(e)}`);
    console.warn('3D texture load failed', src, e);
    return null;
  }
}

/** いま描いている3Dを画像にする（写真に保存する用） */
export async function snapshotGL(gl: THREE.WebGLRenderer): Promise<string | null> {
  const ctx = gl.getContext();
  const r = await GLView.takeSnapshotAsync(ctx as never, { format: 'png' });
  return typeof r.uri === 'string' ? r.uri : null;
}

export const GL_PROPS = { antialias: true } as const;
