import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { FRAME3D_IDS, isFrame3D, isSprite3D, SPRITE3D_IDS, stepTable } from '../src/lib/item3d.ts';
import { itemArt, itemById, itemImage } from '../src/lib/items.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('動く3D: 3Dにした物は、どれも SSR か UR の実在するアイテム', () => {
  for (const id of [...SPRITE3D_IDS, ...FRAME3D_IDS]) {
    const i = itemById(id);
    assert.ok(i, id);
    assert.match(i.rarity, /^(SSR|UR)$/, id);
  }
  assert.ok(!isSprite3D('st-star') && !isFrame3D('frame-heart') && !isSprite3D(undefined));
});

test('動く3D: 絵の名前は、3Dの物だけアイテムの id になり、ほかは今までどおり', () => {
  assert.equal(itemArt('st-gem'), 'st-gem');
  assert.equal(itemArt('st-crown'), 'crown');
  assert.equal(itemImage(itemById('fx-snow')!), 'snowflake');
  assert.equal(itemArt('ない物'), undefined);
});

test('動く3D: コマ送りの表は、全部のコマを1回ずつ通り、最初は止まった絵と同じコマ', () => {
  const t = stepTable({ frames: 24, cols: 6, secs: 3 }, 100);
  assert.deepEqual([t.x[0], t.y[0], t.at[0], t.at.at(-1)], [0, 0, 0, 1]);
  assert.equal(new Set(t.x.map((x, i) => `${x},${t.y[i]}`)).size, 24);
  // 位置は段々に変わる（1コマの間は動かない）。時刻は必ず前へ進む
  for (let i = 0; i < 48; i += 2) assert.deepEqual([t.x[i], t.y[i]], [t.x[i + 1], t.y[i + 1]]);
  for (let i = 1; i < 48; i++) assert.ok(t.at[i] > t.at[i - 1]);
  assert.deepEqual([Math.min(...t.x), Math.min(...t.y)], [-500, -300]);
  // ずらして始めても、同じコマを1周する
  const u = stepTable({ frames: 24, cols: 6, secs: 3 }, 100, 0.5);
  assert.deepEqual([u.x[0], u.y[0]], [0, -200]);
  assert.equal(new Set(u.x.map((x, i) => `${x},${u.y[i]}`)).size, 24);
});

test('動く3D: 使う絵はすべてあり、出所の記録に載っている', () => {
  const src = read('src/components/item3d-assets.ts');
  const files = [...src.matchAll(/assets\/item3d\/([\w.-]+)/g)].map((m) => m[1]);
  assert.ok(files.length > 10);
  for (const f of files) assert.ok(existsSync(new URL(`../assets/item3d/${f}`, import.meta.url)), f);
  // iPhoneの3D（expo-gl）に渡す絵は PNG
  for (const m of src.matchAll(/src: require\('[^']+\/([\w.-]+)'\)/g)) assert.match(m[1], /\.png$/);
  assert.match(read('assets/CREDITS.md'), /assets\/item3d/);
});

test('動く3D: 動かすのは Live3D の中だけ。見えないとき・視差効果を減らすとき・古い機種では止める', () => {
  const src = read('src/components/item3d.tsx');
  assert.match(src, /createContext\(false\)/);
  assert.match(src, /on && visible && !reduce && startQuality\(modelId\) === 'high'/);
});
