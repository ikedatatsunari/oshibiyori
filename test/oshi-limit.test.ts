import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAddOshi, capIncluded, countedOshis, oshisLeft } from '../src/lib/oshi-limit.ts';
import { FREE_OSHIS, PLUS_EXTRAS, PLUS_FEATURES, PLUS_ON_SALE } from '../src/lib/plus.ts';

const SAMPLE = 'ryusei';
const list = (...ids: string[]) => ids.map((id) => ({ id }));
const many = (n: number) => list(...Array.from({ length: n }, (_, i) => `o${i}`));

test('無料で登録できる推しは2人', () => {
  assert.equal(FREE_OSHIS, 2);
});

test('サンプル推し（公式キャラ）は数に入れない', () => {
  assert.equal(countedOshis(list(SAMPLE, 'a'), SAMPLE), 1);
  assert.equal(countedOshis(list(SAMPLE), SAMPLE), 0);
  assert.equal(countedOshis(list('a', 'b', 'c'), SAMPLE), 3);
});

test('無料版: 0人・1人なら追加できて、2人で止まる', () => {
  assert.equal(canAddOshi(list(SAMPLE), undefined, SAMPLE), true);
  assert.equal(canAddOshi(list(SAMPLE, 'a'), undefined, SAMPLE), true);
  assert.equal(canAddOshi(list(SAMPLE, 'a', 'b'), undefined, SAMPLE), false);
  assert.equal(oshisLeft(list(SAMPLE, 'a'), undefined, SAMPLE), 1);
  assert.equal(oshisLeft(list('a', 'b'), null, SAMPLE), 0);
});

test('上限より多く登録済み: データはそのまま、追加だけ止まる（残りは0、マイナスにしない）', () => {
  assert.equal(countedOshis(list(SAMPLE, 'a', 'b', 'c', 'd'), SAMPLE), 4);
  assert.equal(canAddOshi(list(SAMPLE, 'a', 'b', 'c', 'd'), undefined, SAMPLE), false);
  assert.equal(oshisLeft(list(SAMPLE, 'a', 'b', 'c', 'd'), undefined, SAMPLE), 0);
  // 20人プランから5人プランに下げた人
  assert.equal(canAddOshi(many(18), 5, SAMPLE), false);
  assert.equal(oshisLeft(many(18), 5, SAMPLE), 0);
});

test('Plus のプランごとの上限: 5人・10人・20人', () => {
  assert.equal(canAddOshi(many(4), 5, SAMPLE), true);
  assert.equal(canAddOshi(many(5), 5, SAMPLE), false);
  assert.equal(canAddOshi(many(9), 10, SAMPLE), true);
  assert.equal(canAddOshi(many(10), 10, SAMPLE), false);
  assert.equal(canAddOshi(many(19), 20, SAMPLE), true);
  assert.equal(canAddOshi(many(20), 20, SAMPLE), false);
  // 同梱の龍青は数えないので、20人プランなら龍青と合わせて21人並ぶ
  assert.equal(canAddOshi([{ id: SAMPLE }, ...many(19)], 20, SAMPLE), true);
  assert.equal(oshisLeft(many(3), 10, SAMPLE), 7);
});

test('Plus の特典は推しの登録数とグッズ50個（痛バ配置・遠征・割り勘は入れない）', () => {
  const text = PLUS_FEATURES.map((f) => f.title + f.body).join('\n');
  assert.equal(PLUS_FEATURES.length, 2);
  assert.doesNotMatch(text, /痛バ|遠征|割り勘|無制限/);
  assert.match(text, /5人・10人・20人/);
  assert.match(text, /グッズを50個まで登録/);
  assert.doesNotMatch(text, /上限なし|30人/);
  assert.match(text, /無料版は10個まで/);
  assert.equal(PLUS_EXTRAS, false);
});

test('Plus は販売中', () => {
  assert.equal(PLUS_ON_SALE, true);
});

test('引っ越し: 選んだ推しを、あと追加できる人数まで上から残す', () => {
  assert.deepEqual(capIncluded([true, true, true, true], 2), [true, true, false, false]);
  assert.deepEqual(capIncluded([false, true, true, true], 2), [false, true, true, false]);
  assert.deepEqual(capIncluded([true, true], 0), [false, false]);
  assert.deepEqual(capIncluded([true, false], -1), [false, false]);
});

test('引っ越し: 無料で推し1人なら、取り込めるのはあと1人。10人プランで3人ならあと7人', () => {
  const room = oshisLeft([{ id: 'ryusei' }, { id: 'a' }], undefined, 'ryusei');
  assert.equal(room, 1);
  assert.deepEqual(capIncluded([true, true, true], room), [true, false, false]);
  assert.equal(oshisLeft(many(3), 10, SAMPLE), 7);
  assert.deepEqual(capIncluded(Array(9).fill(true), 7).filter(Boolean).length, 7);
});
