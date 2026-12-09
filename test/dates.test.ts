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
