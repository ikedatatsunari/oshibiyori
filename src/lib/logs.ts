import type { LogEntry, LogKind } from './types.ts';

export type MonthSummary = {
  total: number;
  count: number;
  /** 推しごとの金額。複数の推しに付けたログは人数で割る */
  byOshi: Map<string, number>;
  byKind: Map<LogKind, number>;
};

export function inMonth(l: LogEntry, y: number, m: number): boolean {
  const [ly, lm] = l.date.split('-').map(Number);
  return ly === y && lm === m;
}

export function monthSummary(logs: LogEntry[], y: number, m: number): MonthSummary {
  const out: MonthSummary = { total: 0, count: 0, byOshi: new Map(), byKind: new Map() };
  for (const l of logs) {
    if (!inMonth(l, y, m)) continue;
    out.count += 1;
    const amt = l.amount ?? 0;
    if (!amt) continue;
    out.total += amt;
    out.byKind.set(l.kind, (out.byKind.get(l.kind) ?? 0) + amt);
    const share = l.oshiIds.length ? amt / l.oshiIds.length : 0;
    for (const id of l.oshiIds) out.byOshi.set(id, (out.byOshi.get(id) ?? 0) + share);
  }
  return out;
}

export function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString('ja-JP')}`;
}

/** 新しい順（同じ日は後に作ったものが上） */
export function sortLogs(logs: LogEntry[]): LogEntry[] {
  return [...logs].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}
