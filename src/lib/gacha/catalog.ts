// 推しカードガチャのアイテム一覧と、弾（シリーズ）の一覧。
// 弾を1つ足し、アイテムに series をつけて並べるだけで、新しいガチャになる（提供割合・図鑑・交換所も自動で増える）。
// 将来はサーバーから同じ形のJSONを配って、iOSビルドなしで追加できるようにする。

import { ITEM_TYPE_LABELS, ITEM_USES, ITEMS, type ItemType, type Rarity } from '../items.ts';

/** 0=R 1=SR 2=SSR 3=UR */
export type GachaRarity = 0 | 1 | 2 | 3;

/**
 * bday = お誕生日ガチャのカード（リボン・ろうそく・ケーキ）
 * deco = 着せ替え・模様替えのアイテム（lib/items.ts の Item。同じ id）。推しごとではなく、すべての推しで共通
 */
export type GachaType = 'frame' | 'badge' | 'cheki' | 'uchiwa' | 'sticker' | 'bday' | 'deco';

export type GachaItem = {
  id: string;
  /** どの弾のアイテムか（なければ第1弾） */
  series?: string;
  type: GachaType;
  rarity: GachaRarity;
  name: string;
  /** トレカ枠の柄 */
  pattern?: 'basic' | 'lace' | 'stars' | 'aurora';
  /** 缶バッジのふち */
  rim?: 'oshi' | 'holo' | 'gold' | 'aurora';
  /** チェキ・うちわの見た目 */
  style?: 'white' | 'dots' | 'foil' | 'sign' | 'basic' | 'double' | 'gold' | 'neon';
  /** チェキの一言 */
  text?: string;
  /** うちわの文字（上段・下段） */
  lines?: [string, string];
  /** シールのセット */
  set?: 'heart' | 'star' | 'crown' | 'holo';
  /** トレカのふちの色（ショップの色違い）。メタルの色を左上から順に */
  tint?: [string, string, ...string[]];
  /** deco の種類（フレーム・背景・テンプレート・フォントなど）。絵は itemById(id) から描く */
  deco?: ItemType;
};

