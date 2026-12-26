// 3Dの部屋の形づくり（three.js の形をまとめる・木目や布の貼り方・壁に焼き込む明かり）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 部屋の左奥の角（壁の面）と、天井の高さ、床と壁を張る長さ */
export const CORNER = -3;
export const CEIL = 4.15;
export const SPAN = 16;
/** 腰壁（下半分の板張り）の高さ */
export const DADO = 1.0;

type Axis = 'x' | 'y' | 'z';
/** 箱の面。+x から順に BoxGeometry の並び */
const FACES = ['+x', '-x', '+y', '-y', '+z', '-z'] as const;
type Face = (typeof FACES)[number];

/** 木目の向き（grain）に沿って、実寸で絵が並ぶように UV を付ける */
function grainUV(g: THREE.BufferGeometry, grain: Axis) {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uv = new Float32Array(p.count * 2);
  const at = (i: number, a: Axis) => (a === 'x' ? p.getX(i) : a === 'y' ? p.getY(i) : p.getZ(i));
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i));
    const ny = Math.abs(n.getY(i));
    const nz = Math.abs(n.getZ(i));
    const face: Axis = nx > ny && nx > nz ? 'x' : ny > nz ? 'y' : 'z';
    const rest = (['x', 'y', 'z'] as const).filter((a) => a !== face);
    const along = rest.includes(grain) ? grain : rest[0];
    const across = rest[0] === along ? rest[1] : rest[0];
    uv.set([at(i, along) / 1.3, at(i, across) / 0.9], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export type BoxSpec = { size: [number, number, number]; at: [number, number, number]; grain?: Axis; /** 角の丸み（0なら直角） */ round?: number; /** 描かない面（壁に付いて見えない裏など） */ hide?: Face[] };

/** 直角の箱から、見えない面を抜く（1面＝三角2つ＝頂点6つ） */
function dropFaces(g: THREE.BufferGeometry, hide: Face[]) {
  for (const name of ['position', 'normal', 'uv']) {
    const a = g.getAttribute(name);
    const n = 6 * a.itemSize;
    const keep = FACES.flatMap((f, i) => (hide.includes(f) ? [] : [a.array.slice(i * n, (i + 1) * n)]));
    g.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(keep.flatMap((x) => [...x])), a.itemSize));
  }
}

/** たくさんの箱を1つの形にまとめる（描く回数を1回にする） */
export function boxes(specs: BoxSpec[]): THREE.BufferGeometry {
  const parts = specs.map(({ size: [w, h, d], at, grain = 'x', round = 0, hide }) => {
    const box = round > 0 ? new RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d);
    const g = box.index ? box.toNonIndexed() : box;
    if (g !== box) box.dispose();
    if (hide && !round) dropFaces(g, hide);
    g.translate(...at);
    return grainUV(g, grain);
  });
  const out = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return out;
}

/** 別々に作った形を1つにまとめる */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(flat);
  flat.forEach((g) => g.dispose());
  parts.forEach((g) => g.dispose());
  return out;
}

/** ひだのある布（カーテン）。上は細かく、下へいくほど広がる */
export function drape(w: number, h: number, folds: number, depth = 0.045) {
  const g = new THREE.PlaneGeometry(w, h, folds * 6, 3);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / h;
    p.setX(i, p.getX(i) * (0.86 + 0.14 * t));
    p.setZ(i, Math.sin((p.getX(i) / w + 0.5) * folds * Math.PI * 2) * depth * (0.7 + 0.5 * t));
  }
  g.computeVertexNormals();
  return g;
}

export type WallLight = {
  /** 壁の色 */
  color: string;
  /** 電飾の光の色と強さ */
  glow: string;
  glowPower: number;
  /** 全体の明るさ（夜は暗く） */
  level: number;
};

const bump = (v: number, at: number, width: number) => Math.exp(-(((v - at) / width) ** 2));

/**
 * 壁の板（左奥の角から横へ SPAN）。角・床ぎわ・天井ぎわの暗さと、電飾の照り返しを色として焼き込む。
 * ライトの計算をしないので軽く、選んだ壁の色がそのまま出る
 */
export function litWall(y0: number, y1: number, { color, glow, glowPower, level }: WallLight) {
  const cols = 22;
  const rows = 12;
  const g = new THREE.PlaneGeometry(SPAN, y1 - y0, cols, rows);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const base = new THREE.Color(color);
  const add = new THREE.Color(glow);
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    // 角の近くほど細かく分ける
    const q = p.getX(i) / SPAN + 0.5;
    const u = q * q * SPAN;
    const y = p.getY(i) + (y0 + y1) / 2;
    p.setXYZ(i, u, y, 0);
    uv.setXY(i, u / 2.4, y / 2.4);
    const shade = level * (1 - 0.34 * Math.exp(-u / 0.42)) * (1 - 0.3 * Math.exp(-y / 0.3)) * (1 - 0.26 * Math.exp(-(CEIL - y) / 0.4)) * (1 - 0.3 * THREE.MathUtils.smoothstep(u, 3.5, 10));
    const lamp = glowPower * (bump(y, 3.55, 0.75) * THREE.MathUtils.smoothstep(9 - u, 0, 5) + 0.14 * bump(y, 2.1, 1.1) * bump(u, 2.2, 1.8));
    out.set([base.r * shade + add.r * lamp, base.g * shade + add.g * lamp, base.b * shade + add.b * lamp], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}
