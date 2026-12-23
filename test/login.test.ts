import { test } from 'node:test';
import assert from 'node:assert/strict';

import { recordLogin } from '../src/lib/items.ts';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 9);

test('recordLogin: counts once a day and keeps the streak', () => {
  let s = recordLogin(undefined, d(2026, 12, 22)).state;
  assert.equal(recordLogin(s, d(2026, 12, 22)).counted, false);
  const r = recordLogin(s, d(2026, 12, 23));
  assert.equal(r.counted, true);
  s = r.state;
  assert.equal(s.total, 2);
  assert.equal(s.streak, 2);
});

test('recordLogin: setting the device clock back does not give another login (2026-12-23 owner decision)', () => {
  let s = recordLogin(undefined, d(2026, 12, 22)).state;
  s = recordLogin(s, d(2026, 12, 23)).state;
  const back = recordLogin(s, d(2026, 12, 22));
  assert.equal(back.counted, false);
  assert.equal(back.state, s);
  // 戻したあと、また進めても同じ日はもらえない。次の日になればもらえる
  assert.equal(recordLogin(s, d(2026, 12, 23)).counted, false);
  assert.equal(recordLogin(s, d(2026, 12, 24)).counted, true);
});
