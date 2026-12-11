import type { Todo } from './types.ts';

const HOUR = 3_600_000;

/** 未完了を締切の近い順に（期限切れも含む） */
export function openTodos(todos: Todo[] | undefined): Todo[] {
  return (todos ?? []).filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due));
}

/** 「今日 23:59」「明日 12:00」「12/24(木) 10:00」「期限切れ」 */
export function dueLabel(due: string, now: Date): string {
  const d = new Date(due);
  if (d.getTime() < now.getTime()) return '期限切れ';
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = Math.round((dd.getTime() - day0.getTime()) / 86_400_000);
  if (diff === 0) return `今日 ${hm}`;
  if (diff === 1) return `明日 ${hm}`;
  const W = ['日', '月', '火', '水', '木', '金', '土'];
  return `${d.getMonth() + 1}/${d.getDate()}(${W[d.getDay()]}) ${hm}`;
}

/** 締切の前日と3時間前の通知時刻（過ぎたものは除く） */
export function todoAlerts(t: Todo, now: Date): { at: Date; kind: 'day' | 'hours' }[] {
  if (t.done) return [];
  const due = new Date(t.due).getTime();
  const out: { at: Date; kind: 'day' | 'hours' }[] = [];
  if (due - 24 * HOUR > now.getTime()) out.push({ at: new Date(due - 24 * HOUR), kind: 'day' });
  if (due - 3 * HOUR > now.getTime()) out.push({ at: new Date(due - 3 * HOUR), kind: 'hours' });
  return out;
}
