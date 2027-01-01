/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 3D 祭壇・痛バで共通に使う道具（テクスチャ・形・材質・ライト・回せる台）
import { Component, createContext, use, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { Platform, View } from 'react-native';
import { modelId } from 'expo-device';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { useReduceMotion } from '@/components/decor-art';
import { glOpened } from '@/lib/gl-open';
import { easeBy, framePacer, IDLE_FPS, slowWatch, startQuality, type GlQuality } from '@/lib/gl-quality';
import { cropRect, type Crop } from '@/lib/goods-photo';
import { createRereads } from '@/lib/image-tries';
import { NO_PHOTO_PREFIX } from '@/lib/oshi-photo';
import { trail } from '@/lib/trail';
import { beatText, beatWait } from '@/lib/trail-lines';
import { useVisible } from '@/lib/use-visible';

import { Canvas, GL_PROPS, loadTexture, onImageGone, placeholderTex, protectGL, snapshotGL, useFrame, useThree, type Src } from './gl';

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ───────── テクスチャ ───────── */

/** 画像ごとのテクスチャ。読み直しても読めなかった画像は null */
const texCache = new Map<Src, Promise<THREE.Texture | null>>();
const rereads = createRereads();
const texWatchers = new Set<() => void>();

/**
 * もう使わない画像のテクスチャを片付ける（端末のメモリを返す）。
 * 誕生日カードのように画像が入れ替わるものに使う
 */
export function releaseTexture(src: Src) {
  const p = texCache.get(src);
  if (!p) return;
  texCache.delete(src);
  rereads.forget(src);
  p.then((t) => t?.dispose()).catch(() => {});
}

/** 推しの写真・切り抜きのテクスチャを残しておく推しの人数（いま見ている推し＋直前の2人） */
export const OSHI_TEXTURE_KEEP = 3;
const oshiLru: { key: string; srcs: string[] }[] = [];

/**
 * いま見ている推しの写真・切り抜きのテクスチャを「最近使った」にする。
 * 最近使った3人より前の推しの写真・切り抜きは片付ける（Plusで20人まで登録でき、写真1枚で約7.7MBあるため）。
 * 同じ写真を残す推しが使っていれば片付けない。アプリ同梱の画像（数字で指す画像）は小さく共有なので対象外。
 */
export function retainOshiTextures(key: string, srcs: (Src | undefined)[]) {
  const i = oshiLru.findIndex((e) => e.key === key);
  // 祭壇（写真・切り抜き）と痛バ（写真）で同じ推しを呼ぶので、その推しの分はまとめて持つ
  const before = i >= 0 ? oshiLru.splice(i, 1)[0].srcs : [];
  const own = [...new Set([...before, ...srcs.filter((x): x is string => typeof x === 'string')])];
  oshiLru.unshift({ key, srcs: own });
  while (oshiLru.length > OSHI_TEXTURE_KEEP) {
    const old = oshiLru.pop()!;
    const keep = new Set(oshiLru.flatMap((e) => e.srcs));
    old.srcs.filter((x) => !keep.has(x)).forEach(releaseTexture);
  }
}

/** 画像の場所のまとまりを、中身で比べられる1つの文字にする */
export const holdKey = (srcs: (string | undefined)[]) => [...new Set(srcs.filter((s): s is string => !!s))].sort().join('\n');
/** グッズに選んだ写真のうち、いま3Dに出ている物（場面ごと） */
const heldPhotos = new Map<object, string[]>();
/**
 * グッズに選んだ写真を、この場面が出ている間だけ持つ。グッズごとに違う写真を使えるので、推しの写真のようには残さない。
 * 片付けは少し待ってから行い、その間にほかの場面（タブを替えた痛バなど）が使い始めた物は残す
 */
export function holdPhotoTextures(srcs: string[]): () => void {
  const key = {};
  heldPhotos.set(key, srcs);
  return () => {
    heldPhotos.delete(key);
    setTimeout(() => {
      const inUse = new Set([...heldPhotos.values()].flat());
      srcs.filter((s) => !inUse.has(s)).forEach(releaseTexture);
    }, 3000);
  };
}

// 品質管理の確認用（ブラウザ版だけ）: いま持っているテクスチャの数
if (Platform.OS === 'web') (globalThis as { __gacha3dTextures?: () => number }).__gacha3dTextures = () => texCache.size;

/** 写真のない推しの代わりの板（推しの色のななめのグラデーション）。noPhotoSrc の印から作る */
function colorTexture(hex: string): THREE.Texture {
  const base = new THREE.Color(hex);
  const light = base.clone().lerp(new THREE.Color('#FFFFFF'), 0.45);
  const dark = base.clone().lerp(new THREE.Color('#000000'), 0.3);
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  const k = new THREE.Color();
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const t = (x + (n - 1 - y)) / (2 * (n - 1));
      if (t < 0.5) k.copy(light).lerp(base, t * 2);
      else k.copy(base).lerp(dark, (t - 0.5) * 2);
      k.convertLinearToSRGB();
      data.set([k.r * 255, k.g * 255, k.b * 255, 255], (y * n + x) * 4);
    }
  const tex = new THREE.DataTexture(data, n, n);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

async function readTex(src: Src): Promise<THREE.Texture | null> {
  if (typeof src === 'string' && src.startsWith(NO_PHOTO_PREFIX)) return colorTexture(src.slice(NO_PHOTO_PREFIX.length));
  for (;;) {
    const t = await loadTexture(src);
    if (t || !rereads.take(src)) return t;
  }
}

function texOf(src: Src) {
  let p = texCache.get(src);
  if (!p) texCache.set(src, (p = readTex(src)));
  return p;
}

// 描画に渡す直前に読めないと分かった画像も、読み込みの失敗と同じに扱う（読み直して、だめなら代わりの絵にする）
onImageGone((src) => {
  const old = texCache.get(src);
  if (!old) return;
  texCache.set(src, rereads.take(src) ? readTex(src) : Promise.resolve(null));
  texWatchers.forEach((f) => f());
  // 差し替わる前に片付けると、同じ読めない画像をもう一度渡そうとする
  setTimeout(() => old.then((t) => t?.dispose()).catch(() => {}), 3000);
});
const watchTex = (f: () => void) => {
  texWatchers.add(f);
  return () => void texWatchers.delete(f);
};

const NO_IMAGE = Promise.resolve(null);
/** 画像のテクスチャ（Suspense で待つ。同じ画像は1回だけ読む）。読めない画像と、src がないときは null */
export function useImage(src: Src | undefined): THREE.Texture | null {
  const now = useCallback(() => (src === undefined ? NO_IMAGE : texOf(src)), [src]);
  return use(useSyncExternalStore(watchTex, now, now));
}

let blank: THREE.Texture | null = null;
/** 布・木目・文字など、アプリに同梱の画像のテクスチャ */
export function useTex(src: Src): THREE.Texture {
  return useImage(src) ?? (blank ??= placeholderTex());
}

/** 読めない写真の代わりに出す板の色（祭壇・痛バは推しの色、部屋はメインの推しの色） */
export const BoardColor = createContext('#FF8FB8');
const boards = new Map<string, THREE.Texture>();
/** 推しの写真や飾った物の絵。読めないときは、白い無地ではなく推しの色の板にする */
export function usePicture(src: Src): THREE.Texture {
  const color = use(BoardColor);
  const tex = useImage(src);
  if (tex) return tex;
  let board = boards.get(color);
  if (!board) boards.set(color, (board = colorTexture(color)));
  return board;
}

/**
 * useMemo で作った形・材質を、作り直したとき・画面から消えたときに片付ける。
 * （r3f は geometry= / material= で渡したものは片付けないため、推しを替えるたびに端末のメモリに残っていた）
 * ownMaps: 材質が自分で作ったテクスチャ（repeatTex の複製など）も片付ける。共有のテクスチャ（useTex の写真）を持つ材質には付けない
 */
export function useDisposable<T extends { dispose(): void } | null>(obj: T, ownMaps = false): T {
  useEffect(
    () => () => {
      if (!obj) return;
      if (ownMaps && obj instanceof THREE.Material) for (const v of Object.values(obj)) if (v instanceof THREE.Texture) v.dispose();
      obj.dispose();
    },
    [obj, ownMaps],
  );
  return obj;
}

/** くり返し貼る用の複製（iOS版の読み込み方の印もそのまま引き継ぐ） */
export function repeatTex(tex: THREE.Texture, n: number) {
  const t = tex.clone();
  const flag = (tex as unknown as { isDataTexture?: boolean }).isDataTexture;
  if (flag) (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(n, n);
  t.needsUpdate = true;
  return t;
}

export function aspectOf(tex: THREE.Texture) {
  const img = tex.image as { width?: number; height?: number } | undefined;
  return img?.width && img?.height ? img.width / img.height : 1;
}

/** 平面の形（0..1 の UV）に、写真のうち選んだ範囲だけを貼る（2Dの OshiPhoto と同じ見え方） */
export function cropUV(geo: THREE.BufferGeometry, texAspect: number, planeAspect: number, crop: Crop) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const r = cropRect(texAspect, planeAspect, crop);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r.left + uv.getX(i) * r.w, 1 - r.top - r.h + uv.getY(i) * r.h);
  uv.needsUpdate = true;
  return geo;
}

