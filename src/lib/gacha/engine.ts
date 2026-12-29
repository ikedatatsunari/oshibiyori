// 推しカードガチャの抽選・天井・チケット。画面から切り離した純粋な関数（node --test で確認）
import {
  ALL_ITEMS,
  ALTAR_BGS,
  GACHA_ITEMS,
  GACHA_RARITIES,
  GACHA_SERIES,
  gachaItemById,
  isShared,
  itemSeries,
  seriesPool,
  SHARED_SERIES,
  type GachaItem,
  type GachaRarity,
  type GachaSeries,
} from './catalog.ts';
import { cleanPhotos, joinPhotos, type GoodsPhoto, type PhotoUse } from '../goods-photo.ts';

export type GachaState = {
  tickets: number;
  /** アイテムID → 持っている数（ダブり含む）。推しごとのグッズは全推しの合計。着せ替えのアイテムは全推し共通で、ここだけに入る */
  owned: Record<string, number>;
  /** SSR以上が出ていない回数（10で次はSSR以上確定） */
  pity: number;
  /** 無料の1回を使った日（YYYY-MM-DD） */
  freeDate?: string;
  /** 以前の版で、記念日のUR確定を使った日（2026-12-23 にUR確定をやめたので、読むだけで使わない） */
  annivDate?: string;
  /** 以前の版で、記念日のチケットをもらった日（2026-12-23 にチケットをやめたので、読むだけで使わない） */
  annivTicketDate?: string;
  /** 以前の版の記念日特典の記録（記念日ID → 使った日）。読むだけで使わない */
  annivUsed?: Record<string, string>;
  /** 以前の版の記念日特典を使った日（新しい順）。読むだけで使わない */
  annivDays?: string[];
  /** 案内の最後の確定ガチャを引いた日（1人1回。これがあれば引けない） */
  starterPull?: string;
  /** これまでに引いた数 */
  total: number;
  /** マイ祭壇（9枠） */
  altar?: (string | null)[];
  bagLayout?: 'grid' | 'heart';
  /** ダイヤ。有償（購入）と無償（配布）を分けて持つ（資金決済法・返金対応のため） */
  paid?: number;
  free?: number;
  /** 広告でダイヤをもらった日と回数 */
  adDate?: string;
  adCount?: number;
  /** 推し活パスの有効期限（この日まで毎日受け取れる）と最後に受け取った日 */
  passUntil?: string;
  passClaimed?: string;
  /** 年齢区分（初回購入時に確認） */
  age?: AgeGroup;
  /** 購入履歴（新しい順） */
  purchases?: PurchaseRecord[];
  /** ホームに出すログインボーナスのお知らせ */
  loginNotice?: { date: string; dia: number; /** 休んだ日数 */ missed?: number; /** 受け取り画面をまだ見ていない */ unseen?: boolean };
  /** マイホームの3D部屋に飾るための画像（アイテムID → 画像のURI） */
  art?: Record<string, string>;
  /** かけら。ダブり（その推しで2枚目から）でたまり、交換所で好きなアイテムと交換できる */
  shards?: number;
  /** 推しごとの持っている数（推しID → アイテムID → 数）。owned はすべての推しの合計 */
  oshiOwned?: Record<string, Record<string, number>>;
  /** 記念日ガチャのカードの文字（推しID → 当てた日の「記念日の名前 ◯周年」）。見る日で変わらないよう当てたときに残す */
  annivCardText?: Record<string, string>;
  /** 推しごとの祭壇（9枠） */
  oshiAltar?: Record<string, (string | null)[]>;
  /** ダイヤで買った祭壇の背景（すべての推しで使える） */
  cosmetics?: string[];
  /** 推しごとの祭壇の背景 */
  altarBg?: Record<string, string>;
  /** 交換所・ショップを使った回数（バックアップの復元で、どちらの端末が進んでいるかを見る） */
  actions?: number;
  /** ガチャ・図鑑・交換所・祭壇で選んでいる推し（どの推しのグッズにするか）。なければホームの推し */
  oshiPick?: string;
  /** グッズ用に取り込んだ写真（新しい順。全部の推しで使い回せる。枚数の上限は goods-photo.ts） */
  photos?: GoodsPhoto[];
  /** グッズごとに選んだ写真（推しID → アイテムID → 写真と見せ方）。ここにないグッズは推しの写真を使う */
  photoUse?: Record<string, Record<string, PhotoUse>>;
};

export type AgeGroup = 'u16' | 'u18' | 'adult';
export type PurchaseRecord = {
  /** 購入日時（ISO。世界標準時） */
  at: string;
  /** 購入した日（端末の日付 YYYY-MM-DD）。月の上限と履歴の表示はこちらで数える */
  day?: string;
  sku: string;
  yen: number;
  paid: number;
  free: number;
  /** ストアの取引ID（二重付与を防ぐ） */
  tx?: string;
};

export const PITY_MAX = 10;
/** はじめてのプレゼント：チケット10枚（＝10回1回分）＋ダイヤ500 */
export const WELCOME_TICKETS = 10;
export const WELCOME_DIA = 500;
/** 10回開封に使うチケット */
export const TEN_COST = 10;
/** ダイヤの値段 */
export const DIA_ONE = 100;
export const DIA_TEN = 1000;

export function newGachaState(): GachaState {
  return { tickets: WELCOME_TICKETS, owned: {}, pity: 0, total: 0, paid: 0, free: WELCOME_DIA };
}

export function diamonds(s: GachaState): number {
  return (s.paid ?? 0) + (s.free ?? 0);
}

