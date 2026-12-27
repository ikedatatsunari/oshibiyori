// 動く3DのSSR・URアイテム（絵の対応は components/item3d-assets.ts）。
// 絵は scripts/item3d で描いた自作の物。止まった絵（いちばんきれいな瞬間）と、コマを並べた動く絵の2枚で1組

/** 1枚の絵として置ける物（スタンプ・インテリア・お部屋の見本）。id はアイテムの id と同じ */
export const SPRITE3D_IDS = ['st-gem', 'prop-crystal', 'room-sakura'] as const;
export type Sprite3DId = (typeof SPRITE3D_IDS)[number];

const sprites: ReadonlySet<string> = new Set(SPRITE3D_IDS);
export const isSprite3D = (id: string | undefined): id is Sprite3DId => !!id && sprites.has(id);

/** 立体の額（丸と四角の2つの形を持つ） */
export const FRAME3D_IDS = ['frame-gold'] as const;
export type Frame3DId = (typeof FRAME3D_IDS)[number];
const frames: ReadonlySet<string> = new Set(FRAME3D_IDS);
export const isFrame3D = (id: string | undefined): id is Frame3DId => !!id && frames.has(id);

/** 立体の額の絵の、写真の枠（size）に対する大きさと、写真の窓の大きさ・角の丸み */
export const FRAME3D_FIT = { art: 1.214, window: 0.872, corner: 0.085 };

export type LoopShape = { frames: number; cols: number; secs: number };

/**
 * コマを並べた絵を、1コマ分の窓の中で段々に動かすための表（0〜1の時刻 → 位置）。
 * phase だけ進んだコマから始める。止まった絵とつなげるときは 0
 */
export function stepTable({ frames: n, cols }: LoopShape, size: number, phase = 0) {
  const at: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const from = Math.round(phase * n) % n;
  for (let i = 0; i < n; i++) {
    const k = (i + from) % n;
    at.push(i / n, (i + 0.999) / n);
    x.push(-(k % cols) * size, -(k % cols) * size);
    y.push(-Math.floor(k / cols) * size, -Math.floor(k / cols) * size);
  }
  at[at.length - 1] = 1;
  // 引き算の 0 は -0 になる
  return { at, x: x.map((v) => v || 0), y: y.map((v) => v || 0) };
}
