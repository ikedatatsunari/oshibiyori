// はじめて開いた人のホーム（龍青の見本の飾りつけ）と、龍青を自分の推しに入れ替える決まりごと。
// 見本の飾りつけは保存せず、starter の印がある人にだけ毎回ここから作る。自分で変えた分だけが home.room3d・homeTheme に保存される。
// ガチャの景品も見本に使うが、持ち物には足さない（図鑑・所持数・確率は変わらない）。使うのは SR まで
import { prizeOfArt } from './room-decor.ts';
import { removeOshi } from './oshi-ops.ts';
import { defaultRoom, ROOM_THEMES } from './room3d.ts';
import type { AppData, GoodsItem, HomeTheme, Oshi, Room3D, SlotItem } from './types.ts';

type Chara = { id: string; name: string };

/** 見本のホーム：夜の街あかりに、キラキラと4つのスタンプ */
export const STARTER_THEME: HomeTheme = {
  bg: 'ryusei',
  bgItem: 'bg-city',
  effect: 'sparkle',
  stickers: ['st-star', 'st-crown', 'st-ring', 'st-mic'],
};

const item = (ref: string): SlotItem => ({ kind: 'item', ref });

/** 見本の部屋の小物（推しとグッズが入る場所のほか） */
const STARTER_ITEMS: Record<string, SlotItem> = {
  'floor-l': item('prop-couch'),
  'floor-r': item('prop-plant'),
  'floor-f': item('prop-bear'),
  'wall-b': item('st-dove'),
  'desk-1': item('prop-headphone'),
  'desk-2': item('prop-candle'),
  'shelf-2-0': item('st-star'),
  'shelf-2-1': item('st-crown'),
  'shelf-2-2': item('st-ticket'),
  'shelf-1-0': item('st-mic'),
  'shelf-1-2': item('prop-penlight'),
  'shelf-0-0': item('prop-camera'),
  'shelf-0-1': item('st-letter'),
  'shelf-0-2': item('st-ring'),
};

/** グッズを登録した人は、見やすい段から自分のグッズに置きかわる */
const GOODS_ORDER = ['shelf-1-1', 'shelf-1-0', 'shelf-1-2', 'shelf-2-1', 'shelf-2-0', 'shelf-2-2', 'shelf-0-1', 'shelf-0-0', 'shelf-0-2'];

const standing = (o: Oshi) => ({ kind: o.cutoutUri ? 'cutout' : 'oshi', ref: o.id }) as const;

const hasPicture = (o: Oshi) => !!(o.photoUri || o.cutoutUri);

/** 見本の部屋。推しの所には、いま登録している推しが入る */
export function starterRoom(oshis: Oshi[], goods: GoodsItem[], charaId: string): Room3D {
  const slots: Room3D['slots'] = { ...STARTER_ITEMS };
  const [main, ...rest] = oshis;
  if (main && !hasPicture(main)) {
    // 写真を付けるまでは、小物で埋めておく（付けると、下の飾り方に変わる）
    slots['floor-c'] = item('prop-bear');
    slots['floor-f'] = item('st-pinkheart');
    slots['wall-l1'] = item('st-pinkheart');
    slots['wall-l2'] = item('st-ribbon');
    slots['shelf-1-1'] = item('st-ribbon');
  } else if (main) {
    const photo: SlotItem = { kind: 'oshi', ref: main.id };
    slots['floor-c'] = standing(main);
    slots['wall-l1'] = photo;
    // 龍青は、写真と絵のちがうちびキャラのスタンプも飾る
    slots['wall-l2'] = main.id === charaId ? item('st-ryusei') : photo;
    slots['shelf-1-1'] = photo;
  }
  rest.filter(hasPicture).slice(0, 2).forEach((o, i) => (slots[i ? 'floor-r' : 'floor-l'] = standing(o)));
  goods.slice(0, GOODS_ORDER.length).forEach((g, i) => (slots[GOODS_ORDER[i]] = { kind: 'goods', ref: g.id }));
  return { ...ROOM_THEMES['room-ryusei'], theme: 'room-ryusei', slots };
}

/** いまの部屋。自分で模様替えした部屋があればそれ、なければはじめの部屋 */
export function currentRoom(d: AppData, owned: string[], charaId: string): Room3D {
  if (d.home?.room3d) return d.home.room3d;
  const goods = d.goods ?? [];
  if (d.starter) return starterRoom(d.oshis, goods, charaId);
  return defaultRoom(d.oshis, goods, owned, ['prop-plant', 'prop-bear', 'prop-cake', 'prop-headphone', 'prop-guitar']);
}

/** いまのホームの着せ替え。自分で選んでいなければ、はじめの着せ替え */
export function currentTheme(d: AppData, oshi: Oshi | undefined, charaId: string): HomeTheme {
  if (d.homeTheme) return d.homeTheme;
  return d.starter ? STARTER_THEME : { bg: oshi?.id === charaId ? 'ryusei' : 'oshi', effect: 'hearts' };
}

/** 登録している推しが龍青だけか（登録画面で入れ替えを選べる） */
export function onlyChara(d: AppData, charaId: string): boolean {
  return d.oshis.length === 1 && d.oshis[0].id === charaId;
}

/** 入れ替えのボタンを出すか：龍青だけで、ホームも部屋も龍青もまだ手を加えていない間だけ */
export function offerSwap(d: AppData, chara: Chara): boolean {
  return !!d.starter && onlyChara(d, chara.id) && d.oshis[0].name === chara.name && !d.oshis[0].heroUri && !d.homeTheme && !d.home?.room3d;
}

/**
 * 龍青を自分の推しに入れ替える。保存を押したときに1回で行い、途中のデータは作らない。
 * 飾りつけは残し、龍青が写っている所だけを新しい推しにする。龍青の記念日は消え、ガチャの記録は残る（removeOshi と同じ）。
 * 龍青がもういなければ、推しを足す・直すだけ（保存を2回押しても同じ結果）
 */
export function swapChara(d: AppData, oshi: Oshi, charaId: string): { data: AppData; files: string[] } {
  const { data, files } = removeOshi(d, charaId);
  const others = data.oshis.filter((o) => o.id !== oshi.id);
  const next: AppData = { ...data, oshis: [oshi, ...others], homeOshiId: oshi.id };
  if (data === d) return { data: { ...d, oshis: d.oshis.some((o) => o.id === oshi.id) ? d.oshis.map((o) => (o.id === oshi.id ? oshi : o)) : [...d.oshis, oshi] }, files };

  if (d.widgetOshiId === charaId) next.widgetOshiId = oshi.id;
  if (d.widgetStyle === 'ryusei') next.widgetStyle = undefined;
  const isChara = (v: { kind: string; ref: string }) => (v.kind === 'oshi' || v.kind === 'cutout') && v.ref === charaId;
  const shows = (v: SlotItem) => isChara(v) || (v.kind === 'item' && v.ref === 'st-ryusei') || (v.kind === 'gacha' && prizeOfArt(d.gacha?.art, v.ref)?.oshiId === charaId);
  if (d.home?.room3d) {
    const slots = Object.fromEntries(Object.entries(d.home.room3d.slots).map(([k, v]) => [k, v && shows(v) ? standing(oshi) : v]));
    next.home = { ...next.home!, room3d: { ...d.home.room3d, slots } };
  }
  if (d.goodsBoard) next.goodsBoard = d.goodsBoard.map((l) => (isChara(l) ? { ...l, ...standing(oshi) } : l));
  return { data: next, files };
}
