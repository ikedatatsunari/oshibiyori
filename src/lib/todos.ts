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

/** カレンダー用: その月の予定・締切を日ごとに（完了済みも含め、時刻順） */
export function todosInMonth(todos: Todo[] | undefined, y: number, m: number): Map<number, Todo[]> {
  const out = new Map<number, Todo[]>();
  for (const t of [...(todos ?? [])].sort((a, b) => a.due.localeCompare(b.due))) {
    const d = new Date(t.due);
    if (d.getFullYear() !== y || d.getMonth() + 1 !== m) continue;
    const list = out.get(d.getDate()) ?? [];
    list.push(t);
    out.set(d.getDate(), list);
  }
  return out;
}

/** カレンダーの日付から作る予定の既定時刻（その日の23:59） */
export function dueOnDay(y: number, m: number, day: number): Date {
  return new Date(y, m - 1, day, 23, 59, 0, 0);
}
