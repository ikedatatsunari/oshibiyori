// 推しの登録数の上限（無料は2つまで、Plus は無制限）。
// 画面やストアを読み込まないので、テストからそのまま使える。
import { FREE_OSHIS } from './plus.ts';

type OshiLike = { id: string };

/** 上限に数える推しの数。同梱のサンプル推し（公式キャラ）は数えない。グループ（箱推し）も1つと数える */
export function countedOshis(oshis: readonly OshiLike[], sampleId?: string): number {
  return oshis.filter((o) => o.id !== sampleId).length;
}

/**
 * 新しく推しを追加できるか。
 * すでに上限を超えて登録している人（上限を入れる前の版で登録した人）のデータは消さず、追加だけを止める。
 * 登録済みの推しの編集・削除はいつでもできる。
 */
export function canAddOshi(oshis: readonly OshiLike[], plus: boolean | undefined, sampleId?: string): boolean {
  if (plus) return true;
  return countedOshis(oshis, sampleId) < FREE_OSHIS;
}

/** 無料版であと何人追加できるか（Plus は Infinity） */
export function oshisLeft(oshis: readonly OshiLike[], plus: boolean | undefined, sampleId?: string): number {
  if (plus) return Infinity;
  return Math.max(0, FREE_OSHIS - countedOshis(oshis, sampleId));
}

/**
 * 引っ越し（取り込み）で選んだ推しを、あと追加できる人数までにする。
 * 選んだ順（上から）に残し、超えた分の選択だけ外す。すでに登録済みの推しには触れない。
 */
export function capIncluded(include: readonly boolean[], room: number): boolean[] {
  let left = Math.max(0, room);
  return include.map((on) => {
    if (!on) return false;
    if (left <= 0) return false;
    left--;
    return true;
  });
}
