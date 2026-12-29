// 痛バの並べ方（3D・2D共通）。ガチャの缶バッジの数から窓の形と大きさを決める
import { slotPoints, type Pt } from './itabag.ts';
import type { Itabag } from './types.ts';

/**
 * 缶バッジの直径（窓の幅に対する割合）。
 * 円・ハートは段ごとに半分ずらして詰めるので、横の間隔 1/(size+2.5) より少し小さくして重ならないようにする。
 */
export function badgeFrac(shape: Itabag['shape'], size: number): number {
  return shape === 'square' ? (1 / size) * 0.9 : (1 / (size + 2.5)) * 0.98;
}

/**
 * ガチャの缶バッジ n 個がちょうど入る窓を選ぶ（大きさ 3〜6）。
 * ハートは点の数が n 以上になる一番小さい大きさ、四角は √n を切り上げた一辺。
 * 入りきらない分は並べない（6でも足りないとき）。
 */
export function gachaBagLayout(n: number, heart: boolean): { shape: Itabag['shape']; size: number; points: Pt[] } {
  const shape: Itabag['shape'] = heart ? 'heart' : 'square';
  let size = 6;
  if (heart) {
    for (let s = 3; s <= 6; s++)
      if (slotPoints('heart', s).length >= n) {
        size = s;
        break;
      }
  } else size = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(Math.max(1, n)))));
  return { shape, size, points: slotPoints(shape, size) };
}
