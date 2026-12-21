import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAddOshi, countedOshis, oshisLeft } from '../src/lib/oshi-limit.ts';
import { FREE_OSHIS, PLUS_FEATURES } from '../src/lib/plus.ts';

const SAMPLE = 'ryusei';
const list = (...ids: string[]) => ids.map((id) => ({ id }));

test('無料で登録できる推しは2人', () => {
  assert.equal(FREE_OSHIS, 2);
});

test('サンプル推し（公式キャラ）は数に入れない', () => {
  assert.equal(countedOshis(list(SAMPLE, 'a'), SAMPLE), 1);
  assert.equal(countedOshis(list(SAMPLE), SAMPLE), 0);
  assert.equal(countedOshis(list('a', 'b', 'c'), SAMPLE), 3);
});

test('無料版: 0人・1人なら追加できて、2人で止まる', () => {
  assert.equal(canAddOshi(list(SAMPLE), false, SAMPLE), true);
  assert.equal(canAddOshi(list(SAMPLE, 'a'), false, SAMPLE), true);
  assert.equal(canAddOshi(list(SAMPLE, 'a', 'b'), false, SAMPLE), false);
  assert.equal(canAddOshi(list('a', 'b'), undefined, SAMPLE), false);
  assert.equal(oshisLeft(list(SAMPLE, 'a'), false, SAMPLE), 1);
  assert.equal(oshisLeft(list('a', 'b'), false, SAMPLE), 0);
});

test('上限より多く登録済みの無料ユーザー: データはそのまま、追加だけ止まる（残りは0、マイナスにしない）', () => {
  const many = list(SAMPLE, 'a', 'b', 'c', 'd');
  assert.equal(countedOshis(many, SAMPLE), 4);
  assert.equal(canAddOshi(many, false, SAMPLE), false);
  assert.equal(oshisLeft(many, false, SAMPLE), 0);
});

test('Plus は何人でも追加できる', () => {
  const many = list(...Array.from({ length: 50 }, (_, i) => `o${i}`));
  assert.equal(canAddOshi(many, true, SAMPLE), true);
  assert.equal(oshisLeft(many, true, SAMPLE), Infinity);
});

test('Plus の特典に痛バ配置は入れず、推しの無制限登録を入れる', () => {
  const titles = PLUS_FEATURES.map((f) => f.title + f.body).join('\n');
  assert.doesNotMatch(titles, /痛バ/);
  assert.match(titles, /推しを無制限に登録/);
});

test('Plus は販売中', async () => {
  const { PLUS_ON_SALE } = await import('../src/lib/plus.ts');
  assert.equal(PLUS_ON_SALE, true);
});

test('Plus の特典は推しの登録上限の解除だけ（遠征・割り勘は出さない）', async () => {
  const { PLUS_FEATURES: list, PLUS_EXTRAS } = await import('../src/lib/plus.ts');
  assert.equal(list.length, 1);
  assert.equal(list[0].title, '推しを無制限に登録');
  assert.equal(PLUS_EXTRAS, false);
});