/** 平面の形（0..1 の UV）に、画像を「はみ出して埋める（cover）」ように UV を詰める */
export function coverUV(geo: THREE.BufferGeometry, texAspect: number, planeAspect: number, focusY = 0.5) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  let sx = 1;
  let sy = 1;
  if (texAspect > planeAspect) sx = planeAspect / texAspect;
  else sy = texAspect / planeAspect;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * sx, focusY + (uv.getY(i) - 0.5) * sy);
  }
  uv.needsUpdate = true;
  return geo;
}

/** 中心が明るく外へ消える丸（光・影・きらめきに使う） */
let glowTex: THREE.Texture | null = null;
export function radialTex() {
  if (glowTex) return glowTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
      const a = Math.max(0, 1 - d) ** 2.2;
      const i = (y * n + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  glowTex = new THREE.DataTexture(data, n, n);
  glowTex.needsUpdate = true;
  glowTex.magFilter = THREE.LinearFilter;
  glowTex.minFilter = THREE.LinearFilter;
  return glowTex;
}

/** 十字に光るきらめき */
let sparkTex: THREE.Texture | null = null;
export function sparkleTex() {
  if (sparkTex) return sparkTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = Math.abs(x - n / 2 + 0.5) / (n / 2);
      const dy = Math.abs(y - n / 2 + 0.5) / (n / 2);
      const core = Math.max(0, 1 - Math.hypot(dx, dy) * 2.2) ** 2;
      const ray = Math.max(0, 1 - dx) ** 6 * Math.max(0, 1 - dy * 9) + Math.max(0, 1 - dy) ** 6 * Math.max(0, 1 - dx * 9);
      const a = Math.min(1, core + ray * 0.9);
      const i = (y * n + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  sparkTex = new THREE.DataTexture(data, n, n);
  sparkTex.needsUpdate = true;
  sparkTex.magFilter = THREE.LinearFilter;
  sparkTex.minFilter = THREE.LinearFilter;
  return sparkTex;
}

/** 上下のグラデーションの板（頂点の色で塗る） */
export function gradientPlane(w: number, h: number, top: string, bottom: string, topAlpha = 1, bottomAlpha = 1) {
  const g = new THREE.PlaneGeometry(w, h, 1, 8);
  const pos = g.getAttribute('position');
  const cols = new Float32Array(pos.count * 4);
  const a = new THREE.Color(top);
  const b = new THREE.Color(bottom);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / h + 0.5;
    c.copy(b).lerp(a, t);
    cols.set([c.r, c.g, c.b, bottomAlpha + (topAlpha - bottomAlpha) * t], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
  return g;
}

/* ───────── 形 ───────── */

export function roundedRectShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** 幅 w のハート（中心が原点、上が +y） */
export function heartShape(w: number) {
  const k = w / 2;
  const s = new THREE.Shape();
  s.moveTo(0, -0.95 * k);
  s.bezierCurveTo(-0.32 * k, -0.62 * k, -1.0 * k, -0.22 * k, -1.0 * k, 0.3 * k);
  s.bezierCurveTo(-1.0 * k, 0.78 * k, -0.56 * k, 0.98 * k, -0.28 * k, 0.98 * k);
  s.bezierCurveTo(-0.1 * k, 0.98 * k, 0, 0.86 * k, 0, 0.72 * k);
  s.bezierCurveTo(0, 0.86 * k, 0.1 * k, 0.98 * k, 0.28 * k, 0.98 * k);
  s.bezierCurveTo(0.56 * k, 0.98 * k, 1.0 * k, 0.78 * k, 1.0 * k, 0.3 * k);
  s.bezierCurveTo(1.0 * k, -0.22 * k, 0.32 * k, -0.62 * k, 0, -0.95 * k);
  return s;
}

export function circleShape(r: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI * 2, false);
  return s;
}

export function starShape(r: number, inner = 0.45, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? r * inner : r;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}

/** 形の平らな面に 0..1 の UV を付ける（画像を貼る用） */
export function shapeGeometry(shape: THREE.Shape, segments = 48) {
  const g = new THREE.ShapeGeometry(shape, segments);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const w = bb.max.x - bb.min.x;
  const h = bb.max.y - bb.min.y;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / w, (pos.getY(i) - bb.min.y) / h);
  uv.needsUpdate = true;
  return g;
}

/* ───────── 虹色 ───────── */

/** 色相の輪（0..1）の色。strength 1 で鮮やか、小さいほど白に近い */
function hue(t: number, strength: number, out: THREE.Color) {
  return out.setHSL(((t % 1) + 1) % 1, 1, 0.5 + 0.34 * (1 - strength), THREE.SRGBColorSpace);
}

function paintTex(n: number, m: number, at: (x: number, y: number, k: THREE.Color) => number, wrap: boolean) {
  const data = new Uint8Array(n * m * 4);
  const k = new THREE.Color();
  for (let y = 0; y < m; y++)
    for (let x = 0; x < n; x++) {
      const a = at((x + 0.5) / n, (y + 0.5) / m, k);
      k.convertLinearToSRGB();
      data.set([k.r * 255, k.g * 255, k.b * 255, Math.max(0, Math.min(1, a)) * 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, m);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

/** 虹が流れる絵。どれも1枚を使い回し、RainbowFlow が見る角度に合わせてずらす */
const flowing = new Map<string, THREE.Texture>();
function flowTex(key: string, make: () => THREE.Texture) {
  let t = flowing.get(key);
  if (!t) flowing.set(key, (t = make()));
  return t;
}

/** ふちに貼る虹（横に1周で7色。aurora は鮮やか、holo は淡い） */
export const rainbowTex = (kind: 'holo' | 'aurora') =>
  flowTex(kind, () => {
    const t = paintTex(128, 4, (x, _y, k) => (hue(x, kind === 'aurora' ? 1 : 0.5, k), 1), true);
    // 板の形（ExtrudeGeometry）は寸法がそのまま UV になるので、ななめに流れるよう回しておく
    t.rotation = 0.6;
    t.repeat.set(1.15, 1.15);
    return t;
  });

/** カードの上を流れる虹の帯（帯のほかは透明なので、推しの絵は白くも虹色にもならない） */
export const rainbowBandTex = () =>
  flowTex('band', () =>
    paintTex(
      128,
      128,
      (x, y, k) => {
        const d = (x + y) % 1;
        hue((d - 0.3) * 2.4, 1, k);
        return Math.exp(-(((d - 0.5) / 0.1) ** 2)) + 0.55 * Math.exp(-(((d - 0.74) / 0.028) ** 2));
      },
      true,
    ),
  );

const auras: Partial<Record<'card' | 'disc', THREE.Texture>> = {};
/** カードの虹の光を貼る板の大きさ（カードは 1×1.4） */
export const AURA = 2.4;
/**
 * URのふちから外へにじむ虹の光。カード（1×1.4）か丸（直径1）の輪郭に沿わせ、
 * 後ろの推しの写真や隣の景品まで虹色に染めない広さにおさえる
 */
export function rainbowAuraTex(kind: 'card' | 'disc') {
  return (auras[kind] ??= paintTex(
    128,
    128,
    (x, y, k) => {
      const u = (x - 0.5) * AURA;
      const v = (y - 0.5) * AURA;
      const d = kind === 'disc' ? Math.hypot(u, v) - 0.5 : Math.hypot(Math.max(0, Math.abs(u) - 0.46), Math.max(0, Math.abs(v) - 0.66)) - 0.04;
      // 上（後ろの写真に重なる所）が、肌の色になじむ桃色になる向き
      hue(Math.atan2(v, u) / (Math.PI * 2) + 0.64, 1, k);
      // 上は後ろの段の景品や推しの写真に重なるので、うすくする
      const up = 1 - 0.62 * THREE.MathUtils.smoothstep(v, 0.2, 0.75);
      return Math.max(0, 1 - Math.max(0, d) / 0.32) ** 2.4 * up;
    },
    false,
  ));
}

/** 虹を、見る角度（と、ゆっくりした時間）に合わせて流す。虹を使う画面に1つ置く */
export function RainbowFlow({ still = false }: { still?: boolean }) {
  useFrame(({ camera, clock }) => {
    const p = camera.position;
    const f = Math.atan2(p.x, p.z) * 0.9 + p.y * 0.12 + (still ? 0 : clock.elapsedTime * 0.05);
    for (const t of flowing.values()) t.offset.x = ((f % 1) + 1) % 1;
  });
  return null;
}

/* ───────── 材質 ───────── */

export type MetalKind = 'oshi' | 'silver' | 'gold' | 'holo' | 'aurora' | 'white';

/** 金属のふち・枠。holo と aurora は見る角度で虹が流れる（RainbowFlow） */
export function metalMaterial(kind: MetalKind, oshiColor: string) {
  switch (kind) {
    case 'gold':
      return new THREE.MeshPhysicalMaterial({ color: '#F4C95A', metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.1 });
    case 'silver':
      return new THREE.MeshPhysicalMaterial({ color: '#E6ECF5', metalness: 1, roughness: 0.18, clearcoat: 0.6 });
    // 映り込みの色だけに頼ると照明で白く飛ぶので、虹の絵を貼って自分でも光らせる
    case 'holo':
      return new THREE.MeshPhysicalMaterial({ map: rainbowTex('holo'), color: '#F2F4FF', metalness: 0.55, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, emissive: '#FFFFFF', emissiveMap: rainbowTex('holo'), emissiveIntensity: 0.25 });
    case 'aurora':
      return new THREE.MeshPhysicalMaterial({ map: rainbowTex('aurora'), color: '#FFFFFF', metalness: 0.5, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#FFFFFF', emissiveMap: rainbowTex('aurora'), emissiveIntensity: 0.6 });
    case 'white':
      return new THREE.MeshPhysicalMaterial({ color: '#FBFAF7', metalness: 0, roughness: 0.55, clearcoat: 0.3 });
    default:
      return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(oshiColor).lerp(new THREE.Color('#FFFFFF'), 0.25), metalness: 0.8, roughness: 0.24, clearcoat: 0.8, clearcoatRoughness: 0.1 });
  }
}

/**
 * 写真・カードの印刷面。絵の色は照明で白っぽくせず、もとのまま出し（emissiveMap）、
 * その上に、つやの映り込みだけをうすく重ねる。虹色は絵に混ぜず、ふちと帯（RainbowFilm）で見せる
 */
export function glossyPrint(map: THREE.Texture) {
  return new THREE.MeshPhysicalMaterial({
    color: '#000000',
    emissive: '#FFFFFF',
    emissiveMap: map,
    toneMapped: false,
    roughness: 0.5,
    metalness: 0,
    specularIntensity: 0.25,
    clearcoat: 0.22,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.3,
  });
}

/* ───────── 環境の映り込み・ライト ───────── */

/** 金属に映り込む部屋（RoomEnvironment）。描けない端末では映り込みなしで続ける */
export function Env({ intensity = 1 }: { intensity?: number }) {
  const get = useThree((st) => st.get);
  useEffect(() => {
    const { gl, scene } = get();
    let rt: THREE.WebGLRenderTarget | null = null;
    try {
      const pm = new THREE.PMREMGenerator(gl);
      rt = pm.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = rt.texture;
      scene.environmentIntensity = intensity;
      pm.dispose();
    } catch (e) {
      console.warn('3D environment unavailable', e);
    }
    return () => {
      scene.environment = null;
      rt?.dispose();
    };
  }, [get, intensity]);
  return null;
}

/** 浮かぶきらめき（ゆっくり上がって消える） */
export function Sparkles(props: Parameters<typeof SparkleField>[0]) {
  // 遅い機種では、きらめきを描かない
  return useGlQuality() === 'low' ? null : <SparkleField {...props} />;
}

function SparkleField({ still = false, count = 40, area = [4, 3, 2], color = '#FFFFFF', center = [0, 1.5, 0], size = 0.08 }: { still?: boolean; count?: number; area?: [number, number, number]; color?: string; center?: [number, number, number]; size?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: (((i * 37) % 101) / 101 - 0.5) * area[0],
        y: ((i * 53) % 97) / 97,
        z: (((i * 71) % 89) / 89 - 0.5) * area[2],
        s: 0.5 + ((i * 29) % 23) / 23,
        sp: 0.06 + ((i * 13) % 17) / 170,
      })),
    [count, area],
  );
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  useFrame(({ clock, camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    // 「視差効果を減らす」のときは動かさない（止まったきらめき）
    const t = still ? 4 : clock.elapsedTime;
    seeds.forEach((p, i) => {
      const y = (p.y + t * p.sp) % 1;
      const fade = Math.sin(y * Math.PI) * (0.6 + 0.4 * Math.sin(t * 3 + i));
      const s = size * p.s * Math.max(0.05, fade);
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p.set(center[0] + p.x, center[1] + (y - 0.5) * area[1], center[2] + p.z), camera.quaternion, tmp.s.setScalar(s)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={sparkleTex()} color={color} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </instancedMesh>
  );
}

/**
 * たくさんの電球と、そのまわりのにじむ光。何個あっても、電球で1回・光で1回だけ描く。
 * pulse: 時刻と番号から、光の大きさ（1がふつう）
 */
export function Bulbs({ points, colors, radius, halo, opacity = 0.85, overWall = false, pulse }: { points: [number, number, number][]; /** 交互に使う2色（電球・光） */ colors: { core: [string, string]; halo: [string, string] }; radius: number; halo: number; opacity?: number; /** 壁ぎわに置くとき、光が壁で切れないようにする */ overWall?: boolean; pulse?: (t: number, i: number) => number }) {
  const core = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  const [c0, c1] = colors.core;
  const [h0, h1] = colors.halo;
  useEffect(() => {
    const c = [new THREE.Color(c0), new THREE.Color(c1)];
    const h = [new THREE.Color(h0), new THREE.Color(h1)];
    points.forEach((p, i) => {
      core.current?.setMatrixAt(i, tmp.m.makeTranslation(...p));
      core.current?.setColorAt(i, c[i % 2]);
      glow.current?.setColorAt(i, h[i % 2]);
    });
    for (const mesh of [core.current, glow.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [points, c0, c1, h0, h1, tmp]);
  useFrame(({ clock, camera }) => {
    const mesh = glow.current;
    if (!mesh) return;
    points.forEach((p, i) => {
      tmp.m.compose(tmp.p.set(...p), camera.quaternion, tmp.s.setScalar(halo * Math.max(0.1, pulse?.(clock.elapsedTime, i) ?? 1)));
      mesh.setMatrixAt(i, tmp.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={core} args={[undefined, undefined, points.length]} frustumCulled={false}>
        <icosahedronGeometry args={[radius, 2]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* 壁ぎわの光は、奥行きを比べると壁で切れる。飾った物より先に描いて、物の前には出さない */}
      <instancedMesh ref={glow} args={[undefined, undefined, points.length]} frustumCulled={false} renderOrder={overWall ? -5 : 0}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={radialTex()} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={!overWall} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** 床に落ちるやわらかい影 */
export function SoftShadow({ w, d, pos, opacity = 0.45 }: { w: number; d: number; pos: [number, number, number]; opacity?: number }) {
  return (
    <mesh position={pos} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={radialTex()} color="#000000" transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/* ───────── 回せる台（キャンバス＋指の操作） ───────── */

/** 3D描画が失敗したら2Dに戻すための囲い */
export class GLBoundary extends Component<{ onFail?: (message: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidMount() {
    glOpened();
  }
  componentDidCatch(error: unknown) {
    this.props.onFail?.(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type Orbit = {
  /** 左右の回転（ラジアン） */
  yaw: number;
  /** 上下の角度（ラジアン、上から見下ろすほど大きい） */
  pitch: number;
  /** 見ている点からの距離 */
  r: number;
};

export type OrbitLimits = { yaw: [number, number]; pitch: [number, number]; r: [number, number] };

export type StageHandle = { snapshot: () => Promise<string | null> };

/** 指を離したあと、勢いですべる時間（秒） */
export const SLIDE = 0.16;

function Rig({ cam, target, idle, last }: { cam: { current: Orbit }; target: [number, number, number]; idle: boolean; last: { current: number } }) {
  const t = useMemo(() => new THREE.Vector3(...target), [target]);
  const want = useMemo(() => new THREE.Vector3(), []);
  const sway = useRef(0);
  useFrame(({ camera, clock }, delta) => {
    let { yaw, pitch } = cam.current;
    const { r } = cam.current;
    // しばらく触っていないときは、ゆっくり左右にゆれて立体感を見せる。触ったら、ゆれをすっと消す（急に向きを変えない）
    const dt = Math.min(delta, 0.1);
    const on = idle && clock.elapsedTime - last.current > 2.5;
    sway.current = clamp(sway.current + (on ? dt / 2 : -dt / 0.4), 0, 1);
    const k = THREE.MathUtils.smoothstep(sway.current, 0, 1);
    yaw += Math.sin(clock.elapsedTime * 0.35) * 0.16 * k;
    pitch += Math.sin(clock.elapsedTime * 0.27) * 0.03 * k;
    want.set(t.x + Math.sin(yaw) * Math.cos(pitch) * r, t.y + Math.sin(pitch) * r, t.z + Math.cos(yaw) * Math.cos(pitch) * r);
    camera.position.lerp(want, easeBy(0.15, delta));
    camera.lookAt(t);
  });
  return null;
}

function Clock({ lastRef, touchedRef }: { lastRef: { current: number }; touchedRef: { current: boolean } }) {
  useFrame(({ clock }) => {
    if (touchedRef.current) {
      lastRef.current = clock.elapsedTime;
    }
  });
  return null;
}

/**
 * 描く回数の調整。
 * - 画面を見ていない（ほかの画面に移った・アプリが裏）ときは描かない
 * - 触っている間と、離してから2秒は毎フレーム（60回/秒）
 * - 触っていないときは idleFps（なければ機種に合わせて 30・20回/秒。ゆれ・きらめき用）。「視差効果を減らす」のときは 4回/秒
 * iPhone の setTimeout は画面の書きかえの時にしか進まず、60回/秒のつもりでも30回、30回のつもりでも20回になるので、書きかえのたびに数えて決める
 */
export function FrameDriver({ active, touchAtRef, reduce, idleFps }: { active: boolean; touchAtRef: { current: number }; reduce: boolean; idleFps?: number }) {
  const get = useThree((st) => st.get);
  const usual = IDLE_FPS[useGlQuality()];
  const calm = reduce ? 4 : (idleFps ?? usual);
  // 止めた時の3Dの時計。もどったら続きから動かす
  const paused = useRef(0);
  useEffect(() => {
    const { clock, internal, setFrameloop } = get();
    if (!active) {
      if (get().frameloop !== 'never') setFrameloop('never');
      return;
    }
    // 描き方を切り替えると時計が0にもどるので、止めた時の時刻を入れ直す
    setFrameloop('demand');
    clock.elapsedTime = paused.current;
    return () => {
      paused.current = clock.elapsedTime;
      // 頼んであった1コマは描かない。止めたあとに描くと、時計が違う時刻になって、動きが飛ぶ
      internal.frames = 0;
      setFrameloop('never');
    };
  }, [active, get]);
  useEffect(() => {
    if (!active) return;
    const due = framePacer();
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const fps = Date.now() - touchAtRef.current < 2000 ? 60 : calm;
      if (fps < 10 || due(performance.now(), fps)) get().invalidate();
      if (fps < 10) timer = setTimeout(tick, 1000 / fps);
      else raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [active, calm, get, touchAtRef]);
  return null;
}

/* ───────── 描き方（遅い機種では軽くする） ───────── */

/** 一度軽くしたら、アプリを開いている間はそのまま（祭壇・痛バ・部屋で共通） */
let quality: GlQuality = startQuality(modelId);
const qualityWatchers = new Set<(q: GlQuality) => void>();

/** いまの描き方。low のときは、映り込み・きらめき・にじむ光を減らす */
export function useGlQuality(): GlQuality {
  const [q, setQ] = useState(quality);
  useEffect(() => {
    qualityWatchers.add(setQ);
    return () => {
      qualityWatchers.delete(setQ);
    };
  }, []);
  return q;
}

/** 指で回しているあいだ（毎フレーム描いているとき）の間隔を測り、遅さが続いたら軽くする */
export function QualityWatch({ touchAtRef }: { touchAtRef: { current: number } }) {
  const watch = useRef(slowWatch());
  const opened = useRef(0);
  useFrame((_, delta) => {
    const now = Date.now();
    opened.current ||= now;
    // 開いてすぐは画像の読み込みで遅いので測らない。触っていないときは、わざとゆっくり描いているので測らない
    if (quality === 'low' || now - opened.current < 4000 || now - touchAtRef.current > 1800) return;
    if (!watch.current(delta * 1000)) return;
    quality = 'low';
    qualityWatchers.forEach((f) => f('low'));
  });
  return null;
}

export function Grab({ grabRef }: { grabRef: { current: THREE.WebGLRenderer | null } }) {
  const { gl } = useThree();
  useEffect(() => {
    grabRef.current = gl;
  }, [gl, grabRef]);
  return null;
}

/**
 * 3D（GLView）の入れ物。中の3Dは、はじめに開いたときの大きさのまま最後まで変えず、見せる大きさだけを拡大・縮小で変える。
 * iPhone の expo-gl は、動いているあいだに GLView の大きさが変わると描く先を作り直し、そこで絵が止まる・固まるおそれがある。
 * base: 3Dの大きさ（はじめの1回だけ使う）、scale: 見せる倍率
 */
export function FixedGL({ base, scale, children }: { base: { w: number; h: number }; scale: (gl: { w: number; h: number }) => number; children: ReactNode }) {
  const [gl] = useState(base);
  const k = scale(gl);
  return <View style={{ width: gl.w, height: gl.h, transformOrigin: 'top left', transform: [{ scale: k }] }}>{children}</View>;
}

/**
 * 3Dの様子を「動作の記録」に残す：できた時・最初のコマを描いた時・見ている間は決まった間隔でコマ数と、コマの間がいちばん空いた時間。
 * 固まったとき、行が止まれば処理ごと、0コマなら絵だけ、間が長ければ描く重さ、と見分けるため。
 */
export function FrameLog({ label, active, onFrame }: { label: string; active: boolean; onFrame?: () => void }) {
  const drawn = useRef(0);
  const beat = useRef({ frames: 0, last: 0, longest: 0 });
  useEffect(() => {
    trail(`3D ${label} できた`);
    return () => trail(`3D ${label} 片付けた`);
  }, [label]);
  useEffect(() => {
    if (!active) return;
    let from = Date.now();
    const b = beat.current;
    const reset = () => Object.assign(b, { frames: 0, last: from, longest: 0 });
    reset();
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const beatNow = () => {
      const now = Date.now();
      trail(beatText(label, now - from, b.frames, Math.max(b.longest, now - b.last)));
      from = now;
      reset();
      timer = setTimeout(beatNow, beatWait(++n));
    };
    timer = setTimeout(beatNow, beatWait(0));
    return () => clearTimeout(timer);
  }, [label, active]);
  useFrame(() => {
    const now = Date.now();
    const b = beat.current;
    b.frames++;
    b.longest = Math.max(b.longest, now - b.last);
    b.last = now;
    // 2回目に呼ばれた時点で、1コマ目は描き終わっている
    if (++drawn.current !== 2) return;
    trail(`3D ${label} 描けた`);
    onFrame?.();
  });
  return null;
}

/** 高さ height に縮めて見せるときの、3Dの倍率と幅 */
export function shrink(full: { w: number; h: number }, height: number) {
  const k = Math.min(1, height / full.h);
  return { k, w: full.w * k, h: full.h * k };
}

/**
 * 指で回せる3Dの台。1本指で左右・上下に回し、2本指で拡大、2回タップで元の向き。
 * 描画に失敗したら onFail を呼ぶ（呼び出し側で2Dに戻す）。
 */
export function Stage({
  label,
  width,
  fullHeight,
  height,
  radius = 24,
  bg,
  start,
  limits,
  target,
  fov = 36,
  onFail,
  onReady,
  handle,
  children,
}: {
  /** 動作の記録に残す名前 */
  label: string;
  width: number;
  /** 3Dの高さ（途中で変えない） */
  fullHeight: number;
  /** 見せる高さ。低くすると、3Dの大きさは変えずに全体を縮めて見せる（飾りつけ中） */
  height: number;
  radius?: number;
  bg: string;
  start: Orbit;
  limits: OrbitLimits;
  target: [number, number, number];
  fov?: number;
  onFail?: (message: string) => void;
  onReady?: () => void;
  handle?: Ref<StageHandle | null>;
  children: ReactNode;
}) {
  const cam = useRef<Orbit>({ ...start });
  const from = useRef<Orbit>({ ...start });
  const touched = useRef(false);
  const last = useRef(0);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  // 「視差効果を減らす」のときは、触っていない間の自動のゆれをしない
  const reduce = useReduceMotion();
  const visible = useVisible();
  // 最後に触った時刻（開いた直後も2秒は毎フレーム描いて、画像の読み込みを待つ）
  const touchAt = useRef(0);
  useEffect(() => {
    touchAt.current = Date.now();
  }, []);

  useImperativeHandle(handle, () => ({
    snapshot: async () => (glRef.current ? snapshotGL(glRef.current) : null),
  }));

  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    activeOffsetX: [-6, 6],
    // 縦になぞったときは画面のスクロールに譲る（横に動かし始めたら上下の角度も変えられる）
    failOffsetY: [-14, 14],
    onBegin: () => {
      touched.current = true;
      touchAt.current = Date.now();
      from.current = { ...cam.current };
    },
    onUpdate: (e) => {
      touchAt.current = Date.now();
      cam.current = {
        ...cam.current,
        yaw: clamp(from.current.yaw - e.translationX / 220, limits.yaw[0], limits.yaw[1]),
        pitch: clamp(from.current.pitch + e.translationY / 420, limits.pitch[0], limits.pitch[1]),
      };
    },
    onDeactivate: (e) => {
      if (reduce) return;
      // 離したときの勢いの分だけ、すべらせて止める
      cam.current = {
        ...cam.current,
        yaw: clamp(cam.current.yaw - (e.velocityX * SLIDE) / 220, limits.yaw[0], limits.yaw[1]),
        pitch: clamp(cam.current.pitch + (e.velocityY * SLIDE * 0.7) / 420, limits.pitch[0], limits.pitch[1]),
      };
    },
    onFinalize: () => {
      touched.current = false;
      touchAt.current = Date.now();
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      touched.current = true;
      touchAt.current = Date.now();
      from.current = { ...cam.current };
    },
    onUpdate: (e) => {
      touchAt.current = Date.now();
      cam.current = { ...cam.current, r: clamp(from.current.r / e.scale, limits.r[0], limits.r[1]) };
    },
    onFinalize: () => {
      touched.current = false;
      touchAt.current = Date.now();
    },
  });
  const reset = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    onActivate: () => {
      touchAt.current = Date.now();
      cam.current = { ...start };
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, reset);
  const full = { w: width, h: fullHeight };
  const box = shrink(full, height);

  return (
    <GLBoundary onFail={onFail}>
      <GestureDetector gesture={gesture}>
        <View style={{ width: box.w, height: box.h, alignSelf: 'center', borderRadius: radius, overflow: 'hidden', backgroundColor: bg }}>
          <FixedGL base={full} scale={(gl) => box.h / gl.h}>
          <Canvas
            camera={{ position: [0, 2, 6], fov }}
            gl={GL_PROPS}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.05;
              protectGL(gl, onFail);
            }}>
            <color attach="background" args={[bg]} />
            <FrameLog label={label} active={visible} onFrame={onReady} />
            <Grab grabRef={glRef} />
            <FrameDriver active={visible} touchAtRef={touchAt} reduce={reduce} />
            <Clock lastRef={last} touchedRef={touched} />
            <Rig cam={cam} target={target} idle={!reduce} last={last} />
            <QualityWatch touchAtRef={touchAt} />
            <RainbowFlow still={reduce} />
            {children}
          </Canvas>
          </FixedGL>
        </View>
      </GestureDetector>
    </GLBoundary>
  );
}
