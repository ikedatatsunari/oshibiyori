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
