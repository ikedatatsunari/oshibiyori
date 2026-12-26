// グッズの登録・削除と、登録数の上限（無料は10個まで、Plus はどのプランでも上限なし）。
// 画面やストアを読み込まないので、テストからそのまま使える。
import { FREE_GOODS } from './plus.ts';
import type { AppData, GoodsItem } from './types.ts';

type GoodsData = Pick<AppData, 'goods' | 'plus'>;

/**
 * あと何個登録できるか。Plus は Infinity。
 * 数えるのは自分で登録したグッズ（推し全員の合計）。同じグッズの「個数」やガチャの景品は数えない。
 * 上限を入れる前の登録・復元・Plus の終了で10個を超えていても、登録済みのグッズは消さず、残りを0とするだけ。
 */
export function goodsLeft(d: GoodsData): number {
  if (d.plus) return Infinity;
  return Math.max(0, FREE_GOODS - (d.goods?.length ?? 0));
}

/** 無料の上限に達した人への、また追加できるようになる条件の文。超えて登録済みなら、何個削除すればよいかも伝える */
export function goodsFullNote(count: number): string {
  const over = count - FREE_GOODS;
  return over > 0 ? `いま${count}個なので、${over + 1}個削除するとまた追加できます。` : '登録済みのグッズを削除すると、また追加できます。';
}

/**
 * グッズを保存する。グッズを増やすときは必ずここを通す。
 * 登録済みのグッズの変更はいつでもできる。新しいグッズは上限に達していると足さず、d をそのまま返す。
 */
export function saveGoods<D extends GoodsData>(d: D, item: GoodsItem): D {
  const goods = d.goods ?? [];
  if (goods.some((g) => g.id === item.id)) return { ...d, goods: goods.map((g) => (g.id === item.id ? item : g)) };
  if (goodsLeft(d) === 0) return d;
  return { ...d, goods: [item, ...goods] };
}

/** グッズを消す。ボード・痛バ・譲の一覧に置いたままにしない */
export function removeGoods(d: AppData, id: string): AppData {
  return {
    ...d,
    goods: (d.goods ?? []).filter((g) => g.id !== id),
    goodsBoard: (d.goodsBoard ?? []).filter((l) => l.ref !== id),
    itabag: d.itabag ? { ...d.itabag, slots: d.itabag.slots.map((x) => (x === id ? null : x)) } : d.itabag,
    trade: d.trade ? { ...d.trade, give: d.trade.give.filter((x) => x.id !== id) } : d.trade,
  };
}
