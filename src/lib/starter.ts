// はじめて開いた人のホーム（龍青の見本の飾りつけ）と、龍青を自分の推しに入れ替える決まりごと。
// 見本の飾りつけは保存せず、starter の印がある人にだけ毎回ここから作る。自分で変えた分だけが home.room3d・homeTheme に保存される。
// ガチャの景品も見本に使うが、持ち物には足さない（図鑑・所持数・確率は変わらない）。使うのは SR まで
import { moveOshiGacha } from './gacha/engine.ts';
import { moveArt } from './room-decor.ts';
import { removeOshi } from './oshi-ops.ts';
import { defaultRoom, ROOM_THEMES } from './room3d.ts';
import type { AppData, Decor, GoodsItem, HomeTheme, Oshi, Room3D, SlotItem } from './types.ts';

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

/** ホームの着せ替えが、見本のまま（ガチャで当てた背景・文字に替えただけなら、見本のままとみなす） */
function sampleTheme(t: HomeTheme | undefined): boolean {
  return !t || (!!t.bgItem && t.bg === STARTER_THEME.bg && t.effect === STARTER_THEME.effect && JSON.stringify(t.stickers) === JSON.stringify(STARTER_THEME.stickers));
}

/** 部屋が、見本のまま（ガチャで当てたお部屋・アイテムに替えただけなら、見本のままとみなす） */
function sampleRoom(d: AppData, charaId: string): boolean {
  const room = d.home?.room3d;
  if (!room) return true;
  const sample = starterRoom(d.oshis, d.goods ?? [], charaId).slots;
  return !!room.theme && Object.entries(sample).every(([k, v]) => {
    const now = room.slots[k];
    return !!now && (now.kind === 'item' || now.ref === v?.ref || now.ref === charaId);
  });
}

/** 入れ替えのボタンを出すか：龍青だけで、ホームも部屋も龍青も見本のままの間だけ（ガチャの結果からの装備では消えない） */
export function offerSwap(d: AppData, chara: Chara): boolean {
  return !!d.starter && onlyChara(d, chara.id) && !charaTouched(d, chara) && sampleTheme(d.homeTheme) && sampleRoom(d, chara.id);
}

/** 龍青に付けた、ガチャで当てたフレームとエフェクト。入れ替えた推しに引きつぐ（見本のまま・持っていない物は引きつがない） */
function wonDecor(d: AppData, charaId: string): Decor | undefined {
  const { frame, effect } = d.oshis.find((o) => o.id === charaId)?.decor ?? {};
  const won = (id?: string) => (id && (d.gacha?.owned[id] ?? 0) > 0 ? id : undefined);
  const decor = { ...(won(frame) ? { frame } : {}), ...(won(effect) ? { effect } : {}) };
  return Object.keys(decor).length ? decor : undefined;
}

/** 龍青に、自分で付けた物があるか（入れ替えると消える物。写真・名前・テーマソング・記念日など） */
export function charaTouched(d: AppData, chara: Chara): boolean {
  const o = d.oshis.find((x) => x.id === chara.id);
  if (!o) return false;
  const ours = (uri?: string) => !uri || !!d.charaFiles?.includes(uri);
  const seedDays = [`${chara.id}-bday`, `${chara.id}-start`];
  return (
    o.name !== chara.name || !ours(o.photoUri) || !ours(o.cutoutUri) || !!(o.heroUri || o.song || o.links || o.likes || o.countText) ||
    d.anniversaries.some((a) => a.oshiId === chara.id && !seedDays.includes(a.id))
  );
}

/**
 * 龍青を自分の推しに入れ替える。保存を押したときに1回で行い、途中のデータは作らない。
 * 飾りつけは残し、龍青が写っている所だけを新しい推しにする。龍青で集めた物（ガチャの景品・祭壇・ストーリー、記録やグッズに付けた推し）は新しい推しに移す。
 * 龍青の記念日は消える。ふつうの削除（removeOshi）は、景品もストーリーも移さない。
 * 龍青がもういなければ、推しを足す・直すだけ（保存を2回押しても同じ結果）
 */
export function swapChara(d: AppData, oshi: Oshi, charaId: string): { data: AppData; files: string[] } {
  const { data, files } = removeOshi(d, charaId);
  if (data === d) {
    // 2回目の保存。引きついだフレーム・エフェクトは残す
    const decor = oshi.decor ?? d.oshis.find((o) => o.id === oshi.id)?.decor;
    const saved = decor ? { ...oshi, decor } : oshi;
    const has = d.oshis.some((o) => o.id === oshi.id);
    return { data: { ...d, oshis: has ? d.oshis.map((o) => (o.id === oshi.id ? saved : o)) : [...d.oshis, saved] }, files };
  }
  const others = data.oshis.filter((o) => o.id !== oshi.id);
  const decor = wonDecor(d, charaId);
  const next: AppData = { ...data, oshis: [decor ? { ...oshi, decor: { ...decor, ...oshi.decor } } : oshi, ...others], homeOshiId: oshi.id, charaFiles: undefined };

  if (d.widgetOshiId === charaId) next.widgetOshiId = oshi.id;
  if (d.widgetStyle === 'ryusei') next.widgetStyle = undefined;
  const isChara = (v: { kind: string; ref: string }) => (v.kind === 'oshi' || v.kind === 'cutout') && v.ref === charaId;
  const shows = (v: SlotItem) => isChara(v) || (v.kind === 'item' && v.ref === 'st-ryusei');
  if (d.home?.room3d) {
    const slots = Object.fromEntries(Object.entries(d.home.room3d.slots).map(([k, v]) => [k, v && shows(v) ? standing(oshi) : v]));
    next.home = { ...next.home!, room3d: { ...d.home.room3d, slots } };
  }
  if (d.goodsBoard) next.goodsBoard = d.goodsBoard.map((l) => (isChara(l) ? { ...l, ...standing(oshi) } : l));

  // 2Dの部屋の自由配置（前の版のデータ）
  if (d.home) next.home = { ...next.home!, oshiIds: d.home.oshiIds.map((id) => (id === charaId ? oshi.id : id)), ...(d.home.layers ? { layers: d.home.layers.map((l) => (isChara(l) ? { ...l, ...standing(oshi) } : l)) } : {}) };

  const same = (id: string) => (id === charaId ? oshi.id : id);
  const tagged = <T extends { oshiIds: string[] }>(list?: T[]) => list?.map((x) => (x.oshiIds.includes(charaId) ? { ...x, oshiIds: [...new Set(x.oshiIds.map(same))] } : x));
  next.stories = d.stories?.map((c) => (c.oshiId === charaId ? { ...c, oshiId: oshi.id } : c));
  next.logs = tagged(d.logs);
  next.goods = tagged(d.goods);
  next.lives = tagged(d.lives);
  next.todos = d.todos?.map((t) => (t.oshiId === charaId ? { ...t, oshiId: oshi.id } : t));
  if (data.gacha) {
    const shown = new Set(Object.values(d.home?.room3d?.slots ?? {}).flatMap((v) => (v?.kind === 'gacha' ? [v.ref] : [])));
    const { art, old } = moveArt(data.gacha.art, charaId, oshi.id, shown);
    next.gacha = { ...moveOshiGacha(data.gacha, charaId, oshi.id), ...(art ? { art } : {}) };
    files.push(...old);
  }
  return { data: next, files };
}