/** 無償から先に使う（遊ぶ人に有利な順） */
export function spendDiamonds(s: GachaState, n: number): GachaState | null {
  if (diamonds(s) < n) return null;
  const fromFree = Math.min(s.free ?? 0, n);
  return { ...s, free: (s.free ?? 0) - fromFree, paid: (s.paid ?? 0) - (n - fromFree) };
}

/* ───────── ログインボーナス（量の計算は lib/login-bonus.ts） ───────── */

/** 今日のログインボーナスを無償のダイヤに足し、受け取り画面に出すお知らせを残す */
export function grantLogin(s: GachaState, today: string, dia: number, missed = 0): GachaState {
  if (s.loginNotice?.date === today) return s;
  return { ...s, free: (s.free ?? 0) + dia, loginNotice: { date: today, dia, missed, unseen: true } };
}

/** 受け取り画面を見た */
export function seeLoginNotice(s: GachaState): GachaState {
  return s.loginNotice?.unseen ? { ...s, loginNotice: { ...s.loginNotice, unseen: false } } : s;
}

/* ───────── 全推し共通のアイテム（着せ替え） ───────── */

/** 前の版のログインボーナスでもらったアイテムを、ガチャの持ち物に入れる（当てたらダブりになるように）。何度呼んでも同じ */
export function adoptLoginItems(s: GachaState, ids: string[] | undefined): GachaState {
  const add = (ids ?? []).filter((id) => isShared(id) && !(s.owned[id] ?? 0));
  return add.length ? { ...s, owned: { ...s.owned, ...Object.fromEntries(add.map((id) => [id, 1])) } } : s;
}

/* ───────── 広告 ───────── */
export const AD_REWARD = 15;
export const AD_DAILY_MAX = 3;

export function adsLeft(s: GachaState, today: string): number {
  return s.adDate === today ? Math.max(0, AD_DAILY_MAX - (s.adCount ?? 0)) : AD_DAILY_MAX;
}

export function grantAd(s: GachaState, today: string): GachaState | null {
  if (adsLeft(s, today) <= 0) return null;
  const count = s.adDate === today ? (s.adCount ?? 0) + 1 : 1;
  return { ...s, free: (s.free ?? 0) + AD_REWARD, adDate: today, adCount: count };
}

/* ───────── ダイヤショップ ───────── */
export type DiaProduct = { sku: string; yen: number; paid: number; free: number; label: string; pass?: boolean };

/** 価格は App Store の価格帯に合わせて調整する（目安） */
export const DIA_PRODUCTS: DiaProduct[] = [
  { sku: 'jp.oshikinenbi.app.dia.1', yen: 160, paid: 100, free: 0, label: 'ダイヤ 100' },
  { sku: 'jp.oshikinenbi.app.dia.2', yen: 480, paid: 270, free: 0, label: 'ダイヤ 270' },
  { sku: 'jp.oshikinenbi.app.dia.3', yen: 980, paid: 560, free: 0, label: 'ダイヤ 560' },
  { sku: 'jp.oshikinenbi.app.dia.4', yen: 1980, paid: 1250, free: 0, label: 'ダイヤ 1,250' },
  { sku: 'jp.oshikinenbi.app.dia.5', yen: 4900, paid: 3150, free: 0, label: 'ダイヤ 3,150' },
  { sku: 'jp.oshikinenbi.app.dia.6', yen: 9800, paid: 6500, free: 0, label: 'ダイヤ 6,500' },
  { sku: 'jp.oshikinenbi.app.pass30', yen: 600, paid: 300, free: 0, label: '推し活パス（30日）', pass: true },
];
export const PASS_DAILY = 50;
export const PASS_DAYS = 30;

/** 年齢ごとの1か月の購入上限（円）。undefined は上限なし */
export const MONTHLY_LIMIT: Record<AgeGroup, number | undefined> = { u16: 5000, u18: 10000, adult: undefined };

