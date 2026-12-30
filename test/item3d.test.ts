import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { BACK3D_IDS, fadeTable, FRAME3D_IDS, FX3D_IDS, isFrame3D, isSprite3D, movingArts, phaseTable, SPRITE3D_IDS, stepTable } from '../src/lib/item3d.ts';
import { itemArt, itemById, itemImage, ITEMS } from '../src/lib/items.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('動く3D: SSR・UR の背景・エフェクト・フレーム・スタンプ・お部屋・インテリアは、全部そろって立体', () => {
  const made = [...SPRITE3D_IDS, ...FRAME3D_IDS, ...BACK3D_IDS, ...FX3D_IDS].sort();
  const want = ITEMS.filter((i) => /^(SSR|UR)$/.test(i.rarity) && !['template', 'font', 'stage', 'widget'].includes(i.type)).map((i) => i.id).sort();
  assert.deepEqual(made, want);
  assert.equal(want.length, 32);
  assert.ok(!isSprite3D('st-star') && !isFrame3D('frame-heart') && !isSprite3D(undefined));
});

/** 表を読む（アプリの動きの部品と同じ、点と点のあいだを直線でつなぐ読み方） */
const at = (t: { at: number[]; out: number[] }, x: number) => {
  const k = Math.max(1, t.at.findIndex((v) => v >= x));
  const [a, b] = [t.at[k - 1], t.at[k]];
  return b === a ? t.out[k] : t.out[k - 1] + ((t.out[k] - t.out[k - 1]) * (x - a)) / (b - a);
};

test('動く3D: ずらして始めたくり返しは、終わりと始まりがつながり、どの瞬間も途切れない', () => {
  const rise = [[0, 0], [1, 100]] as const;
  for (const p of [0, 0.25, 0.618, 0.99])
    for (const laps of [1, 2]) {
      const t = phaseTable(p, rise, laps);
      assert.equal(t.at[0], 0);
      assert.equal(t.at.at(-1), 1);
      for (let i = 1; i < t.at.length; i++) assert.ok(t.at[i] > t.at[i - 1]);
      for (const x of [0.1, 0.37, 0.8]) assert.ok(Math.abs(at(t, x) - (((x * laps + p) % 1) * 100)) < 0.1, `${p} ${laps} ${x}`);
    }
  // 16個のハートは、いつ見ても半分以上がはっきり見えている
  const fade = [[0, 0], [0.06, 1], [0.9, 1], [1, 0]] as const;
  const all = Array.from({ length: 16 }, (_, i) => phaseTable(Math.floor(i / 2) / 8 + (i % 2) * 0.07, fade));
  for (let x = 0; x <= 1; x += 0.01) assert.ok(all.filter((t) => at(t, x) > 0.9).length >= 8, String(x));
});

test('動く3D: 背景の重ねかえは、いつもどれか1枚がすき間なく見え、最後は最初の1枚にもどる', () => {
  const t = [0, 1, 2].map((i) => fadeTable(i, 3, true));
  assert.deepEqual(t.map((x) => at(x, 0)), [1, 0, 0]);
  assert.deepEqual(t.map((x) => at(x, 1)), [1, 0, 0]);
  assert.ok(Math.abs(at(t[1], 1 / 3) - 1) < 1e-6 && Math.abs(at(t[2], 2 / 3) - 1) < 1e-6);
  // 2枚目が消えるのは、3枚目がすっかり隠したあと
  assert.ok(at(t[1], 0.66) > 0.99 && at(t[1], 0.7) < 0.01);
  // 半透明の絵は、濃さの合計がいつも1
  const s = [0, 1, 2].map((i) => fadeTable(i, 3, false));
  for (const x of [0, 0.1, 0.4, 0.77, 1]) assert.ok(Math.abs(s.reduce((n, q) => n + at(q, x), 0) - 1) < 0.01, String(x));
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

test('動く3D: たくさん飾ったら、手前から5種類だけを動かす', () => {
  const l = (ref: string) => ({ kind: 'item', ref });
  assert.deepEqual([...movingArts([l('st-gem'), l('st-crown'), l('st-gem'), { kind: 'oshi', ref: 'a', frame: 'frame-gold' }, { kind: 'goods', ref: 'st-gem' }])], ['frame-gold', 'st-gem']);
  const many = movingArts(SPRITE3D_IDS.map(l));
  assert.equal(many.size, 5);
  assert.ok(many.has(SPRITE3D_IDS.at(-1)!) && !many.has(SPRITE3D_IDS[0]));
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

test('開封のカードを写す前に、立体のアイテムの止まった絵を読み終えるのを待つ', async () => {
  const { makeStillLoads } = await import('../src/lib/item3d.ts');
  const loads = makeStillLoads();
  // 立体のアイテムがなければ待たない
  await loads.wait(10_000);
  const a = loads.begin();
  const b = loads.begin();
  assert.equal(loads.pending, 2);
  let done = false;
  const w = loads.wait(10_000).then(() => (done = true));
  a();
  a(); // 2回呼んでも1回だけ
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(done, false);
  b();
  await w;
  assert.equal(loads.pending, 0);
  // 読み終わらなくても、決めた時間で終わる
  loads.begin();
  const t0 = Date.now();
  await loads.wait(30);
  assert.ok(Date.now() - t0 >= 25);
});
