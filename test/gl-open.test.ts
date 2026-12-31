import { test } from 'node:test';
import assert from 'node:assert/strict';

import { glOpened, holdUntilGl } from '../src/lib/gl-open.ts';

test('隠れた画面の動く絵: ふだんは少し持ってから手放し、3Dの画面へ移るときはすぐ手放す', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 10_000 });
  let drops = 0;
  const hold = () => holdUntilGl(450, () => drops++);
  hold();
  t.mock.timers.tick(449);
  assert.equal(drops, 0);
  t.mock.timers.tick(1);
  assert.equal(drops, 1);
  // 隠れたあとに3Dが開く
  hold();
  t.mock.timers.tick(20);
  glOpened();
  assert.equal(drops, 2);
  t.mock.timers.tick(1000);
  assert.equal(drops, 2);
  // 3Dが開いてから隠れる
  glOpened();
  t.mock.timers.tick(30);
  hold();
  assert.equal(drops, 3);
  // もどったら、手放さない
  t.mock.timers.tick(2000);
  hold()();
  t.mock.timers.tick(1000);
  glOpened();
  assert.equal(drops, 3);
});