/** 端末の日付（YYYY-MM-DD） */
function localYMD(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 購入した日（端末の日付）。古い版の記録は day がなく at が世界標準時なので、端末の日付に直す
 * （日本では 0:00〜8:59 の購入が前の日・前の月に数えられていたため）
 */
export function purchaseDay(p: PurchaseRecord): string {
  if (p.day && /^\d{4}-\d{2}-\d{2}$/.test(p.day)) return p.day;
  const t = new Date(p.at);
  return Number.isNaN(t.getTime()) ? p.at.slice(0, 10) : localYMD(t);
}

/** その月（YYYY-MM、端末の日付）に買った金額 */
export function monthSpent(s: GachaState, month: string): number {
  return (s.purchases ?? []).filter((p) => purchaseDay(p).startsWith(month)).reduce((a, p) => a + p.yen, 0);
}

/** 買えるかどうか。だめなら理由 */
export function canBuy(s: GachaState, p: DiaProduct, today: string): 'ok' | 'need-age' | 'limit' | 'pass-active' {
  if (!s.age) return 'need-age';
  const limit = MONTHLY_LIMIT[s.age];
  if (limit !== undefined && monthSpent(s, today.slice(0, 7)) + p.yen > limit) return 'limit';
  if (p.pass && s.passUntil && s.passUntil >= today) return 'pass-active';
  return 'ok';
}

/** 初回ボーナス：各パック1回だけ有償と同じ数の無償ダイヤを追加（パスは対象外） */
export function firstBonus(s: GachaState, p: DiaProduct): number {
  if (p.pass) return 0;
  return (s.purchases ?? []).some((x) => x.sku === p.sku) ? 0 : p.paid;
}

function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function grantPurchase(s: GachaState, sku: string, today: string, at: string, tx?: string): GachaState {
  const p = DIA_PRODUCTS.find((x) => x.sku === sku);
  if (!p) return s;
  if (tx && (s.purchases ?? []).some((x) => x.tx === tx)) return s;
  const bonus = firstBonus(s, p);
  let next: GachaState = {
    ...s,
    paid: (s.paid ?? 0) + p.paid,
    free: (s.free ?? 0) + p.free + bonus,
    purchases: [{ at, day: today, sku, yen: p.yen, paid: p.paid, free: p.free + bonus, tx }, ...(s.purchases ?? [])].slice(0, 200),
  };
  // 推し活パス：買った日の分もすぐ受け取る
  if (p.pass) next = claimPass({ ...next, passUntil: addDays(today, PASS_DAYS - 1), passClaimed: undefined }, today) ?? next;
  return next;
}

/** 推し活パスの毎日分（有効期間中、1日1回。時計を戻しても二度は受け取れない） */
export function claimPass(s: GachaState, today: string): GachaState | null {
  if (!s.passUntil || s.passUntil < today) return null;
  // 同じ日、または前に受け取った日より前の日付（端末の時計を戻したとき）は受け取れない（ログインボーナスと同じ）
  if (s.passClaimed && today <= s.passClaimed) return null;
  return { ...s, free: (s.free ?? 0) + PASS_DAILY, passClaimed: today };
}

export type Rng = () => number;

/** 提供割合どおりにレア度を決める。floor 未満は出ない（割合は floor 以上で配分し直す） */
export function rollRarity(rng: Rng, floor: GachaRarity = 0): GachaRarity {
  const pool = GACHA_RARITIES.map((r, i) => ({ i: i as GachaRarity, rate: r.rate })).filter((r) => r.i >= floor);
  const sum = pool.reduce((a, r) => a + r.rate, 0);
  let x = rng() * sum;
  for (const r of pool) {
    x -= r.rate;
    if (x < 0) return r.i;
  }
  return pool[pool.length - 1].i;
}

export function pickItem(rng: Rng, rarity: GachaRarity, items: GachaItem[] = GACHA_ITEMS): GachaItem {
  // その弾にそのレア度がなければ、近いレア度（下 → 上）から選ぶ
  let list = items.filter((i) => i.rarity === rarity);
  for (let d = 1; !list.length && d < 4; d++) {
    list = items.filter((i) => i.rarity === rarity - d);
    if (!list.length) list = items.filter((i) => i.rarity === rarity + d);
  }
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * 提供割合の一覧（アイテムごと）。App Storeの確率表示に使う。
 * floor を渡すと確定枠（floor 以上だけで配分し直した割合）。rollRarity と同じ計算。
 */
export function oddsTable(items: GachaItem[] = GACHA_ITEMS, floor: GachaRarity = 0) {
  const pool = GACHA_RARITIES.map((r, i) => ({ r, i })).filter((x) => x.i >= floor);
  const sum = pool.reduce((a, x) => a + x.r.rate, 0);
  return pool.map(({ r, i }) => {
    const rate = (r.rate / sum) * 100;
    const list = items.filter((it) => it.rarity === i);
    return { rarity: i as GachaRarity, label: r.label, rate, items: list.map((it) => ({ item: it, rate: rate / Math.max(1, list.length) })) };
  });
}

/** 確率を画面用の文字にする（小数2桁まで、末尾の0は消す） */
export function formatRate(rate: number): string {
  return `${Number(rate.toFixed(2))}%`;
}

const toCount = (v: unknown): number => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
};

/**
 * 保存データ（古い版・バックアップ・壊れたデータ）を読むときに、数の項目を整える。
 * 天井の回数が欠けたり数でなかったりすると NaN になり、天井が二度と効かなくなるため。
 */
export function normalizeGachaState(raw: unknown): GachaState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return newGachaState();
  const s = raw as Partial<GachaState>;
  const owned: Record<string, number> = {};
  if (s.owned && typeof s.owned === 'object') {
    for (const [id, n] of Object.entries(s.owned)) {
      const c = toCount(n);
      if (c > 0) owned[id] = c;
    }
  }
  const oshiOwned = s.oshiOwned && typeof s.oshiOwned === 'object' && !Array.isArray(s.oshiOwned) ? cleanOshiOwned(s.oshiOwned) : undefined;
  const { photos, photoUse, ...rest } = s;
  return {
    ...rest,
    ...cleanPhotos({ photos, photoUse }),
    ...(oshiOwned ? { oshiOwned } : {}),
    // かけらが入る前の版：持っているダブりを、いまのレートでかけらにしておく（ダブり自体は残す）
    shards: s.shards === undefined ? legacyShards(owned) : toCount(s.shards),
    actions: toCount(s.actions),
    ...(s.cosmetics !== undefined ? { cosmetics: Array.isArray(s.cosmetics) ? s.cosmetics.filter((x): x is string => typeof x === 'string') : [] } : {}),
    tickets: toCount(s.tickets),
    owned,
    pity: Math.min(toCount(s.pity), PITY_MAX - 1),
    total: toCount(s.total),
    paid: toCount(s.paid),
    free: toCount(s.free),
    ...(s.adCount !== undefined ? { adCount: toCount(s.adCount) } : {}),
    ...(s.annivDays !== undefined ? { annivDays: Array.isArray(s.annivDays) ? s.annivDays.filter(isYMD) : [] } : {}),
    ...(s.annivUsed !== undefined
      ? { annivUsed: s.annivUsed && typeof s.annivUsed === 'object' ? Object.fromEntries(Object.entries(s.annivUsed).filter(([, v]) => isYMD(v))) : {} }
      : {}),
  };
}

