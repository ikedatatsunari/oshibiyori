import type { Expense, Live } from './types.ts';

export const ME = 'わたし';

/** 遠征の持ち物の定番 */
export const DEFAULT_ITEMS = ['チケット（電子チケットのアプリ）', '身分証', 'モバイルバッテリー', 'ペンライト・予備電池', 'うちわ', '双眼鏡', 'タオル', '交換用グッズ', '現金・交通系IC', '充電ケーブル', '常備薬', '着替え'];

/** 一人ずつの立て替えと負担の差（＋は受け取る側） */
export function balances(expenses: Expense[], members: string[]): Map<string, number> {
  const m = new Map<string, number>(members.map((x) => [x, 0]));
  for (const e of expenses) {
    const among = e.among.length ? e.among.filter((x) => members.includes(x)) : members;
    if (!among.length || !(e.amount > 0)) continue;
    const share = e.amount / among.length;
    m.set(e.payer, (m.get(e.payer) ?? 0) + e.amount);
    for (const p of among) m.set(p, (m.get(p) ?? 0) - share);
  }
  return m;
}

/** 少ない回数で精算する送金の一覧（1円単位で丸める） */
export function settle(expenses: Expense[], members: string[]): { from: string; to: string; amount: number }[] {
  const b = [...balances(expenses, members)].map(([name, v]) => ({ name, v: Math.round(v) }));
  const pay = b.filter((x) => x.v < 0).sort((a, c) => a.v - c.v);
  const get = b.filter((x) => x.v > 0).sort((a, c) => c.v - a.v);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < pay.length && j < get.length) {
    const amt = Math.min(-pay[i].v, get[j].v);
    if (amt > 0) out.push({ from: pay[i].name, to: get[j].name, amount: amt });
    pay[i].v += amt;
    get[j].v -= amt;
    if (pay[i].v === 0) i++;
    if (get[j].v === 0) j++;
  }
  return out;
}

export const totalOf = (l: Live) => l.expenses.reduce((n, e) => n + (e.amount || 0), 0);

export function upcomingLives(lives: Live[] = [], now = new Date()) {
  const t = now.getTime() - 12 * 3600_000;
  return lives.filter((l) => new Date(l.date).getTime() >= t).sort((a, b) => a.date.localeCompare(b.date));
}

export function pastLives(lives: Live[] = [], now = new Date()) {
  const t = now.getTime() - 12 * 3600_000;
  return lives.filter((l) => new Date(l.date).getTime() < t).sort((a, b) => b.date.localeCompare(a.date));
}

/** 会場ごとの参戦回数 */
export function venueCounts(lives: Live[] = []) {
  const m = new Map<string, number>();
  for (const l of lives) if (l.venue) m.set(l.venue, (m.get(l.venue) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
