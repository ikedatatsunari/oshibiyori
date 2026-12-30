// グッズの登録・削除と、登録数の上限（無料は10個まで、Plus はどのプランでも50個まで）。
// 画面やストアを読み込まないので、テストからそのまま使える。
import { FREE_GOODS, PLUS_GOODS } from './plus.ts';
import type { AppData, GoodsItem, Layer } from './types.ts';

type GoodsData = Pick<AppData, 'goods' | 'plus'>;

/** 登録できるグッズの数（無料は10個、Plus はどのプランでも50個） */
export function goodsLimit(d: Pick<AppData, 'plus'>): number {
  return d.plus ? PLUS_GOODS : FREE_GOODS;
}

/** 上限に達したときの見出し（「グッズの登録は無料で10個までです」「グッズの登録は50個までです」） */
export function goodsFullTitle(d: Pick<AppData, 'plus'>): string {
  return d.plus ? `グッズの登録は${PLUS_GOODS}個までです` : `グッズの登録は無料で${FREE_GOODS}個までです`;
}

/** 上限の言い方（「無料版は10個まで」「Plus は50個まで」） */
export function goodsLimitLabel(d: Pick<AppData, 'plus'>): string {
  return d.plus ? `Plus は${PLUS_GOODS}個まで` : `無料版は${FREE_GOODS}個まで`;
}

/**
 * あと何個登録できるか。
 * 数えるのは自分で登録したグッズ（推し全員の合計）。同じグッズの「個数」やガチャの景品は数えない。
 * 上限を入れる前の登録・復元・Plus の終了で上限を超えていても、登録済みのグッズは消さず、残りを0とするだけ。
 */
export function goodsLeft(d: GoodsData): number {
  return Math.max(0, goodsLimit(d) - (d.goods?.length ?? 0));
}

/** 上限に達した人への、また追加できるようになる条件の文。超えて登録済みなら、何個削除すればよいかも伝える */
export function goodsFullNote(count: number, limit: number = FREE_GOODS): string {
  const over = count - limit;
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

/**
 * ボードに自動で並べるときの位置と大きさ。15個までは3列×5段（今までどおり）。
 * それより多いと（Plus で50個まで登録できる）重ならないよう列と段を増やし、小さくする。
 */
export function boardGrid(total: number): (n: number) => { x: number; y: number; s: number } {
  if (total <= 15) return (n) => ({ x: 0.2 + (n % 3) * 0.3, y: 0.16 + (Math.floor(n / 3) % 5) * 0.2, s: 0.95 });
  const cols = total <= 24 ? 4 : 5;
  const rows = Math.ceil(total / cols);
  const w = 0.9 / cols;
  const h = 0.8 / rows;
  const s = 0.95 * Math.min(3 / cols, h / 0.2);
  return (n) => ({ x: 0.05 + w * ((n % cols) + 0.5), y: 0.16 + h * (Math.floor(n / cols) % rows), s });
}

/**
 * ボードに出す飾り。まだ置いていないグッズは格子状に並べて足し、ボードから外したグッズと消したグッズは出さない。
 * key はグッズごとに決まった値にする（描き直すたびに変わると、選択や指の動きが途切れる）
 */
export function boardLayers(d: Pick<AppData, 'goods' | 'goodsBoard' | 'goodsOff'>): Layer[] {
  const goods = d.goods ?? [];
  const cur = (d.goodsBoard ?? []).filter((l) => l.kind !== 'goods' || goods.some((g) => g.id === l.ref));
  const skip = new Set([...cur.filter((l) => l.kind === 'goods').map((l) => l.ref), ...(d.goodsOff ?? [])]);
  const fresh = goods.filter((g) => !skip.has(g.id));
  const grid = boardGrid(cur.length + fresh.length);
  const added = fresh.map((g, i): Layer => {
    const n = cur.length + i;
    return { key: `goods-${g.id}`, kind: 'goods', ref: g.id, ...grid(n), r: ((n * 37) % 15) - 7 };
  });
  return [...cur, ...added];
}

/** ボードを保存する。ボードにないグッズは「外した」ことにして、勝手に並べ直さない（また置けば戻る） */
export function saveBoard(d: AppData, layers: Layer[]): AppData {
  const placed = new Set(layers.filter((l) => l.kind === 'goods').map((l) => l.ref));
  return { ...d, goodsBoard: layers, goodsOff: (d.goods ?? []).map((g) => g.id).filter((id) => !placed.has(id)) };
}

/** グッズを消す。ボード・痛バ・譲の一覧・マイホームに置いたままにしない */
export function removeGoods(d: AppData, id: string): AppData {
  const noLayer = (l: Layer) => l.kind !== 'goods' || l.ref !== id;
  const room = d.home?.room3d;
  return {
    ...d,
    goods: d.goods?.filter((g) => g.id !== id),
    goodsBoard: d.goodsBoard?.filter(noLayer),
    goodsOff: d.goodsOff?.filter((x) => x !== id),
    itabag: d.itabag ? { ...d.itabag, slots: d.itabag.slots.map((x) => (x === id ? null : x)) } : d.itabag,
    trade: d.trade ? { ...d.trade, give: d.trade.give.filter((x) => x.id !== id) } : d.trade,
    home: d.home
      ? {
          ...d.home,
          layers: d.home.layers?.filter(noLayer),
          room3d: room ? { ...room, slots: Object.fromEntries(Object.entries(room.slots).filter(([, v]) => v?.kind !== 'goods' || v.ref !== id)) } : room,
        }
      : d.home,
  };
}