function cleanOshiOwned(raw: Record<string, unknown>): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const [oshi, items] of Object.entries(raw)) {
    if (!items || typeof items !== 'object' || Array.isArray(items)) continue;
    const m: Record<string, number> = {};
    for (const [id, n] of Object.entries(items as Record<string, unknown>)) {
      const c = toCount(n);
      if (c > 0) m[id] = c;
    }
    out[oshi] = m;
  }
  return out;
}

function legacyShards(owned: Record<string, number>): number {
  let n = 0;
  for (const [id, c] of Object.entries(owned)) {
    const it = gachaItemById(id);
    if (it && c > 1) n += (c - 1) * SHARD_GAIN[it.rarity];
  }
  return n;
}

/* ───────── 推しごとの景品 ───────── */

/**
 * 推しごとに分ける前のデータを、指定の推し（読み込んだときのホームの推し）のものにする。
 * すでに分けてあれば何もしない。
 */
export function assignLegacyOwned(raw: unknown, oshiId: string): GachaState {
  const s = normalizeGachaState(raw);
  if (s.oshiOwned) return s;
  const mine = Object.fromEntries(Object.entries(s.owned).filter(([id]) => !isShared(id)));
  return {
    ...s,
    oshiOwned: Object.keys(mine).length ? { [oshiId]: mine } : {},
    oshiAltar: s.altar ? { [oshiId]: [...s.altar] } : {},
  };
}

/** その推しの持っているアイテムと、全推し共通のアイテム（推しごとに分ける前のデータなら全部） */
export function ownedFor(s: GachaState, oshiId: string | undefined): Record<string, number> {
  if (!s.oshiOwned || !oshiId) return s.owned;
  return { ...Object.fromEntries(Object.entries(s.owned).filter(([id]) => isShared(id))), ...s.oshiOwned[oshiId] };
}

const EMPTY_ALTAR = (): (string | null)[] => Array.from({ length: 9 }, () => null);

export function altarFor(s: GachaState, oshiId: string | undefined): (string | null)[] {
  if (!s.oshiAltar || !oshiId) return s.altar ?? EMPTY_ALTAR();
  return s.oshiAltar[oshiId] ?? EMPTY_ALTAR();
}

export function setAltarFor(s: GachaState, oshiId: string, altar: (string | null)[]): GachaState {
  const base = assignLegacyOwned(s, oshiId);
  return { ...base, oshiAltar: { ...(base.oshiAltar ?? {}), [oshiId]: altar } };
}

/**
 * from の推しの分を、すべて to の推しに移す（持ち物・祭壇・祭壇の背景・記念日カードの文字・グッズに選んだ写真）。
 * 移すだけなので、合計（owned）・かけら・ダイヤ・天井は変わらない。from の分は空になり、もう一度呼んでも何も起きない。
 * to にもう分があるときは、持ち物は足し、祭壇・背景・文字は to のものを残す
 */
export function moveOshiGacha(raw: GachaState, from: string, to: string): GachaState {
  if (from === to) return raw;
  const s = assignLegacyOwned(raw, from);
  const move = <V>(map: Record<string, V> | undefined, join: (mine: V | undefined, moved: V) => V): Record<string, V> | undefined => {
    if (!map || !(from in map)) return map;
    const { [from]: moved, ...rest } = map;
    return { ...rest, [to]: join(rest[to], moved) };
  };
  const next: GachaState = {
    ...s,
    oshiOwned: move(s.oshiOwned, (mine, moved) => {
      const sum = { ...mine };
      for (const [id, n] of Object.entries(moved)) sum[id] = (sum[id] ?? 0) + n;
      return sum;
    }),
    oshiAltar: move(s.oshiAltar, (mine, moved) => (mine?.some((x) => x) ? mine : moved)),
  };
  if (s.altarBg) next.altarBg = move(s.altarBg, (mine, moved) => mine ?? moved);
  if (s.annivCardText) next.annivCardText = move(s.annivCardText, (mine, moved) => mine ?? moved);
  if (s.photoUse) next.photoUse = move(s.photoUse, (mine, moved) => ({ ...moved, ...mine }));
  return next;
}

/** アイテムを1つ足す（その推しの分と、合計。全推し共通のものは合計だけ） */
function giveItem(s: GachaState, oshiId: string | undefined, id: string): GachaState {
  const owned = { ...s.owned, [id]: (s.owned[id] ?? 0) + 1 };
  if (!oshiId || !s.oshiOwned || isShared(id)) return { ...s, owned };
  const mine = s.oshiOwned[oshiId] ?? {};
  return { ...s, owned, oshiOwned: { ...s.oshiOwned, [oshiId]: { ...mine, [id]: (mine[id] ?? 0) + 1 } } };
}

/* ───────── かけら・交換所 ───────── */

/** ダブり1枚でもらえるかけら（R / SR / SSR / UR）。2026-12-23 決定（品質管理の案） */
export const SHARD_GAIN: Record<GachaRarity, number> = { 0: 1, 1: 3, 2: 10, 3: 40 };
/** 交換所で1つもらうのに使うかけら（R / SR / SSR / UR）。2026-12-23 決定（品質管理の案） */
export const SHARD_COST: Record<GachaRarity, number> = { 0: 10, 1: 30, 2: 100, 3: 300 };

