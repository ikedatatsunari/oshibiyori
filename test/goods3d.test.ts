import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ALL_ITEMS } from '../src/lib/gacha/catalog.ts';
import { fitGoods, GOODS_VIEW, goodsArtId, goodsShape } from '../src/lib/goods3d.ts';

const table = readFileSync(new URL('../src/components/goods3d-assets.ts', import.meta.url), 'utf8');
const row = (id: string) => table.split('\n').find((l) => l.startsWith(`  '${id}': {`)) ?? '';
const files = (l: string) => [...l.matchAll(/(\w+): require\('\.\.\/\.\.\/(assets\/goods3d\/[^']+)'\)/g)].map((m) => ({ key: m[1], path: m[2] }));
const magic = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url)).subarray(0, 12).toString('latin1');

test('推しのグッズ30種に、1つずつ別の立体の絵がある', () => {
  const ids = ALL_ITEMS.map(goodsArtId);
  assert.equal(ids.length, 30);
  assert.equal(new Set(ids).size, 30);
  for (const id of ids) {
    const f = files(row(id));
    assert.ok(f.some((x) => x.key === 'still') && f.some((x) => x.key === 'loop') && f.some((x) => x.key === 'over3d'), id);
    for (const x of f) assert.ok(existsSync(new URL(`../${x.path}`, import.meta.url)), x.path);
  }
});

test('3Dで使う絵は PNG（iPhoneの3Dは WebP を読めない）', () => {
  for (const { key, path } of files(table)) {
    if (key.endsWith('3d')) assert.ok(magic(path).slice(1, 4) === 'PNG', path);
    else assert.ok(magic(path).endsWith('WEBP'), path);
  }
});

test('カードには写真の後ろの絵がある（ショップの色違いは借りる）', () => {
  for (const it of ALL_ITEMS.filter((i) => i.type === 'frame' || i.type === 'bday' || i.type === 'sticker')) {
    const id = goodsArtId(it);
    const from = goodsShape(id).backOf ?? id;
    assert.match(row(from), /back: \{/, id);
    assert.match(row(from), /back3d: /, id);
  }
});

test('絵の見えている範囲が、枠からはみ出さずいっぱいに入る', () => {
  const box = [-0.5, -0.7, 0.5, 0.6];
  const f = fitGoods(box, 100, 140);
  assert.equal(f.unit, 100);
  // 左右のまん中・上下のまん中にそろう
  assert.ok(Math.abs(f.left + (GOODS_VIEW.w / 2 + box[0]) * f.unit) < 1e-9);
  assert.ok(Math.abs(f.top + (GOODS_VIEW.h / 2 - box[3]) * f.unit - 5) < 1e-9);
  // 台に立てるときは下にそろう
  const s = fitGoods(box, 100, 140, true);
  assert.ok(Math.abs(s.top + (GOODS_VIEW.h / 2 - box[1]) * s.unit - 140) < 1e-9);
});
