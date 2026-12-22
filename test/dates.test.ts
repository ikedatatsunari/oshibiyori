import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysUntil,
  dayCountSince,
  nextOccurrence,
  upcoming,
  yearsAt,
  formatYMD,
  countdownLabel,
} from '../src/lib/dates.ts';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

test('yearly: same day is 0', () => {
  assert.equal(daysUntil({ date: '2000-12-09', repeatYearly: true }, d(2026, 12, 9)), 0);
});

test('yearly: rolls to next year after passing', () => {
  assert.equal(daysUntil({ date: '2000-12-08', repeatYearly: true }, d(2026, 12, 9)), 364);
  assert.equal(formatYMD(nextOccurrence({ date: '2000-01-01', repeatYearly: true }, d(2026, 12, 9))!), '2027-01-01');
});

test('yearly: Feb 29 falls back to Feb 28 in non-leap years', () => {
  assert.equal(formatYMD(nextOccurrence({ date: '2004-02-29', repeatYearly: true }, d(2027, 1, 1))!), '2027-02-28');
  assert.equal(formatYMD(nextOccurrence({ date: '2004-02-29', repeatYearly: true }, d(2028, 1, 1))!), '2028-02-29');
});

test('one-off: past event returns null, future returns days', () => {
  assert.equal(daysUntil({ date: '2026-12-01', repeatYearly: false }, d(2026, 12, 9)), null);
  assert.equal(daysUntil({ date: '2026-12-24', repeatYearly: false }, d(2026, 12, 9)), 15);
});

test('day count: start day is day 1', () => {
  assert.equal(dayCountSince('2026-12-09', d(2026, 12, 9)), 1);
  assert.equal(dayCountSince('2025-12-09', d(2026, 12, 9)), 366);
});

test('years at: age before and on birthday', () => {
  assert.equal(yearsAt('2000-12-10', d(2026, 12, 9)), 25);
  assert.equal(yearsAt('2000-12-10', d(2026, 12, 10)), 26);
});

test('upcoming sorts by days and drops past one-offs', () => {
  const list = [
    { id: 'a', oshiId: 'o', kind: 'event' as const, title: 'past', date: '2026-01-01', repeatYearly: false },
    { id: 'b', oshiId: 'o', kind: 'birthday' as const, title: 'b', date: '1999-12-20', repeatYearly: true },
    { id: 'c', oshiId: 'o', kind: 'debut' as const, title: 'c', date: '2020-12-10', repeatYearly: true },
  ];
  assert.deepEqual(upcoming(list, d(2026, 12, 9)).map((x) => x.anniversary.id), ['c', 'b']);
});

test('countdown labels', () => {
  assert.equal(countdownLabel(0), '今日！');
  assert.equal(countdownLabel(1), '明日');
  assert.equal(countdownLabel(5), 'あと5日');
});

import { milestonesOf, withMilestones, occurrencesInMonth } from '../src/lib/dates.ts';

const start = { id: 's', oshiId: 'o', kind: 'oshi-start' as const, title: '推し始めた日', date: '2026-01-01', repeatYearly: true };

test('milestones: day 1 is the start date, so day 100 is +99', () => {
  const ms = milestonesOf(start);
  const m100 = ms.find((x) => x.milestone === 100)!;
  assert.equal(m100.date, '2026-04-10');
  assert.equal(m100.title, '推して100日目');
  assert.equal(m100.repeatYearly, false);
  assert.equal(milestonesOf({ ...start, kind: 'birthday' }).length, 0);
});

test('milestones show up in upcoming and past ones drop out', () => {
  const list = upcoming(withMilestones([start]), d(2026, 4, 1));
  assert.equal(list[0].anniversary.title, '推して100日目');
  assert.equal(list[0].days, 9);
  assert.ok(!list.some((x) => x.anniversary.milestone === 100 && x.days < 0));
});

test('occurrencesInMonth: yearly and one-off, not before base year', () => {
  const list = [
    { ...start, id: 'b', kind: 'birthday' as const, date: '2000-12-24' },
    { ...start, id: 'e', kind: 'event' as const, date: '2026-12-05', repeatYearly: false },
  ];
  const m = occurrencesInMonth(list, 2026, 12);
  assert.deepEqual([...m.keys()].sort((a, b) => a - b), [5, 24]);
  assert.equal(occurrencesInMonth(list, 1999, 12).size, 0);
});

import { recordLogin, nextReward, ITEMS } from '../src/lib/items.ts';

test('login: first day grants starter items, same day twice does nothing', () => {
  const r1 = recordLogin(undefined, d(2026, 12, 1));
  assert.equal(r1.state.total, 1);
  assert.ok(r1.gained.some((i) => i.id === 'st-ribbon'));
  const r2 = recordLogin(r1.state, d(2026, 12, 1));
  assert.equal(r2.counted, false);
  assert.equal(r2.gained.length, 0);
});

test('login: streak continues next day and resets after a gap', () => {
  let st = recordLogin(undefined, d(2026, 12, 1)).state;
  st = recordLogin(st, d(2026, 12, 2)).state;
  const r3 = recordLogin(st, d(2026, 12, 3));
  assert.equal(r3.state.streak, 3);
  assert.ok(r3.gained.some((i) => i.id === 'st-clover'));
  const r5 = recordLogin(r3.state, d(2026, 12, 5));
  assert.equal(r5.state.streak, 1);
  assert.equal(r5.state.total, 4);
  assert.equal(nextReward(r5.state)!.item.total, 5);
});

