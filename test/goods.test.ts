import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardLayers, goodsFullNote, goodsLeft, removeGoods, saveBoard, saveGoods } from '../src/lib/goods.ts';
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

test('削除したグッズは、マイホームの部屋（3D・2D）からも外れる。推しや小物、同じIDのほかの種類は残る', () => {
  const d = removeGoods(
    withGoods(2, {
      home: {
        oshiIds: [],
        props: [],
        layers: [{ key: 'a', kind: 'goods', ref: 'g0', x: 0, y: 0, s: 1, r: 0 }, { key: 'b', kind: 'item', ref: 'g0', x: 0, y: 0, s: 1, r: 0 }],
        room3d: { wall: '#fff', floor: 'wood', slots: { 'shelf-0-0': { kind: 'goods', ref: 'g0' }, 'shelf-0-1': { kind: 'goods', ref: 'g1' }, 'floor-c': { kind: 'oshi', ref: 'o' } } },
      },
    }),
    'g0',
  );
  assert.deepEqual(d.home!.layers!.map((l) => l.key), ['b']);
  assert.deepEqual(Object.keys(d.home!.room3d!.slots), ['shelf-0-1', 'floor-c']);
  assert.equal(JSON.stringify(removeGoods(withGoods(1), 'g0')).includes('g0'), false);
});

const refs = (d: AppData) => boardLayers(d).map((l) => l.ref);
const off = (d: AppData, ref: string) => saveBoard(d, boardLayers(d).filter((l) => l.ref !== ref));

test('ボード: 前の版のデータは、まだ置いていないグッズが今までと同じ場所に並ぶ', () => {
  const d = withGoods(3, { goodsBoard: [{ key: 'k', kind: 'goods', ref: 'g1', x: 0.4, y: 0.7, s: 2, r: 9 }] });
  const b = boardLayers(d);
  assert.deepEqual(b.map((l) => l.ref), ['g1', 'g0', 'g2']);
  assert.deepEqual([b[0].x, b[0].y, b[0].s, b[0].r], [0.4, 0.7, 2, 9]);
  assert.deepEqual([b[1].x, b[1].y, b[1].r], [0.5, 0.16, 0]);
  // 描き直しても同じ key（選択が切れない）
  assert.deepEqual(boardLayers(d), b);
  assert.equal(new Set(b.map((l) => l.key)).size, 3);
});

test('ボードから外す: グッズは消えず、勝手に並び直さない。また置くと戻り、もう一度外せる', () => {
  let d = off(withGoods(3), 'g1');
  assert.deepEqual(ids(d), ['g0', 'g1', 'g2']);
  assert.deepEqual(refs(d), ['g0', 'g2']);
  // 保存と読み直し、ほかの飾りの移動、新しいグッズの追加でも戻ってこない
  d = JSON.parse(JSON.stringify(d));
  d = saveBoard(d, boardLayers(d).map((l) => ({ ...l, x: 0.1 })));
  d = saveGoods(d, item('new'));
  assert.deepEqual(refs(d), ['g0', 'g2', 'new']);
  d = saveBoard(d, [...boardLayers(d), { key: 'again', kind: 'goods', ref: 'g1', x: 0.5, y: 0.5, s: 1, r: 0 }]);
  assert.deepEqual(d.goodsOff, []);
  assert.deepEqual(refs(d), ['g0', 'g2', 'new', 'g1']);
  assert.deepEqual(refs(off(d, 'g1')), ['g0', 'g2', 'new']);
});

test('ボードから全部外しても、並び直さない。外したグッズを消すと、外した記録も消える', () => {
  let d = saveBoard(withGoods(2), []);
  assert.deepEqual(boardLayers(d), []);
  d = removeGoods(d, 'g0');
  assert.deepEqual(d.goodsOff, ['g1']);
});

test('Plus はどのプランでも50個まで。始まると追加でき、51個目は足さない。終わると登録済みは残って追加だけ止まる', () => {
  for (const sku of ['oshi5', 'oshi10', 'oshi20']) {
    const oshis = oshisFromSkus([`jp.oshikinenbi.app.plus.${sku}`]);
    let d = { ...withGoods(10), plus: !!oshis, plusOshis: oshis };
    assert.equal(goodsLeft(d), 40);
    for (let i = 0; i < 45; i++) d = saveGoods(d, item(`p${i}`));
    assert.equal(ids(d).length, 50);
    assert.equal(goodsLeft(d), 0);
    assert.equal(saveGoods(d, item('over')), d);
    assert.equal(saveGoods(d, item('p0', { name: '50個でも直せる' })).goods!.find((g) => g.id === 'p0')!.name, '50個でも直せる');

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
  const backup = withGoods(15, { plus: true, plusOshis: 20 });
  const free = restore(withGoods(2), backup);
  assert.equal(ids(free).length, 15);
  assert.equal(goodsLeft(free), 0);
  const plus = restore(withGoods(2, { plus: true, plusOshis: 10 }), backup);
  assert.equal(goodsLeft(plus), 35);
  // 60個入ったバックアップ（以前の上限なしの版など）も全部戻り、Plus でも追加だけ止まる
  const big = restore(withGoods(2, { plus: true, plusOshis: 5 }), withGoods(60));
  assert.equal(ids(big).length, 60);
  assert.equal(goodsLeft(big), 0);
});

test('上限の文: 無料は「無料で10個まで」、Plus は「50個まで」と自然な文になる', async () => {
  const { goodsFullTitle, goodsLimitLabel, goodsFullNote } = await import('../src/lib/goods.ts');
  assert.equal(goodsFullTitle({ plus: false }), 'グッズの登録は無料で10個までです');
  assert.equal(goodsFullTitle({ plus: true }), 'グッズの登録は50個までです');
  assert.equal(goodsLimitLabel({ plus: false }), '無料版は10個まで');
  assert.equal(goodsLimitLabel({ plus: true }), 'Plus は50個まで');
  assert.equal(goodsFullNote(50, 10), 'いま50個なので、41個削除するとまた追加できます。');
  assert.equal(goodsFullNote(50, 50), '登録済みのグッズを削除すると、また追加できます。');
});

test('ボード: 15個までは今までどおり3列。50個でも自動で並べた位置が重ならず、ボードの中に収まる', async () => {
  const { boardGrid } = await import('../src/lib/goods.ts');
  const g15 = boardGrid(15);
  assert.deepEqual(g15(0), { x: 0.2, y: 0.16, s: 0.95 });
  assert.deepEqual(g15(4), { x: 0.5, y: 0.16 + 0.2, s: 0.95 });
  for (const total of [16, 24, 25, 50]) {
    const g = boardGrid(total);
    const pts = Array.from({ length: total }, (_, n) => g(n));
    const key = new Set(pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`));
    assert.equal(key.size, total, `${total}個で同じ位置がある`);
    for (const p of pts) {
      assert.ok(p.x > 0 && p.x < 1 && p.y >= 0.16 && p.y < 0.97, `${total}個: ${JSON.stringify(p)}`);
      assert.ok(p.s > 0.3 && p.s <= 0.95);
    }
  }
});