export type ExchangeError = 'not-exchangeable' | 'no-shards';

/** 交換所でアイテムと交換する。allowed は、いま交換できるアイテム（開催中の弾） */
/** 記念日ガチャのカードの文字を残す（まだ残していない推しだけ。2枚目以降のダブりでは最初の文字のまま） */
function keepCardText(s: GachaState, oshiId: string | undefined, itemId: string, text: string | undefined): GachaState {
  if (!oshiId || !text || itemId !== ANNIV_CARD_ID || s.annivCardText?.[oshiId]) return s;
  return { ...s, annivCardText: { ...(s.annivCardText ?? {}), [oshiId]: text } };
}

/** 記念日ガチャのカード */
export const ANNIV_CARD_ID = 'anniv-card';

/** cardText: 記念日ガチャのカードに残す文字（その日の記念日の名前と◯周年） */
export function exchangeItem(s: GachaState, itemId: string, oshiId: string, allowed: GachaItem[], cardText?: string): GachaState | ExchangeError {
  const item = allowed.find((i) => i.id === itemId);
  if (!item || itemSeries(item) === 'shop') return 'not-exchangeable';
  const base = assignLegacyOwned(s, oshiId);
  const cost = SHARD_COST[item.rarity];
  if ((base.shards ?? 0) < cost) return 'no-shards';
  const next = keepCardText(giveItem(base, oshiId, item.id), oshiId, item.id, cardText);
  return { ...next, shards: (base.shards ?? 0) - cost, actions: (base.actions ?? 0) + 1 };
}

/* ───────── ダイヤで直接買う ───────── */

/** ふち色違いトレカの値段（ダイヤ）。2026-12-23 決定（品質管理の案。元の案は💎300） */
export const SHOP_ITEM_DIA = 200;

/** まとめ買いのセット。足りない色だけを、1枚ずつ（SHOP_ITEM_DIA）とセット価格の安いほうで買う */
export const SHOP_SETS: { id: string; name: string; items: string[]; dia: number }[] = [
  { id: 'set-pastel', name: 'パステル3色セット', items: ['shop-frame-pearl', 'shop-frame-mint', 'shop-frame-lavender'], dia: 500 },
];

/** セットの値段（その推しがまだ持っていない色のぶん）。全部持っていれば 0 */
export function shopSetPrice(s: GachaState, setId: string, oshiId: string): { dia: number; missing: string[] } {
  const set = SHOP_SETS.find((x) => x.id === setId);
  if (!set) return { dia: 0, missing: [] };
  const owned = ownedFor(s, oshiId);
  const missing = set.items.filter((id) => !(owned[id] ?? 0));
  return { dia: missing.length ? Math.min(set.dia, SHOP_ITEM_DIA * missing.length) : 0, missing };
}

/** セットを買う（その推しのもの。持っていない色だけ） */
export function buyShopSet(s: GachaState, setId: string, oshiId: string): GachaState | ShopError {
  if (!SHOP_SETS.some((x) => x.id === setId)) return 'not-for-sale';
  const base = assignLegacyOwned(s, oshiId);
  const { dia, missing } = shopSetPrice(base, setId, oshiId);
  if (!missing.length) return 'owned';
  const paid = spendDiamonds(base, dia);
  if (!paid) return 'no-dia';
  let next = paid;
  for (const id of missing) next = giveItem(next, oshiId, id);
  return { ...next, actions: (base.actions ?? 0) + 1 };
}

export type ShopError = 'not-for-sale' | 'owned' | 'no-dia';

/** ショップのトレカを買う（その推しのもの。確率なし） */
export function buyShopItem(s: GachaState, itemId: string, oshiId: string): GachaState | ShopError {
  const item = gachaItemById(itemId);
  if (!item || itemSeries(item) !== 'shop') return 'not-for-sale';
  const base = assignLegacyOwned(s, oshiId);
  if ((ownedFor(base, oshiId)[itemId] ?? 0) > 0) return 'owned';
  const paid = spendDiamonds(base, SHOP_ITEM_DIA);
  if (!paid) return 'no-dia';
  return { ...giveItem(paid, oshiId, item.id), actions: (base.actions ?? 0) + 1 };
}

/** 祭壇の背景を買う（すべての推しで使える） */
export function buyAltarBg(s: GachaState, bgId: string): GachaState | ShopError {
  const bg = ALTAR_BGS.find((b) => b.id === bgId);
  if (!bg || bg.dia <= 0) return 'not-for-sale';
  const base = normalizeGachaState(s);
  if ((base.cosmetics ?? []).includes(bgId)) return 'owned';
  const paid = spendDiamonds(base, bg.dia);
  if (!paid) return 'no-dia';
  return { ...paid, cosmetics: [...(base.cosmetics ?? []), bgId], actions: (base.actions ?? 0) + 1 };
}

export function hasAltarBg(s: GachaState, bgId: string): boolean {
  const bg = ALTAR_BGS.find((b) => b.id === bgId);
  return !!bg && (bg.dia <= 0 || (s.cosmetics ?? []).includes(bgId));
}

export function altarBgFor(s: GachaState, oshiId: string | undefined): string {
  const id = oshiId ? s.altarBg?.[oshiId] : undefined;
  return id && hasAltarBg(s, id) ? id : ALTAR_BGS[0].id;
}

/** 祭壇の背景を選ぶ（持っているものだけ） */
export function setAltarBg(s: GachaState, oshiId: string, bgId: string): GachaState {
  if (!hasAltarBg(s, bgId)) return s;
  return { ...s, altarBg: { ...(s.altarBg ?? {}), [oshiId]: bgId } };
}

