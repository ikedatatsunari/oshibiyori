import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slowWatch, startQuality, WINDOW } from '../src/lib/gl-quality.ts';

test('3Dの描き方: 古い機種だけ、はじめから軽くする', () => {
  assert.equal(startQuality('iPhone10,4'), 'low'); // iPhone 8
  assert.equal(startQuality('iPhone11,8'), 'low'); // iPhone XR
  assert.equal(startQuality('iPhone12,1'), 'high'); // iPhone 11
  assert.equal(startQuality('iPhone12,8'), 'high'); // iPhone SE（第2世代）
  assert.equal(startQuality('iPhone17,3'), 'high');
  assert.equal(startQuality(null), 'high');
  assert.equal(startQuality('arm64'), 'high');
});

const feed = (ms: number[]) => {
  const w = slowWatch();
  return ms.map(w).lastIndexOf(true) >= 0;
};

test('3Dの描き方: 遅いコマが続いたら軽くし、ときどき引っかかるだけなら変えない', () => {
  assert.equal(feed(Array(WINDOW * 3).fill(17)), false);
  assert.equal(feed(Array(WINDOW - 1).fill(60)), false);
  assert.equal(feed(Array(WINDOW).fill(60)), true);
  assert.equal(feed(Array.from({ length: 200 }, (_, i) => (i % 4 ? 17 : 90))), false);
});

test('3Dの描き方: 画面を離れていた空きは遅さに数えない', () => {
  assert.equal(feed([...Array(WINDOW - 1).fill(60), 5000, ...Array(WINDOW - 1).fill(60)]), false);
});
