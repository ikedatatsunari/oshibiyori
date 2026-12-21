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

test('引っ越し: 選んだ推しを、あと追加できる人数まで上から残す', async () => {
  const { capIncluded } = await import('../src/lib/oshi-limit.ts');
  assert.deepEqual(capIncluded([true, true, true, true], 2), [true, true, false, false]);
  assert.deepEqual(capIncluded([false, true, true, true], 2), [false, true, true, false]);
  assert.deepEqual(capIncluded([true, true], 0), [false, false]);
  assert.deepEqual(capIncluded([true, true, true], Infinity), [true, true, true]);
  assert.deepEqual(capIncluded([true, false], -1), [false, false]);
});

test('引っ越し: 無料で推し1人なら、取り込めるのはあと1人（既存の推しは減らさない）', async () => {
  const { capIncluded, oshisLeft } = await import('../src/lib/oshi-limit.ts');
  const room = oshisLeft([{ id: 'ryusei' }, { id: 'a' }], false, 'ryusei');
  assert.equal(room, 1);
  assert.deepEqual(capIncluded([true, true, true], room), [true, false, false]);
  const over = oshisLeft([{ id: 'a' }, { id: 'b' }, { id: 'c' }], false, 'ryusei');
  assert.equal(over, 0);
});