/* ───────── 開催中の弾 ───────── */

export type Banner = {
  series: GachaSeries;
  /** 誕生日ガチャの推し（引いたアイテムはこの推しのものになる） */
  oshiId?: string;
  /** 最終日（YYYY-MM-DD） */
  until?: string;
};

/** 推しの誕生日（YYYY-MM-DD。年は使わない） */
export type OshiBirthday = { oshiId: string; date: string; /** 追加・日付変更した日（記念日ガチャは7日間開かない） */ dateSetAt?: string };

function ymdAdd(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** その年の誕生日（2/29 は、うるう年でなければ 2/28） */
function birthdayIn(year: number, date: string): string {
  const [, m, d] = date.split('-').map(Number);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const dd = m === 2 && d === 29 && !leap ? 28 : d;
  return `${year}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/** 今日ひける弾（第1弾 → 誕生日 → 記念日 → 期間限定・復刻 → 着せ替えの順）。anniversaries は誕生日以外の毎年の記念日 */
export function activeBanners(today: string, birthdays: OshiBirthday[] = [], series: GachaSeries[] = GACHA_SERIES, anniversaries: OshiBirthday[] = []): Banner[] {
  const out: Banner[] = [];
  for (const sr of series) {
    if (sr.kind === 'shop') continue;
    if (sr.kind === 'anniversary') {
      // 記念日の当日だけ（推しごとに1つ）。2/29 の記念日は、うるう年でない年は 2/28
      const y = Number(today.slice(0, 4));
      const seen = new Set<string>();
      for (const a of anniversaries) {
        if (!isYMD(a.date) || seen.has(a.oshiId) || birthdayIn(y, a.date) !== today) continue;
        // 記念日を追加・日付変更した日から7日間は開かない（日付を今日に変えて開くのを防ぐ）
        if (annivCooling(a.dateSetAt, today)) continue;
        out.push({ series: sr, oshiId: a.oshiId, until: today });
        seen.add(a.oshiId);
      }
      continue;
    }
    if (sr.kind === 'birthday') {
      const days = sr.birthdayDays ?? 7;
      const seen = new Set<string>();
      for (const b of birthdays) {
        if (!isYMD(b.date) || seen.has(b.oshiId)) continue;
        const y = Number(today.slice(0, 4));
        for (const start of [birthdayIn(y, b.date), birthdayIn(y - 1, b.date)]) {
          const until = ymdAdd(start, days - 1);
          if (start <= today && today <= until) {
            out.push({ series: sr, oshiId: b.oshiId, until });
            seen.add(b.oshiId);
            break;
          }
        }
      }
      continue;
    }
    if (!sr.windows?.length) {
      out.push({ series: sr });
      continue;
    }
    const w = sr.windows.find((x) => x.start <= today && today <= x.end);
    if (w) out.push({ series: sr, until: w.end });
  }
  const order = { regular: 0, birthday: 1, anniversary: 2, limited: 3, revival: 3, shop: 4 } as const;
  // 着せ替えの弾はいつでも引けるので、日の限られた弾のあとに置く
  const rank = (b: Banner) => (SHARED_SERIES.includes(b.series.id) ? 5 + SHARED_SERIES.indexOf(b.series.id) : order[b.series.kind]);
  return out.sort((a, b) => rank(a) - rank(b));
}

/**
 * 交換所で交換できるアイテム（開催中の弾に出るもの。ショップのものは除く）。
 * oshiId を渡すと、誕生日ガチャのグッズはその推しの誕生日のあいだだけ（ほかの推しには出さない）
 */
export function exchangeable(banners: Banner[], oshiId?: string): GachaItem[] {
  const seen = new Set<string>();
  const out: GachaItem[] = [];
  for (const b of banners)
    for (const it of oshiId && b.oshiId && b.oshiId !== oshiId ? [] : seriesPool(b.series))
      if (!seen.has(it.id)) {
        seen.add(it.id);
        out.push(it);
      }
  return out.sort((a, b) => b.rarity - a.rarity);
}

/**
 * バックアップを復元するときのガチャのデータ。
 * ・ダイヤ・チケット・購入履歴・年齢・パス・毎日の受け取り・記念日特典の記録は、
 *   この端末のほうが進んでいれば（引いた回数が多い、またはバックアップにない購入がある）この端末のものを土台にする。
 *   使ったダイヤが戻ったり、バックアップ後に買ったダイヤが消えたりしないようにするため。
 * ・新しい機種など、この端末がバックアップより進んでいなければ、バックアップのものを土台にする（機種変更でダイヤを引き継ぐ）。
 * ・土台にしなかった側にしかない購入は、その購入のダイヤ（有償・無償）と履歴を土台に足す（同じ取引は二重にしない）。
 *   ただしダイヤは、その側がいま持っている残高まで（その側で使った分は戻さない）。
 *   新しい機種で先に買ってから古いバックアップを復元しても、どちらの購入も消えない。
 * ・持っているカードはどちらも残す（同じカードは多いほうの数）。
 */
export function restoreGacha(current: unknown, backup: unknown): GachaState | undefined {
  if (backup == null) return current == null ? undefined : normalizeGachaState(current);
  const b = normalizeGachaState(backup);
  if (current == null) return b;
  const c = normalizeGachaState(current);
  const key = (p: PurchaseRecord) => p.tx ?? `${p.at}|${p.sku}`;
  // 交換所・ショップで使った回数も見る（交換してから古いバックアップを戻して、かけら・ダイヤを取り戻すのを防ぐ）。
  // この端末だけの購入があるだけでは端末を土台にしない（新しい端末で先に買ってから戻すと、バックアップの
  // チケット・かけら・無償ダイヤが消えるため）。端末だけの購入のダイヤは下で足す
  const deviceAhead = c.total > b.total || (c.actions ?? 0) > (b.actions ?? 0);
  const base = deviceAhead ? c : b;
  const other = deviceAhead ? b : c;
  // 土台にない購入（相手側だけにある購入）のダイヤと履歴を足す
  const inBase = new Set((base.purchases ?? []).map(key));
  const extra = (other.purchases ?? []).filter((p) => !inBase.has(key(p)));
  const add = (n: unknown) => toCount(n);
  const passUntil = [base.passUntil, ...(extra.some((p) => DIA_PRODUCTS.find((x) => x.sku === p.sku)?.pass) ? [other.passUntil] : [])]
    .filter((d): d is string => isYMD(d))
    .sort()
    .pop();
  const purchases = [...(base.purchases ?? []), ...extra].sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0)).slice(0, 200);
  const owned: Record<string, number> = { ...c.owned };
  for (const [id, n] of Object.entries(b.owned)) owned[id] = Math.max(owned[id] ?? 0, n);
  // 推しごとの所持もどちらも残す（同じ推しの同じアイテムは多いほう）
  let oshiOwned: GachaState['oshiOwned'];
  if (c.oshiOwned || b.oshiOwned) {
    oshiOwned = {};
    for (const src of [c.oshiOwned ?? {}, b.oshiOwned ?? {}])
      for (const [oshi, items] of Object.entries(src)) {
        const m = { ...(oshiOwned[oshi] ?? {}) };
        for (const [id, n] of Object.entries(items)) m[id] = Math.max(m[id] ?? 0, n);
        oshiOwned[oshi] = m;
      }
  }
  const cosmetics = [...new Set([...(c.cosmetics ?? []), ...(b.cosmetics ?? [])])];
  return {
    ...base,
    ...joinPhotos(c, b),
    // 相手側でもう使ったダイヤは戻さない：足すのは、相手側がいま持っている残高まで（有償・無償それぞれ）
    paid: (base.paid ?? 0) + Math.min(extra.reduce((a, p) => a + add(p.paid), 0), other.paid ?? 0),
    free: (base.free ?? 0) + Math.min(extra.reduce((a, p) => a + add(p.free), 0), other.free ?? 0),
    purchases,
    ...(passUntil ? { passUntil } : {}),
    age: base.age ?? other.age,
    owned,
    total: Math.max(c.total, b.total),
    art: { ...(c.art ?? {}), ...(b.art ?? {}) },
    // どちらかで引いていれば、もう引けない
    ...(c.starterPull || b.starterPull ? { starterPull: c.starterPull ?? b.starterPull } : {}),
    ...(oshiOwned ? { oshiOwned } : {}),
    ...(c.oshiAltar || b.oshiAltar ? { oshiAltar: { ...(other.oshiAltar ?? {}), ...(base.oshiAltar ?? {}) } } : {}),
    ...(cosmetics.length ? { cosmetics } : {}),
    ...(c.annivCardText || b.annivCardText ? { annivCardText: { ...(other.annivCardText ?? {}), ...(base.annivCardText ?? {}) } } : {}),
    ...(c.altarBg || b.altarBg ? { altarBg: { ...(other.altarBg ?? {}), ...(base.altarBg ?? {}) } } : {}),
  };
}

export type PullResult = {
  item: GachaItem;
  /** その推しで初めて */
  isNew: boolean;
  /** ダブりでもらったかけら */
  shards?: number;
};

export type PullError = 'no-tickets';
/** 何で払ったか */
export type PullPay = 'free' | 'ticket' | 'diamond';

export type PullOptions = {
  rng?: Rng;
  today: string;
  /**
   * 以前の版の「記念日の最初の1回はUR確定」の印。2026-12-23 にUR確定の配布をやめた（端末の年を進めると何度ももらえたため）。
   * 渡されても確定にはしない。記念日のURは「記念日ガチャ」の景品にした
   */
  anniversary?: boolean;
  /** 引いたアイテムを持たせる推し（なければ推しごとに分けない） */
  oshiId?: string;
  /** 出るアイテム（弾）。なければ第1弾 */
  pool?: GachaItem[];
  /** 記念日ガチャのカードに残す文字（その日の記念日の名前と◯周年） */
  cardText?: string;
};

export function canFree(s: GachaState, today: string): boolean {
  // 同じ日、または前に無料で引いた日より前の日付（端末の時計を戻したとき）は無料にしない（ログインボーナス・パスと同じ）
  return !s.freeDate || today > s.freeDate;
}

/* ───────── 記念日（2026-12-23 オーナー決定） ─────────
 * 記念日の「UR確定」と「チケット10枚」の配布はやめた（端末の時計を進めると何度ももらえたため）。
 * 記念日は当日だけ「記念日ガチャ」が開く（activeBanners）。記念日を追加・日付変更した日から7日間は開かない。
 * 前の版でもらったチケットはそのまま使える。annivUsed・annivDays・annivTicketDate は前の版の記録で、もう使わない
 */
export const ANNIV_COOLDOWN_DAYS = 7;

function daysBetween(from: string, to: string): number {
  const t = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(to) - t(from)) / 86400000);
}

const isYMD = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** 記念日を追加・日付変更してから7日たっていない（記念日ガチャが開かない） */
export function annivCooling(dateSetAt: string | undefined, today: string): boolean {
  return isYMD(dateSetAt) && daysBetween(dateSetAt, today) < ANNIV_COOLDOWN_DAYS;
}

/**
 * 1回 or 10回引く。1回は無料枠があればそれを使い、なければチケット1枚。
 * 10回はチケット10枚で、SSR以上を1枚確定。
 */
/** 次に引くときの払い方（無料 → チケット → ダイヤ）。足りなければ null */
export function payFor(s: GachaState, count: 1 | 10, today: string): PullPay | null {
  if (count === 1) {
    if (canFree(s, today)) return 'free';
    if (s.tickets >= 1) return 'ticket';
    return diamonds(s) >= DIA_ONE ? 'diamond' : null;
  }
  if (s.tickets >= TEN_COST) return 'ticket';
  return diamonds(s) >= DIA_TEN ? 'diamond' : null;
}

export function pull(s: GachaState, count: 1 | 10, opt: PullOptions): { state: GachaState; results: PullResult[]; pay: PullPay } | PullError {
  const rng = opt.rng ?? Math.random;
  const pool = opt.pool?.length ? opt.pool : GACHA_ITEMS;
  const base = opt.oshiId ? assignLegacyOwned(s, opt.oshiId) : normalizeGachaState(s);
  const pay = payFor(base, count, opt.today);
  if (!pay) return 'no-tickets';
  let next: GachaState = { ...base, owned: { ...base.owned } };
  if (pay === 'free') next.freeDate = opt.today;
  else if (pay === 'ticket') next.tickets -= count === 1 ? 1 : TEN_COST;
  else next = { ...spendDiamonds(next, count === 1 ? DIA_ONE : DIA_TEN)!, owned: next.owned };

  const results: PullResult[] = [];
  for (let k = 0; k < count; k++) {
    let floor: GachaRarity = 0;
    if (next.pity >= PITY_MAX - 1) {
      floor = 2;
    } else if (count === 10 && k === count - 1 && !results.some((r) => r.item.rarity >= 2)) {
      floor = 2;
    }
    const rarity = rollRarity(rng, floor);
    const item = pickItem(rng, rarity, pool);
    const isNew = !(ownedFor(next, opt.oshiId)[item.id] ?? 0);
    next = keepCardText(giveItem(next, opt.oshiId, item.id), opt.oshiId, item.id, opt.cardText);
    const gain = isNew ? 0 : SHARD_GAIN[item.rarity];
    next.shards = (next.shards ?? 0) + gain;
    next.pity = rarity >= 2 ? 0 : next.pity + 1;
    next.total += 1;
    results.push(gain ? { item, isNew, shards: gain } : { item, isNew });
  }
  return { state: next, results, pay };
}

/** 案内の最後の確定ガチャ：第1弾の推しのグッズから、SSR以上を1つ（割合は確定枠と同じ） */
export const STARTER_FLOOR: GachaRarity = 2;

/**
 * 確定ガチャを引く。1人1回で、引いたことがあれば null。
 * ふつうのガチャとは別の贈り物なので、チケット・無料の1回・天井・引いた回数は動かさない
 */
export function pullStarter(s: GachaState, opt: { rng?: Rng; today: string; oshiId: string }): { state: GachaState; result: PullResult } | null {
  const base = assignLegacyOwned(s, opt.oshiId);
  if (base.starterPull) return null;
  const rng = opt.rng ?? Math.random;
  const item = pickItem(rng, rollRarity(rng, STARTER_FLOOR), GACHA_ITEMS);
  const isNew = !(ownedFor(base, opt.oshiId)[item.id] ?? 0);
  const gain = isNew ? 0 : SHARD_GAIN[item.rarity];
  const next = giveItem({ ...base, starterPull: opt.today }, opt.oshiId, item.id);
  return { state: { ...next, shards: (next.shards ?? 0) + gain }, result: gain ? { item, isNew, shards: gain } : { item, isNew } };
}

export function bestRarity(results: PullResult[]): GachaRarity {
  return results.reduce<GachaRarity>((a, r) => (r.item.rarity > a ? r.item.rarity : a), 0);
}

/** 図鑑の進み具合（oshiId を渡すとその推しの分） */
export function collectionProgress(s: GachaState, items: GachaItem[] = GACHA_ITEMS, oshiId?: string) {
  const owned = ownedFor(s, oshiId);
  const have = items.filter((i) => (owned[i.id] ?? 0) > 0).length;
  return { have, all: items.length };
}

/** おまかせで祭壇に飾る：レア度の高い順に9つ */
export function autoAltar(s: GachaState, items: GachaItem[] = ALL_ITEMS, oshiId?: string): (string | null)[] {
  const owned = ownedFor(s, oshiId);
  const mine = items.filter((i) => (owned[i.id] ?? 0) > 0).sort((a, b) => b.rarity - a.rarity);
  return Array.from({ length: 9 }, (_, i) => mine[i]?.id ?? null);
}

/** 痛バに並べる缶バッジ（ダブりも1つずつ） */
export function bagBadges(s: GachaState, items: GachaItem[] = ALL_ITEMS, oshiId?: string): GachaItem[] {
  const owned = ownedFor(s, oshiId);
  const out: GachaItem[] = [];
  for (const it of items.filter((i) => i.type === 'badge').sort((a, b) => b.rarity - a.rarity)) {
    for (let n = 0; n < (owned[it.id] ?? 0); n++) out.push(it);
  }
  return out;
}
