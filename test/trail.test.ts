import { test } from 'node:test';
import assert from 'node:assert/strict';

import { joinTrail, TRAIL_MAX, trailLine } from '../src/lib/trail-lines.ts';

test('動作の記録: 前に開いたときの記録の後ろにつなぎ、多すぎる分は古い行から捨てる', () => {
  assert.equal(trailLine(new Date(2026, 11, 26, 9, 5, 7, 40), 'タップ'), '12/26 09:05:07.040 タップ');
  assert.deepEqual(joinTrail(null, ['b']), ['b']);
  assert.deepEqual(joinTrail('a\nb', ['c']), ['a', 'b', 'c']);
  const many = joinTrail(Array.from({ length: TRAIL_MAX }, (_, i) => `${i}`).join('\n'), ['new']);
  assert.equal(many.length, TRAIL_MAX);
  assert.equal(many[0], '1');
  assert.equal(many.at(-1), 'new');
});
