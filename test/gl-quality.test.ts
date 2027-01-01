import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easeBy, framePacer, slowWatch, startQuality, WINDOW } from '../src/lib/gl-quality.ts';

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

/** 画面の書きかえ（hz 回/秒、時刻は最大で10ミリ秒ほどゆれる）のうち、描いた時の番号（間隔が分かってから） */
const drawn = (hz: number, fps: number, frames = 400) => {
  const due = framePacer();
  return Array.from({ length: frames }, (_, i) => i).filter((i) => due((i * 1000) / hz + (i % 3) * 3 + Math.sin(i * 7.3) * 2, fps)).filter((i) => i > 100);
};
const gaps = (at: number[]) => [...new Set(at.slice(1).map((x, i) => x - at[i]))];

test('3Dの描く回数: 触っている間は毎回、触っていない間はいつも同じ間隔で描く', () => {
  assert.deepEqual(gaps(drawn(60, 60)), [1]);
  assert.deepEqual(gaps(drawn(60, 30)), [2]);
  assert.deepEqual(gaps(drawn(60, 20)), [3]);
  assert.deepEqual(gaps(drawn(60, 12)), [5]);
  // 120回/秒の画面でも、描くのは60回まで
  assert.deepEqual(gaps(drawn(120, 60)), [2]);
  assert.deepEqual(gaps(drawn(120, 30)), [4]);
});

test('3Dの描く回数: 触ったらすぐ毎回描き、長く空いたあとにまとめて描かない', () => {
  const due = framePacer();
  assert.equal(due(0, 12), true);
  assert.equal(due(17, 12), false);
  assert.equal(due(33, 60), true);
  assert.equal(due(50, 60), true);
  assert.equal(due(5000, 30), true);
  assert.equal(due(5017, 30), false);
});

test('3Dのカメラ: 描く回数が違っても、同じ時間で同じだけ近づく', () => {
  const left = (fps: number) => (1 - easeBy(0.15, 1 / fps)) ** (fps / 2);
  for (const fps of [20, 30, 120]) assert.ok(Math.abs(left(fps) - left(60)) < 1e-9);
  assert.ok(Math.abs(easeBy(0.15, 1 / 60) - 0.15) < 1e-9);
});
