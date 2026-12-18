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
  /** これまでに引いた数 */
  total: number;
  /** マイ祭壇（9枠） */
  altar?: (string | null)[];
  bagLayout?: 'grid' | 'heart';
};

export const PITY_MAX = 10;
export const WELCOME_TICKETS = 10;
export const ANNIV_TICKETS = 10;
export const TEN_COST = 10;

export function newGachaState(): GachaState {
  return { tickets: WELCOME_TICKETS, owned: {}, pity: 0, total: 0 };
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

/** 提供割合の一覧（アイテムごと）。App Storeの確率表示に使う */
export function oddsTable(items: GachaItem[] = GACHA_ITEMS) {
  return GACHA_RARITIES.map((r, i) => {
    const list = items.filter((it) => it.rarity === i);
    return { label: r.label, rate: r.rate, items: list.map((it) => ({ item: it, rate: r.rate / Math.max(1, list.length) })) };
  });
}

export type PullResult = { item: GachaItem; isNew: boolean };

export type PullError = 'no-tickets';

export type PullOptions = {
  rng?: Rng;
  today: string;
  /** 今日が推しの記念日なら最初の1回はUR確定 */
  anniversary?: boolean;
};

export function canFree(s: GachaState, today: string): boolean {
  return s.freeDate !== today;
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
export function pull(s: GachaState, count: 1 | 10, opt: PullOptions): { state: GachaState; results: PullResult[] } | PullError {
  const rng = opt.rng ?? Math.random;
  let next: GachaState = { ...s, owned: { ...s.owned } };
  if (count === 1) {
    if (canFree(s, opt.today)) next.freeDate = opt.today;
    else if (s.tickets >= 1) next.tickets -= 1;
    else return 'no-tickets';
  } else {
    if (s.tickets < TEN_COST) return 'no-tickets';
    next.tickets -= TEN_COST;
  }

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
  return { state: next, results };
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
