// 推しの登録数の上限（無料は2人まで、Plus はプランの人数まで）。
// 画面やストアを読み込まないので、テストからそのまま使える。
import { oshiLimit } from './plus.ts';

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
export function canAddOshi(oshis: readonly OshiLike[], plusOshis: number | undefined | null, sampleId?: string): boolean {
  return countedOshis(oshis, sampleId) < oshiLimit(plusOshis);
}

/** あと何人追加できるか（プランを下げた・購読が終わったなどで上限を超えていても 0。マイナスにしない） */
export function oshisLeft(oshis: readonly OshiLike[], plusOshis: number | undefined | null, sampleId?: string): number {
  return Math.max(0, oshiLimit(plusOshis) - countedOshis(oshis, sampleId));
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
