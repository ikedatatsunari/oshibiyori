import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trialLabel, yearlyDeal } from '../src/lib/plus.ts';

test('無料体験の長さ: App Store のお試しオファーから作る', () => {
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'day', value: 7 }, periodCount: 1 }), '7日間');
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'week', value: 1 }, periodCount: 1 }), '7日間');
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'week', value: 1 }, periodCount: 2 }), '14日間');
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'month', value: 1 } }), '1か月間');
});

test('無料体験でないオファー・オファーなしは null（「無料で試す」を出さない）', () => {
  assert.equal(trialLabel(undefined), null);
  assert.equal(trialLabel(null), null);
  assert.equal(trialLabel({ paymentMode: 'pay-as-you-go', period: { unit: 'month', value: 1 } }), null);
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: null }), null);
  assert.equal(trialLabel({ paymentMode: 'free-trial', period: { unit: 'unknown', value: 1 } }), null);
});

test('年額プランの月あたりとおトク: 月300円・年2,400円なら月200円・4か月分（12×300=3,600円との差1,200円）', () => {
  assert.deepEqual(yearlyDeal(300, 2400), { perMonth: 200, savedMonths: 4 });
});

test('年額プランの表示: 値段が取れない・おトクがないとき', () => {
  assert.equal(yearlyDeal(300, undefined), null);
  assert.equal(yearlyDeal(300, 0), null);
  assert.deepEqual(yearlyDeal(undefined, 2400), { perMonth: 200, savedMonths: 0 });
  assert.deepEqual(yearlyDeal(300, 3600), { perMonth: 300, savedMonths: 0 });
  assert.deepEqual(yearlyDeal(400, 3000), { perMonth: 250, savedMonths: 4 });
});
