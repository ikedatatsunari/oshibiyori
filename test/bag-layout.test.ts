import assert from 'node:assert/strict';
import { test } from 'node:test';

import { badgeFrac, gachaBagLayout } from '../src/lib/bag-layout.ts';
import { slotPoints } from '../src/lib/itabag.ts';

test('痛バ: 缶バッジがない・少ないときは一番小さい窓', () => {
  assert.equal(gachaBagLayout(0, false).size, 3);
  assert.equal(gachaBagLayout(0, true).size, 3);
  assert.equal(gachaBagLayout(9, false).size, 3);
  assert.equal(gachaBagLayout(10, false).size, 4);
});

test('痛バ: ハートは全部入る一番小さい大きさを選ぶ', () => {
  for (const n of [1, 5, 12, 20, 30]) {
    const l = gachaBagLayout(n, true);
    assert.equal(l.shape, 'heart');
    const fits = l.points.length >= n;
    if (l.size < 6) assert.ok(fits, `n=${n} size=${l.size}`);
    if (l.size > 3) assert.ok(slotPoints('heart', l.size - 1).length < n, `n=${n} は小さい窓に入るはず`);
  }
});

test('痛バ: 多すぎるときは6で止める', () => {
  assert.equal(gachaBagLayout(500, false).size, 6);
  assert.equal(gachaBagLayout(500, true).size, 6);
});

test('痛バ: 缶バッジは隣と重ならない大きさ', () => {
  for (const shape of ['square', 'round', 'heart'] as const)
    for (let size = 3; size <= 6; size++) {
      const pts = slotPoints(shape, size);
      const d = badgeFrac(shape, size);
      let min = Infinity;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
      assert.ok(d <= min * 1.0001, `${shape} ${size}: 直径 ${d.toFixed(3)} > 間隔 ${min.toFixed(3)}`);
    }
});
