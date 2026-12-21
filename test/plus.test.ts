import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLUS_MAX_OSHIS, PLUS_SKUS, PLUS_TIERS, oshiLimit, oshisFromSkus, tierOshis, trialLabel } from '../src/lib/plus.ts';

test('Plus のプランは月額の3段階（10人・20人・30人）、無制限はない', () => {
  assert.deepEqual(PLUS_TIERS.map((t) => t.oshis), [10, 20, 30]);
  assert.deepEqual(PLUS_TIERS.map((t) => t.yen), [160, 300, 480]);
  assert.equal(PLUS_MAX_OSHIS, 30);
  assert.equal(new Set(PLUS_SKUS).size, 3);
  for (const sku of PLUS_SKUS) assert.match(sku, /^jp\.oshikinenbi\.app\.plus\.oshi(10|20|30)$/);
});

test('商品IDからプランの人数', () => {
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi10'), 10);
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi30'), 30);
  assert.equal(tierOshis('jp.oshikinenbi.app.dia.1'), undefined);
});

test('有効な購読が2つ見えても、大きいほうのプランを使う。Plus でない商品は無視', () => {
  assert.equal(oshisFromSkus([]), undefined);
  assert.equal(oshisFromSkus(['jp.oshikinenbi.app.dia.1']), undefined);
  assert.equal(oshisFromSkus(['jp.oshikinenbi.app.plus.oshi10', 'jp.oshikinenbi.app.plus.oshi30']), 30);
  assert.equal(oshisFromSkus(['jp.oshikinenbi.app.plus.oshi20', 'jp.oshikinenbi.app.dia.2']), 20);
});

test('上限: 無料は2人、Plus はプランの人数', () => {
  assert.equal(oshiLimit(undefined), 2);
  assert.equal(oshiLimit(null), 2);
  assert.equal(oshiLimit(0), 2);
  assert.equal(oshiLimit(10), 10);
  assert.equal(oshiLimit(30), 30);
});

test('無料体験の長さ: App Store のお試しオファーから作る', () => {
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'day', value: 7 }, periodCount: 1 }), '7日間');
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'week', value: 1 }, periodCount: 2 }), '14日間');
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'month', value: 1 } }), '1か月間');
});

test('無料体験でないオファー・オファーなしは null（「無料で試す」を出さない）', () => {
  assert.equal(trialLabel(undefined), null);
  assert.equal(trialLabel({ paymentMode: 'pay-as-you-go', period: { unit: 'month', value: 1 } }), null);
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: null }), null);
});
