// 日付計算はすべて「ローカル日付（年月日）」で行う。時刻は持たない。
import type { Anniversary } from './types';

export type YMD = { y: number; m: number; d: number };

export function parseYMD(s: string): YMD {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalDate(ymd: YMD): Date {
  return new Date(ymd.y, ymd.m - 1, ymd.d);
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** 2つのローカル日付の差（日数）。夏時間の影響を受けないよう UTC で計算 */
export function diffDays(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / 86_400_000);
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** その年の記念日。2/29 はうるう年以外 2/28 に寄せる */
export function occurrenceInYear(ymd: YMD, year: number): Date {
  if (ymd.m === 2 && ymd.d === 29 && !isLeap(year)) return new Date(year, 1, 28);
  return new Date(year, ymd.m - 1, ymd.d);
}

/** today 以降で最も近い開催日。単発で過ぎていれば null */
export function nextOccurrence(a: Pick<Anniversary, 'date' | 'repeatYearly'>, today: Date): Date | null {
  const base = parseYMD(a.date);
  const t = startOfDay(today);
  if (!a.repeatYearly) {
    const d = toLocalDate(base);
    return diffDays(t, d) >= 0 ? d : null;
  }
  // 基準日が未来の年なら、その年より前には来ない
  const year = Math.max(t.getFullYear(), base.y);
  let d = occurrenceInYear(base, year);
  if (diffDays(t, d) < 0) d = occurrenceInYear(base, year + 1);
  return d;
}

/** あと何日か（当日は 0）。単発で過ぎていれば null */
export function daysUntil(a: Pick<Anniversary, 'date' | 'repeatYearly'>, today: Date): number | null {
  const next = nextOccurrence(a, today);
  return next ? diffDays(startOfDay(today), next) : null;
}

/** 基準日から何日目か（基準日当日を 1 日目とする。fromZero なら当日を 0 日目） */
export function dayCountSince(date: string, today: Date, fromZero = false): number {
  return diffDays(toLocalDate(parseYMD(date)), startOfDay(today)) + (fromZero ? 0 : 1);
}

/** 何回目の記念日か（誕生日なら年齢、デビューなら周年）。初回の当日は 0 */
export function yearsAt(date: string, on: Date): number {
  const base = parseYMD(date);
  let n = on.getFullYear() - base.y;
  if (diffDays(occurrenceInYear(base, on.getFullYear()), startOfDay(on)) < 0) n -= 1;
  return n;
}

export type UpcomingItem = { anniversary: Anniversary; date: Date; days: number };

export function upcoming(list: Anniversary[], today: Date): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  for (const a of list) {
    const date = nextOccurrence(a, today);
    if (!date) continue;
    items.push({ anniversary: a, date, days: diffDays(startOfDay(today), date) });
  }
  return items.sort((x, y) => x.days - y.days);
}

export function countdownLabel(days: number): string {
  if (days === 0) return '今日！';
  if (days === 1) return '明日';
  return `あと${days}日`;
}

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
export function formatJP(date: Date): string {
  return `${date.getMonth() + 1}月${date.getDate()}日(${WEEK[date.getDay()]})`;
}

export function addDays(date: Date, n: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

/** 自動でお祝いするキリ番（基準日を1日目として数える） */
export const MILESTONE_DAYS = [100, 200, 300, 365, 500, 777, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7777, 10000];

function milestoneTitle(kind: Anniversary['kind'], n: number): string {
  return kind === 'debut' ? `デビュー${n.toLocaleString('ja-JP')}日目` : `推して${n.toLocaleString('ja-JP')}日目`;
}

/** 推し始めた日・デビュー日から、キリ番の仮記念日を作る */
export function milestonesOf(a: Anniversary, fromZero = false): Anniversary[] {
  if (a.kind !== 'oshi-start' && a.kind !== 'debut') return [];
  if (a.milestone) return [];
  const base = toLocalDate(parseYMD(a.date));
  return MILESTONE_DAYS.map((n) => ({
    id: `${a.id}~${n}`,
    oshiId: a.oshiId,
    kind: a.kind,
    title: milestoneTitle(a.kind, n),
    date: formatYMD(addDays(base, fromZero ? n : n - 1)),
    repeatYearly: false,
    milestone: n,
    sourceId: a.id,
    dateSetAt: a.dateSetAt,
  }));
}

/** 登録された記念日にキリ番を足したもの */
export function withMilestones(list: Anniversary[], fromZero = false): Anniversary[] {
  return [...list, ...list.flatMap((a) => milestonesOf(a, fromZero))];
}

/** 指定月（month は 1〜12）に当たる記念日を日付ごとにまとめる */
export function occurrencesInMonth(list: Anniversary[], year: number, month: number): Map<number, Anniversary[]> {
  const out = new Map<number, Anniversary[]>();
  const push = (day: number, a: Anniversary) => out.set(day, [...(out.get(day) ?? []), a]);
  for (const a of list) {
    const base = parseYMD(a.date);
    if (a.repeatYearly) {
      if (year < base.y) continue;
      const d = occurrenceInYear(base, year);
      if (d.getMonth() + 1 === month) push(d.getDate(), a);
    } else if (base.y === year && base.m === month) {
      push(base.d, a);
    }
  }
  return out;
}
