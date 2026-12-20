// 推しカードガチャの抽選・天井・チケット。画面から切り離した純粋な関数（node --test で確認）
import { GACHA_ITEMS, GACHA_RARITIES, type GachaItem, type GachaRarity } from './catalog.ts';

export type GachaState = {
  tickets: number;
  /** アイテムID → 持っている数（ダブり含む） */
  owned: Record<string, number>;
  /** SSR以上が出ていない回数（10で次はSSR以上確定） */
  pity: number;
  /** 無料の1回を使った日（YYYY-MM-DD） */
  freeDate?: string;
  /** 記念日のUR確定を使った日 */
  annivDate?: string;
  /** 記念日のチケットをもらった日 */
  annivTicketDate?: string;
  /** 記念日特典を使った記念日（記念日ID → 使った日）。同じ記念日は年1回 */
  annivUsed?: Record<string, string>;
  /** 記念日特典を使った日（新しい順）。1か月に ANNIV_MONTHLY_MAX 日まで */
  annivDays?: string[];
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
  loginNotice?: { date: string; dia: number; note?: string };
  /** マイホームの3D部屋に飾るための画像（アイテムID → 画像のURI） */
  art?: Record<string, string>;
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
export const ANNIV_TICKETS = 10;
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

/* ───────── ログインボーナス ───────── */
export const LOGIN_DAILY = 20;
export const LOGIN_WEEKLY = 100;
/** 合計ログイン日数のごほうび */
export const LOGIN_MILESTONES: Record<number, number> = { 3: 200, 10: 300, 30: 500, 50: 500, 100: 1000, 200: 1000, 365: 2000 };

/** その日のログインでもらえるダイヤ（total=合計日数, streak=連続日数） */
export function loginDiamonds(total: number, streak: number): { dia: number; note?: string } {
  let dia = LOGIN_DAILY;
  const notes: string[] = [];
  if (streak > 0 && streak % 7 === 0) {
    dia += LOGIN_WEEKLY;
    notes.push(`${streak}日連続`);
  }
  const m = LOGIN_MILESTONES[total];
  if (m) {
    dia += m;
    notes.push(`ログイン${total}日目`);
  }
  return { dia, note: notes.length ? notes.join('・') : undefined };
}

export function grantLogin(s: GachaState, today: string, total: number, streak: number): GachaState {
  if (s.loginNotice?.date === today) return s;
  const { dia, note } = loginDiamonds(total, streak);
  return { ...s, free: (s.free ?? 0) + dia, loginNotice: { date: today, dia, note } };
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

/** 推し活パスの毎日分（有効期間中、1日1回） */
export function claimPass(s: GachaState, today: string): GachaState | null {
  if (!s.passUntil || s.passUntil < today || s.passClaimed === today) return null;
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
  const list = items.filter((i) => i.rarity === rarity);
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
  return {
    ...s,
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
  const inBackup = new Set((b.purchases ?? []).map(key));
  const deviceAhead = c.total > b.total || (c.purchases ?? []).some((p) => !inBackup.has(key(p)));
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
  return {
    ...base,
    // 相手側でもう使ったダイヤは戻さない：足すのは、相手側がいま持っている残高まで（有償・無償それぞれ）
    paid: (base.paid ?? 0) + Math.min(extra.reduce((a, p) => a + add(p.paid), 0), other.paid ?? 0),
    free: (base.free ?? 0) + Math.min(extra.reduce((a, p) => a + add(p.free), 0), other.free ?? 0),
    purchases,
    ...(passUntil ? { passUntil } : {}),
    age: base.age ?? other.age,
    owned,
    total: Math.max(c.total, b.total),
    art: { ...(c.art ?? {}), ...(b.art ?? {}) },
  };
}

export type PullResult = { item: GachaItem; isNew: boolean };

export type PullError = 'no-tickets';
/** 何で払ったか */
export type PullPay = 'free' | 'ticket' | 'diamond';

export type PullOptions = {
  rng?: Rng;
  today: string;
  /** 今日が推しの記念日なら最初の1回はUR確定 */
  anniversary?: boolean;
};

export function canFree(s: GachaState, today: string): boolean {
  return s.freeDate !== today;
}

/* ───────── 記念日特典のルール（2026-12-19 ユーザー決定） ─────────
 * ・記念日を追加した日・日付を変えた日から7日間は対象外（日付を今日に変えて毎日もらうのを防ぐ）
 * ・同じ記念日は1年（暦年）に1回
 * ・特典がある日は1か月に2日まで（記念日をたくさん登録してもらうのを防ぐ）
 */
export const ANNIV_COOLDOWN_DAYS = 7;
export const ANNIV_MONTHLY_MAX = 2;

/** 今日が当日の記念日。dateSetAt は追加・日付変更した日（なければ昔からある記念日として扱う） */
export type AnnivCandidate = { id: string; dateSetAt?: string };

function daysBetween(from: string, to: string): number {
  const t = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(to) - t(from)) / 86400000);
}

const isYMD = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** その記念日が今日の特典の対象になるか（月の上限は見ない） */
export function annivEligible(s: GachaState, today: string, c: AnnivCandidate): boolean {
  if (isYMD(c.dateSetAt) && daysBetween(c.dateSetAt, today) < ANNIV_COOLDOWN_DAYS) return false;
  const used = s.annivUsed?.[c.id];
  if (used && used.slice(0, 4) === today.slice(0, 4)) return false;
  return true;
}

/**
 * 今日は記念日特典の日か。すでに今日始めていれば true（id なし）。
 * まだなら、対象になる記念日があり、今月の上限に達していなければ true（始めるときに使う id つき）。
 */
export function annivBonusDay(s: GachaState, today: string, candidates: AnnivCandidate[]): { day: boolean; id?: string } {
  const days = s.annivDays ?? [];
  if (days.includes(today)) return { day: true };
  if (days.filter((d) => d.slice(0, 7) === today.slice(0, 7)).length >= ANNIV_MONTHLY_MAX) return { day: false };
  const c = candidates.find((x) => annivEligible(s, today, x));
  return c ? { day: true, id: c.id } : { day: false };
}

/** 今日の記念日があるのに特典がない理由（画面の説明用） */
export function annivNoBonusReason(s: GachaState, today: string, candidates: AnnivCandidate[]): 'monthly' | 'new' | 'used' | null {
  if (!candidates.length || annivBonusDay(s, today, candidates).day) return null;
  const days = s.annivDays ?? [];
  if (days.filter((d) => d.slice(0, 7) === today.slice(0, 7)).length >= ANNIV_MONTHLY_MAX) return 'monthly';
  if (candidates.every((c) => isYMD(c.dateSetAt) && daysBetween(c.dateSetAt, today) < ANNIV_COOLDOWN_DAYS)) return 'new';
  return 'used';
}

/** 記念日特典の日を始める（使った記念日と日を記録する） */
export function startAnnivDay(s: GachaState, today: string, id: string): GachaState {
  if ((s.annivDays ?? []).includes(today)) return s;
  return { ...s, annivUsed: { ...(s.annivUsed ?? {}), [id]: today }, annivDays: [today, ...(s.annivDays ?? [])].slice(0, 40) };
}

export function annivBonusAvailable(s: GachaState, today: string, anniversary: boolean): boolean {
  return anniversary && s.annivDate !== today;
}

/** 記念日のチケット（1日1回）。もらえたら新しい state */
export function claimAnnivTickets(s: GachaState, today: string, anniversary: boolean): GachaState | null {
  if (!anniversary || s.annivTicketDate === today) return null;
  return { ...s, tickets: s.tickets + ANNIV_TICKETS, annivTicketDate: today };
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
  const base = normalizeGachaState(s);
  const pay = payFor(base, count, opt.today);
  if (!pay) return 'no-tickets';
  let next: GachaState = { ...base, owned: { ...base.owned } };
  if (pay === 'free') next.freeDate = opt.today;
  else if (pay === 'ticket') next.tickets -= count === 1 ? 1 : TEN_COST;
  else next = { ...spendDiamonds(next, count === 1 ? DIA_ONE : DIA_TEN)!, owned: next.owned };

  const results: PullResult[] = [];
  for (let k = 0; k < count; k++) {
    let floor: GachaRarity = 0;
    if (annivBonusAvailable(next, opt.today, !!opt.anniversary)) {
      floor = 3;
      next.annivDate = opt.today;
    } else if (next.pity >= PITY_MAX - 1) {
      floor = 2;
    } else if (count === 10 && k === count - 1 && !results.some((r) => r.item.rarity >= 2)) {
      floor = 2;
    }
    const rarity = rollRarity(rng, floor);
    const item = pickItem(rng, rarity);
    const isNew = !next.owned[item.id];
    next.owned[item.id] = (next.owned[item.id] ?? 0) + 1;
    next.pity = rarity >= 2 ? 0 : next.pity + 1;
    next.total += 1;
    results.push({ item, isNew });
  }
  return { state: next, results, pay };
}

export function bestRarity(results: PullResult[]): GachaRarity {
  return results.reduce<GachaRarity>((a, r) => (r.item.rarity > a ? r.item.rarity : a), 0);
}

/** 図鑑の進み具合 */
export function collectionProgress(s: GachaState, items: GachaItem[] = GACHA_ITEMS) {
  const have = items.filter((i) => (s.owned[i.id] ?? 0) > 0).length;
  return { have, all: items.length };
}

/** おまかせで祭壇に飾る：レア度の高い順に9つ */
export function autoAltar(s: GachaState, items: GachaItem[] = GACHA_ITEMS): (string | null)[] {
  const mine = items.filter((i) => (s.owned[i.id] ?? 0) > 0).sort((a, b) => b.rarity - a.rarity);
  return Array.from({ length: 9 }, (_, i) => mine[i]?.id ?? null);
}

/** 痛バに並べる缶バッジ（ダブりも1つずつ） */
export function bagBadges(s: GachaState, items: GachaItem[] = GACHA_ITEMS): GachaItem[] {
  const out: GachaItem[] = [];
  for (const it of items.filter((i) => i.type === 'badge').sort((a, b) => b.rarity - a.rarity)) {
    for (let n = 0; n < (s.owned[it.id] ?? 0); n++) out.push(it);
  }
  return out;
}