export const GACHA_RARITIES: {
  label: 'R' | 'SR' | 'SSR' | 'UR';
  /** 提供割合（%） */
  rate: number;
  /** 枠や文字のメタル色 */
  metal: [string, string, ...string[]];
  /** 演出の光の色 */
  glow: string;
}[] = [
  { label: 'R', rate: 55, metal: ['#E8F4FF', '#8EC9FF', '#4F9BE8', '#BFE3FF'], glow: '#6CC4FF' },
  { label: 'SR', rate: 30, metal: ['#FFFFFF', '#C9D2E0', '#8A96AC', '#EEF2F8'], glow: '#D9E4FF' },
  { label: 'SSR', rate: 12, metal: ['#FFF6C9', '#F2C75C', '#B8841F', '#FFE9A3'], glow: '#FFD36B' },
  { label: 'UR', rate: 3, metal: ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF'], glow: '#FFFFFF' },
];

export const GACHA_TYPE_LABELS: Record<GachaType, string> = {
  frame: 'トレカ',
  badge: '缶バッジ',
  cheki: 'チェキ',
  uchiwa: 'うちわ',
  sticker: 'デコシール',
  bday: 'お祝いカード',
  deco: 'きせかえ',
};

/** 種類の名前（着せ替えのアイテムは、フレーム・背景などの細かい種類） */
export function typeLabel(item: GachaItem): string {
  return item.deco ? ITEM_TYPE_LABELS[item.deco] : GACHA_TYPE_LABELS[item.type];
}

/** 着せ替えのアイテムの使う場所（ホームの背景エフェクトなどと名前が同じ物があるので、種類に添えて出す） */
export function placeLabel(item: GachaItem): string | undefined {
  return item.deco && `使う場所：${ITEM_USES[item.deco]}`;
}

/**
 * 弾（シリーズ）の種類。
 * regular=常設 / limited=期間限定 / birthday=推しの誕生日 / anniversary=推しの記念日（当日だけ）/ revival=復刻 / shop=ダイヤで直接買う（ガチャには出ない）
 */
export type SeriesKind = 'regular' | 'limited' | 'birthday' | 'anniversary' | 'revival' | 'shop';

export type GachaSeries = {
  id: string;
  kind: SeriesKind;
  title: string;
  /** 弾を切り替えるボタンの短い名前 */
  tab?: string;
  sub: string;
  /** ガチャ画面の目玉 */
  featured: string;
  /**
   * 開催期間（YYYY-MM-DD、両端を含む）。なければいつでも。
   * 復刻は同じ弾に期間を足すか、revivalOf で元の弾のアイテムをそのまま出す
   */
  windows?: { start: string; end: string }[];
  /** 復刻：この弾のアイテムを出す */
  revivalOf?: string;
  /** 誕生日ガチャの開催日数（誕生日の当日から） */
  birthdayDays?: number;
  /** 引くときに第1弾のアイテムもまぜる（誕生日ガチャなど、種類が少ない弾） */
  withBase?: boolean;
};

export const BASE_SERIES = 'vol1';

export const GACHA_SERIES: GachaSeries[] = [
  { id: 'vol1', kind: 'regular', title: '推し活グッズ 第1弾', tab: '第1弾', sub: 'トレカ・缶バッジ・チェキなど 全20種', featured: 'frame-aurora' },
  // 2026-12-26: ログインボーナスでもらえたアイテムをガチャに移した（オーナーの決定）。推しのグッズの出やすさを変えないよう、第1弾とは別の弾にする
  { id: 'deco', kind: 'regular', title: 'きせかえコレクション', tab: 'きせかえ', sub: `ホームのステージ・フレーム・背景・スタンプなど 全${ITEMS.filter((i) => !i.basic && !i.series).length}種`, featured: 'prop-crystal' },
  // 2026-12-26: 「画像を作る」の新しいアイテム（オーナーの依頼）。きせかえに足すと1種あたりの確率が下がるので、欲しい物を狙えるよう別の弾にする
  { id: 'studio', kind: 'regular', title: '画像づくりコレクション', tab: '画像づくり', sub: 'テンプレート・フォント・背景・エフェクト 全40種', featured: 'tpl-museum' },
  {
    id: 'bday',
    kind: 'birthday',
    title: 'お誕生日ガチャ',
    sub: '誕生日から7日間だけ。お祝いグッズ4種＋第1弾',
    featured: 'bday-stage',
    birthdayDays: 7,
    withBase: true,
  },
  {
    // 2026-12-23: 記念日の「UR確定」の配布をやめ、記念日のURはこのガチャの景品にした（オーナーの決定）
    id: 'anniv',
    kind: 'anniversary',
    title: '記念日ガチャ',
    sub: '記念日の当日だけ。アニバーサリーカード（UR）＋第1弾',
    featured: 'anniv-card',
    withBase: true,
  },
  { id: 'shop', kind: 'shop', title: 'ショップ限定', sub: 'ダイヤで直接買えるグッズ', featured: 'shop-frame-pearl' },
];

/** いまの第1弾の見出し（以前の名前のまま使えるように） */
export const GACHA_BANNER = GACHA_SERIES[0];

export function seriesById(id: string | undefined): GachaSeries | undefined {
  return GACHA_SERIES.find((s) => s.id === (id ?? BASE_SERIES));
}

export const GACHA_ITEMS: GachaItem[] = [
  { id: 'frame-basic', type: 'frame', rarity: 0, name: '推し色トレカ', pattern: 'basic' },
  { id: 'frame-lace', type: 'frame', rarity: 1, name: 'レーストレカ', pattern: 'lace' },
  { id: 'frame-stars', type: 'frame', rarity: 2, name: '星屑トレカ', pattern: 'stars' },
  { id: 'frame-aurora', type: 'frame', rarity: 3, name: 'オーロラトレカ', pattern: 'aurora' },
  { id: 'badge-gloss', type: 'badge', rarity: 0, name: 'つやつや缶バッジ', rim: 'oshi' },
  { id: 'badge-holo', type: 'badge', rarity: 1, name: 'ホロ缶バッジ', rim: 'holo' },
  { id: 'badge-gold', type: 'badge', rarity: 2, name: '金ふち缶バッジ', rim: 'gold' },
  { id: 'badge-aurora', type: 'badge', rarity: 3, name: 'オーロラ缶バッジ', rim: 'aurora' },
  { id: 'cheki-white', type: 'cheki', rarity: 0, name: 'しろチェキ', style: 'white', text: '今日も推しが尊い' },
  { id: 'cheki-dots', type: 'cheki', rarity: 1, name: 'ドットチェキ', style: 'dots', text: 'ずっと応援してる' },
  { id: 'cheki-foil', type: 'cheki', rarity: 2, name: '箔押しチェキ', style: 'foil', text: '出会えてよかった' },
  { id: 'cheki-sign', type: 'cheki', rarity: 3, name: 'サイン風チェキ', style: 'sign', text: 'いつもありがとう' },
  { id: 'uchiwa-look', type: 'uchiwa', rarity: 0, name: 'こっち見てうちわ', style: 'basic', lines: ['こっち', '見て'] },
  { id: 'uchiwa-peace', type: 'uchiwa', rarity: 1, name: 'ピースしてうちわ', style: 'double', lines: ['ピース', 'して'] },
  { id: 'uchiwa-wink', type: 'uchiwa', rarity: 2, name: 'ウインクしてうちわ', style: 'gold', lines: ['ウインク', 'して'] },
  { id: 'uchiwa-love', type: 'uchiwa', rarity: 3, name: 'だいすきうちわ', style: 'neon', lines: ['だい', 'すき'] },
  { id: 'sticker-heart', type: 'sticker', rarity: 0, name: 'ハートシール', set: 'heart' },
  { id: 'sticker-star', type: 'sticker', rarity: 1, name: 'スターシール', set: 'star' },
  { id: 'sticker-crown', type: 'sticker', rarity: 2, name: 'クラウンシール', set: 'crown' },
  { id: 'sticker-holo', type: 'sticker', rarity: 3, name: 'ホロシール', set: 'holo' },
];

/** 推しの誕生日ガチャのカード（リボン・ろうそく・ケーキに推しの名前と誕生日。絵は components/gacha/bday-art.tsx） */
export const BDAY_ITEMS: GachaItem[] = [
  { id: 'bday-ribbon', series: 'bday', type: 'bday', rarity: 0, name: 'バースデーリボンカード' },
  { id: 'bday-candle', series: 'bday', type: 'bday', rarity: 1, name: 'バースデーキャンドルカード' },
  { id: 'bday-cake', series: 'bday', type: 'bday', rarity: 2, name: 'バースデーケーキカード' },
  { id: 'bday-stage', series: 'bday', type: 'bday', rarity: 3, name: 'バースデーステージカード' },
];

/** 記念日ガチャのカード（URだけ。絵は bday-art.tsx の記念日版） */
export const ANNIV_ITEMS: GachaItem[] = [{ id: 'anniv-card', series: 'anniv', type: 'bday', rarity: 3, name: 'アニバーサリーカード', text: 'anniversary' }];

/** ダイヤで直接買える、トレカのふちの色違い（確率なし。推しごとに持つ） */
export const SHOP_ITEMS: GachaItem[] = [
  { id: 'shop-frame-pearl', series: 'shop', type: 'frame', rarity: 1, name: 'パールふちトレカ', pattern: 'basic', tint: ['#FFFFFF', '#F3EEF8', '#D9D2E6', '#FFFFFF', '#E8E2F0'] },
  { id: 'shop-frame-rose', series: 'shop', type: 'frame', rarity: 1, name: 'ローズゴールドふちトレカ', pattern: 'basic', tint: ['#FFE6E0', '#F2B8A8', '#C9826E', '#FFD9CF', '#E0A090'] },
  { id: 'shop-frame-mint', series: 'shop', type: 'frame', rarity: 1, name: 'ミントふちトレカ', pattern: 'lace', tint: ['#E9FFF6', '#9EE8CB', '#4FB896', '#C9F7E5', '#7DD9B6'] },
  { id: 'shop-frame-lavender', series: 'shop', type: 'frame', rarity: 1, name: 'ラベンダーふちトレカ', pattern: 'lace', tint: ['#F4ECFF', '#C9B0F2', '#8E6CC9', '#E6D9FF', '#B496E8'] },
  { id: 'shop-frame-noir', series: 'shop', type: 'frame', rarity: 1, name: 'ノワールゴールドふちトレカ', pattern: 'stars', tint: ['#3A3A3A', '#111111', '#C9A24A', '#1C1C1C', '#E8C873'] },
];

const RARITY_NO: Record<Rarity, GachaRarity> = { R: 0, SR: 1, SSR: 2, UR: 3 };

/** 着せ替え・模様替えのアイテム（はじめから持っている物は除く）。items.ts に足すと、ここにも増える */
export const DECO_ITEMS: GachaItem[] = ITEMS.filter((i) => !i.basic).map((i) => ({ id: i.id, series: i.series ?? 'deco', type: 'deco', rarity: RARITY_NO[i.rarity], name: i.name, deco: i.type }));

/** 全推し共通の景品の弾（引く推しを選ばない） */
export const SHARED_SERIES: readonly string[] = ['deco', 'studio'];

const DECO_IDS = new Set(DECO_ITEMS.map((i) => i.id));

/** すべての推しで共通の景品（推しごとの持ち物に分けない） */
export function isShared(itemId: string): boolean {
  return DECO_IDS.has(itemId);
}

/** 推しごとに持つグッズ（祭壇・痛バ・部屋に景品として飾れるもの。ガチャに出ないショップのものも含む） */
export const ALL_ITEMS: GachaItem[] = [...GACHA_ITEMS, ...BDAY_ITEMS, ...ANNIV_ITEMS, ...SHOP_ITEMS];

/** 図鑑・弾・交換所で使う、すべての景品（推しごとのグッズ＋全推し共通の着せ替え） */
export const CATALOG_ITEMS: GachaItem[] = [...ALL_ITEMS, ...DECO_ITEMS];

export function gachaItemById(id: string | undefined): GachaItem | undefined {
  return id ? CATALOG_ITEMS.find((i) => i.id === id) : undefined;
}

export function itemSeries(item: GachaItem): string {
  return item.series ?? BASE_SERIES;
}

/** 弾のアイテム（復刻は元の弾のアイテム） */
export function seriesItems(series: GachaSeries): GachaItem[] {
  const id = series.revivalOf ?? series.id;
  return CATALOG_ITEMS.filter((i) => itemSeries(i) === id);
}

/** その弾で引いたときに出るアイテム（withBase なら第1弾もまぜる） */
export function seriesPool(series: GachaSeries): GachaItem[] {
  if (series.kind === 'shop') return [];
  const own = seriesItems(series);
  return series.withBase ? [...GACHA_ITEMS, ...own] : own;
}

/** 祭壇の背景。dia=0 は最初から使える。値段は 2026-12-23 決定（品質管理の案） */
export const ALTAR_BGS: { id: string; name: string; dia: number }[] = [
  { id: 'wood', name: '木の棚', dia: 0 },
  { id: 'night', name: '星空ステージ', dia: 500 },
  { id: 'live', name: 'ペンライトの客席', dia: 500 },
  { id: 'sakura', name: '桜のお祝い', dia: 500 },
  { id: 'gold', name: '金の舞台', dia: 500 },
  { id: 'cake', name: 'パーティーケーキ', dia: 500 },
  { id: 'aqua', name: '海の底のステージ', dia: 500 },
  { id: 'matsuri', name: '夏祭りの屋台', dia: 500 },
  { id: 'rose', name: 'バラの庭', dia: 500 },
  { id: 'ice', name: '氷の城', dia: 500 },
];