test('items: ids are unique', () => {
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
});

import { monthSummary } from '../src/lib/logs.ts';

test('logs: month summary splits shared spending between oshis', () => {
  const logs = [
    { id: '1', oshiIds: ['a', 'b'], kind: 'live' as const, title: 'ライブ', date: '2026-12-05', amount: 10000 },
    { id: '2', oshiIds: ['a'], kind: 'goods' as const, title: 'アクスタ', date: '2026-12-20', amount: 1500 },
    { id: '3', oshiIds: ['a'], kind: 'watch' as const, title: '配信', date: '2026-12-21' },
    { id: '4', oshiIds: ['a'], kind: 'goods' as const, title: '前月', date: '2026-11-30', amount: 999 },
  ];
  const s = monthSummary(logs, 2026, 12);
  assert.equal(s.total, 11500);
  assert.equal(s.count, 3);
  assert.equal(s.byOshi.get('a'), 6500);
  assert.equal(s.byOshi.get('b'), 5000);
});

import { dueLabel, todoAlerts, openTodos } from '../src/lib/todos.ts';

test('todos: labels and alerts', () => {
  const now = new Date(2026, 11, 11, 10, 0);
  assert.equal(dueLabel(new Date(2026, 11, 11, 23, 59).toISOString(), now), '今日 23:59');
  assert.equal(dueLabel(new Date(2026, 11, 12, 9, 5).toISOString(), now), '明日 9:05');
  assert.equal(dueLabel(new Date(2026, 11, 10, 9, 5).toISOString(), now), '期限切れ');
  const t = { id: 'a', title: 'FC先行', due: new Date(2026, 11, 13, 12, 0).toISOString(), done: false };
  assert.deepEqual(todoAlerts(t, now).map((x) => x.kind), ['day', 'hours']);
  assert.deepEqual(todoAlerts({ ...t, due: new Date(2026, 11, 11, 20, 0).toISOString() }, now).map((x) => x.kind), ['hours']);
  assert.equal(openTodos([t, { ...t, id: 'b', done: true }]).length, 1);
});

test('todosInMonth: カレンダーに締切・予定を日ごとに並べる', async () => {
  const { todosInMonth, dueOnDay } = await import('../src/lib/todos.ts');
  const a = { id: 'a', title: 'A', due: new Date(2026, 11, 24, 23, 59).toISOString(), done: false };
  const b = { id: 'b', title: 'B', due: new Date(2026, 11, 24, 10, 0).toISOString(), done: true };
  const c = { id: 'c', title: 'C', due: new Date(2027, 0, 1, 10, 0).toISOString(), done: false };
  const m = todosInMonth([a, b, c], 2026, 12);
  assert.deepEqual(m.get(24)?.map((t) => t.id), ['b', 'a']);
  assert.equal(m.size, 1);
  assert.equal(dueOnDay(2026, 12, 5).getDate(), 5);
});

test('backup: データ内の写真パスを拾う', async () => {
  const { fileUris } = await import('../src/lib/backup-uris.ts');
  const json = JSON.stringify({ a: 'file:///x/photos/a.jpg', b: ['file:///y/w/b.png', 'file:///x/photos/a.jpg'], c: 'https://e.com' });
  assert.deepEqual(fileUris(json), ['file:///x/photos/a.jpg', 'file:///y/w/b.png']);
});

test('キリ番は元の記念日の追加・変更日を引き継ぐ（ガチャの記念日特典の7日ルール用）', () => {
  const ms = milestonesOf({ id: 's', oshiId: 'o', kind: 'oshi-start', title: '推し始めた日', date: '2027-01-01', repeatYearly: true, dateSetAt: '2027-04-05' });
  assert.ok(ms.length > 0);
  for (const m of ms) assert.equal(m.dateSetAt, '2027-04-05');
});

test('yearly: a date set in a future year does not show up a year early', () => {
  assert.equal(formatYMD(nextOccurrence({ date: '2028-06-01', repeatYearly: true }, d(2026, 12, 22))!), '2028-06-01');
  assert.equal(formatYMD(nextOccurrence({ date: '2027-12-30', repeatYearly: true }, d(2026, 12, 22))!), '2027-12-30');
  // その年に入ってからは今まで通り
  assert.equal(formatYMD(nextOccurrence({ date: '2027-12-30', repeatYearly: true }, d(2028, 1, 5))!), '2028-12-30');
});

test('rebaseFileUris moves only the paths that fix changes', async () => {
  const { rebaseFileUris } = await import('../src/lib/backup-uris.ts');
  const json = JSON.stringify({ a: 'file:///old/Documents/photos/a.jpg', b: ['file:///old/Documents/photos/a.jpg', 'file:///ok/b.png'], c: 'https://x/y.jpg' });
  const out = JSON.parse(rebaseFileUris(json, (u) => u.replace('/old/', '/new/')));
  assert.deepEqual(out, { a: 'file:///new/Documents/photos/a.jpg', b: ['file:///new/Documents/photos/a.jpg', 'file:///ok/b.png'], c: 'https://x/y.jpg' });
  assert.equal(rebaseFileUris(json, (u) => u), json);
});
