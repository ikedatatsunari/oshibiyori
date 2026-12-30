import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLUS_GOODS, PLUS_MAX_OSHIS, PLUS_SKUS, PLUS_TIERS, oshiLimit, oshisFromSkus, tierOshis, trialLabel } from '../src/lib/plus.ts';

test('Plus のプランは月額の3段階（5人・10人・20人）、無制限はない。グッズはどのプランでも50個', () => {
  assert.deepEqual(PLUS_TIERS.map((t) => t.oshis), [5, 10, 20]);
  assert.deepEqual(PLUS_TIERS.map((t) => t.yen), [160, 300, 480]);
  assert.equal(PLUS_MAX_OSHIS, 20);
  assert.equal(PLUS_GOODS, 50);
  assert.equal(new Set(PLUS_SKUS).size, 3);
  for (const t of PLUS_TIERS) assert.equal(t.sku, `jp.oshikinenbi.app.plus.oshi${t.oshis}`);
});

test('商品IDからプランの人数。使わなくなった30人のIDは Plus として扱わない', () => {
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi5'), 5);
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi10'), 10);
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi20'), 20);
  assert.equal(tierOshis('jp.oshikinenbi.app.plus.oshi30'), undefined);
  assert.equal(tierOshis('jp.oshikinenbi.app.dia.1'), undefined);
});

test('有効な購読が2つ見えても、大きいほうのプランを使う。Plus でない商品は無視', () => {
  assert.equal(oshisFromSkus([]), undefined);
  assert.equal(oshisFromSkus(['jp.oshikinenbi.app.dia.1']), undefined);
  assert.equal(oshisFromSkus(['jp.oshikinenbi.app.plus.oshi5', 'jp.oshikinenbi.app.plus.oshi20']), 20);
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

test('プランの変更の案内: 下げたときは「次の更新日から」、上げた・新しく入ったときはすぐ', async () => {
  const { planChangeMessage } = await import('../src/lib/plus.ts');
  assert.match(planChangeMessage(5, 20), /^次の更新日から推し5人のプランに変わります。それまでは今のプラン（推し20人まで）のまま/);
  assert.match(planChangeMessage(10, 20), /次の更新日から推し10人/);
  assert.doesNotMatch(planChangeMessage(5, 20), /登録できるようになりました/);
  assert.match(planChangeMessage(20, 5), /推しを20人まで登録できるようになりました/);
  // グッズの上限が外れるのは、無料版から入ったときだけ
  assert.match(planChangeMessage(5, undefined), /推しを5人まで、グッズを50個まで登録できるようになりました/);
  assert.match(planChangeMessage(10, null), /推しを10人まで、グッズを50個まで登録できるようになりました/);
  assert.doesNotMatch(planChangeMessage(20, 5), /グッズ/);
  assert.match(planChangeMessage(20, 20), /ご利用中/);
});

test('アプリに戻ったときの確かめ直し: 期限が切れて有効な購読がなくなれば無料の上限に戻る', async () => {
  const { oshisFromSkus, oshiLimit } = await import('../src/lib/plus.ts');
  // 開いたまま20人プランが切れた → 確かめ直しで有効な購読なし
  assert.equal(oshiLimit(oshisFromSkus([])), 2);
  // 20人から10人に下げて、更新日を過ぎた
  assert.equal(oshiLimit(oshisFromSkus(['jp.oshikinenbi.app.plus.oshi10'])), 10);
});
