// 3Dの開封演出の形と、置く場所・動きの種（決まった乱数なので、毎回同じ絵になる）
import * as THREE from 'three';

import { roundedRectShape } from './kit';

function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 同じ形をたくさん、1回で描くための形。attrs は1個につき3つの値 */
function many(base: THREE.BufferGeometry, n: number, attrs: Record<string, (i: number) => [number, number, number]>) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const [k, v] of Object.entries(base.attributes)) g.setAttribute(k, v);
  g.instanceCount = n;
  for (const [name, at] of Object.entries(attrs)) {
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(at(i), i * 3);
    g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 3));
  }
  return g;
}
const seeds = (r: () => number) => (): [number, number, number] => [r(), r(), r()];
const quad = () => new THREE.PlaneGeometry(1, 1);

/** 台のまわり360度の客席。奥ほど高い */
export function lightsGeo(n: number) {
  const r = dice(11);
  return many(quad(), n, {
    aPos: () => {
      const a = r() * Math.PI * 2;
      const d = 3 + 14 * r() ** 0.8;
      // 舞台の奥は高い客席、カメラの側は平らな床
      const rise = Math.cos(a) < 0.2 ? Math.max(0, d - 4.5) * 0.34 : 0;
      return [Math.sin(a) * d, 0.1 + rise + r() * 0.4, Math.cos(a) * d];
    },
    aSeed: seeds(r),
  });
}
export function beamsGeo() {
  const r = dice(5);
  const n = 12;
  return many(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), n, {
    aBase: (i) => (i < 8 ? [(i - 3.5) * 1.5, 8.4, -3.5 + (i % 2) * 1.5] : [[-3.4, 3.4, -2.2, 2.2][i - 8], -0.2, -3.6]),
    aAim: (i) => (i < 8 ? [(i - 3.5) * 1.1, 0, -1] : [[-5, 5, -2.6, 2.6][i - 8], 8, -5]),
    aSeed: (i) => [[0, 0.33, 0.66][i % 3], r(), r()],
  });
}
export const gatherGeo = (n: number) => many(quad(), n, { aSeed: seeds(dice(31)) });
export const dustGeo = (n: number) => many(quad(), n, { aSeed: seeds(dice(41)) });
export function tapesGeo(n: number) {
  const r = dice(53);
  const strip = new THREE.PlaneGeometry(1, 1, 30, 1).translate(0.5, 0, 0);
  return many(strip, n, {
    aBase: (i) => [(i % 2 ? 1 : -1) * (1.9 + r() * 0.5), 0, i % 4 < 2 ? 0.9 + r() * 0.6 : -1.6 - r() * 0.8],
    aVel: (i) => [(i % 2 ? -1 : 1) * (r() * 4.4 - 0.9), 6.6 + r() * 4.6, (r() - 0.4) * 5],
    aSeed: seeds(r),
  });
}
export function confettiGeo(n: number) {
  const r = dice(67);
  return many(quad(), n, {
    aVel: () => {
      const a = r() * Math.PI * 2;
      const z = r() * 2 - 1;
      const k = Math.sqrt(1 - z * z);
      const v = 3 + 7 * r();
      return [Math.cos(a) * k * v, Math.sin(a) * k * v * 0.9 + 1.6, z * v];
    },
    aSeed: seeds(r),
  });
}

/** URのカードを包む結晶。面ごとに、面の中心・ふちまでの近さ・動きの種を持つ */
export function shellGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const r = dice(71);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  // 同じ角は同じだけずらして、面の割れ目が開かないようにする
  const nudge = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!nudge.has(key)) nudge.set(key, 0.88 + r() * 0.24);
    const k = nudge.get(key)!;
    p.setXYZ(i, p.getX(i) * 0.92 * k, p.getY(i) * 1.32 * k, p.getZ(i) * 0.66 * k);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3);
  const b = new Float32Array(p.count * 3);
  const s = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const mid = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3);
    const seed = [r(), r(), r()];
    for (let j = 0; j < 3; j++) {
      c.set(mid, (i + j) * 3);
      s.set(seed, (i + j) * 3);
      b[(i + j) * 3 + j] = 1;
    }
  }
  g.setAttribute('aC', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aB', new THREE.BufferAttribute(b, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 3));
  return g;
}

export const CARD_H = 1.4;
const R = 0.05;
const T = 0.03;
/** カードの厚みとふち */
export const cardBodyGeo = () => new THREE.ExtrudeGeometry(roundedRectShape(0.988, CARD_H - 0.012, R), { depth: T - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -T / 2 + 0.006);
/** カードの面（表・裏）。UV は 0..1 */
export function cardFaceGeo() {
  const g = new THREE.ShapeGeometry(roundedRectShape(1, CARD_H, R), 10);
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) + 0.5, pos.getY(i) / CARD_H + 0.5);
  return g;
}
export const FACE_Z = T / 2 + 0.001;

/* ───────── レア度の大きな文字（フォントは使わず、線から作る） ───────── */

type P = [number, number];
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 14): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

/** 中心の線に太さをつけた形。横の線は少し細くして、引きしまった文字にする */
function stroke(pts: P[], w = 0.25, thin = 0.72): THREE.Shape {
  const side = (s: number) =>
    pts.map(([x, y], i): P => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / l;
      const ny = (bx - ax) / l;
      return [x + nx * s * w * 0.5, y + ny * s * w * 0.5 * thin];
    });
  return new THREE.Shape([...side(1), ...side(-1).reverse()].map(([x, y]) => new THREE.Vector2(x, y)));
}

const LETTERS: Record<string, P[][]> = {
  S: [[...arc(0.4, 0.735, 0.285, 0.175, 25, 180), ...arc(0.4, 0.735, 0.285, 0.21, 180, 270, 8).slice(1), ...arc(0.4, 0.295, 0.3, 0.23, 90, 0, 8).slice(1), ...arc(0.4, 0.295, 0.3, 0.205, 0, -158).slice(1)]],
  R: [
    [[0.14, 0], [0.14, 1]],
    [[0.14, 0.91], [0.42, 0.91], ...arc(0.42, 0.68, 0.26, 0.23, 80, -80), [0.42, 0.45], [0.14, 0.45]],
    [[0.36, 0.47], [0.7, 0]],
  ],
  U: [[[0.13, 1], [0.13, 0.4], ...arc(0.42, 0.4, 0.29, 0.31, 180, 360), [0.71, 0.4], [0.71, 1]]],
};

/** 高さ1の立体文字。まん中が原点 */
export function wordGeo(word: string): THREE.BufferGeometry[] {
  const step = 0.88;
  const w = step * word.length - 0.06;
  return [...word].flatMap((ch, i) =>
    LETTERS[ch].map((pts) =>
      new THREE.ExtrudeGeometry(
        // 右へかたむけて、勢いを出す
        stroke(pts.map(([x, y]) => [x + i * step - w / 2 + (y - 0.5) * 0.16, y - 0.5])),
        { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelOffset: -0.02, bevelSegments: 3, curveSegments: 4 },
      ).translate(0, 0, -0.05),
    ),
  );
}
