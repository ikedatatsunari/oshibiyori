import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goodsFullNote, goodsLeft, removeGoods, saveGoods } from '../src/lib/goods.ts';
import { oshisFromSkus } from '../src/lib/plus.ts';
import { restoreProgress } from '../src/lib/restore.ts';
import type { AppData, GoodsItem } from '../src/lib/types.ts';

const item = (id: string, extra: Partial<GoodsItem> = {}): GoodsItem => ({ id, name: id, count: 1, imageUri: `file:///${id}.png`, cutout: true, oshiIds: [], createdAt: '', ...extra });
const withGoods = (n: number, extra: Partial<AppData> = {}): AppData => ({ version: 1, oshis: [], anniversaries: [], goods: Array.from({ length: n }, (_, i) => item(`g${i}`)), ...extra });
const ids = (d: AppData) => (d.goods ?? []).map((g) => g.id);

test('無料: 9個なら10個目を追加できて、10個・11個では追加だけ止まる', () => {
  assert.equal(goodsLeft({}), 10);
  assert.equal(goodsLeft(withGoods(9)), 1);
  assert.equal(ids(saveGoods(withGoods(9), item('new'))).length, 10);
  for (const n of [10, 11]) {
    const d = withGoods(n);
    assert.equal(goodsLeft(d), 0);
    assert.equal(saveGoods(d, item('new')), d);
  }
});

test('続けて保存しても10個で止まる', () => {
  let d = withGoods(0);
  for (let i = 0; i < 15; i++) d = saveGoods(d, item(`n${i}`));
  assert.equal(ids(d).length, 10);
});

test('同じグッズの個数や、推しの違いでは数が変わらない（推し全員の合計で10個）', () => {
  const d = withGoods(9);
  d.goods = d.goods!.map((g, i) => ({ ...g, count: 50, oshiIds: [i % 2 ? 'a' : 'b'] }));
  assert.equal(goodsLeft(d), 1);
});

test('ガチャの景品は数えない', () => {
  assert.equal(goodsLeft(withGoods(3, { gacha: { owned: { 'badge-gold': 40 } } as unknown as AppData['gacha'] })), 7);
});

test('10個のときに1個削除すると、また1個追加できる', () => {
  const d = removeGoods(withGoods(10), 'g4');
  assert.equal(goodsLeft(d), 1);
  const added = saveGoods(d, item('new'));
  assert.equal(ids(added)[0], 'new');
  assert.equal(goodsLeft(added), 0);
});

test('12個登録済みの人: 全部残り、直せる。10個を下回るまで削除すると追加できる', () => {
  let d = withGoods(12);
  const edited = saveGoods(d, item('g3', { name: '直した名前', count: 5 }));
  assert.deepEqual(ids(edited), ids(d));
  assert.equal(edited.goods![3].name, '直した名前');
  d = removeGoods(removeGoods(d, 'g0'), 'g1');
  assert.equal(goodsLeft(d), 0);
  assert.equal(goodsLeft(removeGoods(d, 'g2')), 1);
});

test('案内: 10個なら「削除すると」、12個なら「3個削除すると」また追加できる', () => {
  assert.match(goodsFullNote(10), /^登録済みのグッズを削除すると/);
  assert.match(goodsFullNote(12), /いま12個なので、3個削除すると/);
});

test('削除したグッズは、ボード・痛バ・譲の一覧からも外れる。ほかのグッズはそのまま', () => {
  const d = removeGoods(
    withGoods(2, {
      goodsBoard: [{ key: 'k', kind: 'goods', ref: 'g0', x: 0, y: 0, s: 1, r: 0 }, { key: 'l', kind: 'goods', ref: 'g1', x: 0, y: 0, s: 1, r: 0 }],
      itabag: { slots: ['g0', 'g1', 'g0', null] } as unknown as AppData['itabag'],
      trade: { give: [{ id: 'g0' }, { id: 'g1' }] } as unknown as AppData['trade'],
    }),
    'g0',
  );
  assert.deepEqual(ids(d), ['g1']);
  assert.deepEqual(d.goodsBoard!.map((l) => l.ref), ['g1']);
  assert.deepEqual(d.itabag!.slots, [null, 'g1', null, null]);
  assert.deepEqual(d.trade!.give.map((x) => x.id), ['g1']);
});

test('Plus はどのプランでも上限なし。始まると追加でき、終わると登録済みは残って追加だけ止まる', () => {
  for (const sku of ['oshi10', 'oshi20', 'oshi30']) {
    const oshis = oshisFromSkus([`jp.oshikinenbi.app.plus.${sku}`]);
    let d = { ...withGoods(10), plus: !!oshis, plusOshis: oshis };
    assert.equal(goodsLeft(d), Infinity);
    for (let i = 0; i < 40; i++) d = saveGoods(d, item(`p${i}`));
    assert.equal(ids(d).length, 50);

    const ended = { ...d, plus: false, plusOshis: undefined };
    assert.equal(goodsLeft(ended), 0);
    assert.equal(saveGoods(ended, item('new')), ended);
    assert.equal(ids(ended).length, 50);
    assert.equal(saveGoods(ended, item('p0', { name: '直した' })).goods!.find((g) => g.id === 'p0')!.name, '直した');
  }
});

test('ダイヤの購入や推し活パスでは、グッズの上限は変わらない', () => {
  const oshis = oshisFromSkus(['jp.oshikinenbi.app.dia.6', 'jp.oshikinenbi.app.pass30']);
  assert.equal(goodsLeft({ ...withGoods(10), plus: !!oshis }), 0);
});

test('復元: バックアップの15個は全部戻る。Plus かどうかはこの端末の状態で決まる', () => {
  // settings.tsx の復元と同じ重ね方
  const restore = (device: AppData, backup: AppData): AppData => ({ ...backup, plus: device.plus, plusOshis: device.plusOshis, ...restoreProgress(device, backup, '2026-12-26', 'ryusei') });
  const backup = withGoods(15, { plus: true, plusOshis: 30 });
  const free = restore(withGoods(2), backup);
  assert.equal(ids(free).length, 15);
  assert.equal(goodsLeft(free), 0);
  const plus = restore(withGoods(2, { plus: true, plusOshis: 10 }), backup);
  assert.equal(goodsLeft(plus), Infinity);
});
