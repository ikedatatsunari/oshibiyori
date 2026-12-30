import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { equip, equipState, homeThemeOf, unequip } from '../src/lib/equip.ts';
import { DECO_ITEMS, gachaItemById, seriesById, seriesPool, typeLabel } from '../src/lib/gacha/catalog.ts';
import { newGachaState, oddsTable } from '../src/lib/gacha/engine.ts';
import { ITEMS } from '../src/lib/items.ts';
import { isStage, STAGE_IDS } from '../src/lib/stages.ts';
import type { AppData, Oshi } from '../src/lib/types.ts';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const stages = ITEMS.filter((i) => i.type === 'stage');
const oshi = { id: 'a', name: '推しa', colors: ['#FF5C9A'], createdAt: '' } as Oshi;
const user = (over: Partial<AppData> = {}): AppData => ({
  version: 1,
  oshis: [oshi],
  anniversaries: [],
  gacha: { ...newGachaState(), owned: Object.fromEntries(STAGE_IDS.map((id) => [id, 1])) },
  ...over,
});

test('ステージ: 10種とも SSR か UR で、きせかえのガチャから出る。レア度ごとの確率は変わらない', () => {
  assert.deepEqual(stages.map((i) => i.id).sort(), [...STAGE_IDS].sort());
  assert.equal(stages.length, 10);
  assert.ok(stages.every((i) => i.rarity === 'SSR' || i.rarity === 'UR'));
  const pool = seriesPool(seriesById('deco')!);
  for (const id of STAGE_IDS) assert.ok(pool.some((i) => i.id === id), id);
  const odds = oddsTable(pool);
  assert.deepEqual(odds.map((x) => Math.round(x.rate * 1e6) / 1e6), [55, 30, 12, 3]);
  assert.ok(odds.flatMap((x) => x.items).filter((x) => isStage(x.item.id)).every((x) => x.rate > 0));
  assert.match(seriesById('deco')!.sub, new RegExp(`全${pool.length}種`));
  assert.equal(typeLabel(gachaItemById('stage-wings')!), 'ホームのステージ');
});

test('ステージ: 装備すると替わり、元に戻すと前のステージ、さらに戻すと白い出窓になる。ほかの着せ替えは変わらない', () => {
  const d = user({ homeTheme: { bg: 'night', effect: 'snow', bgItem: 'bg-city', stickers: ['st-star'] } });
  const [one, two] = ['stage-wings', 'stage-neon'].map((id) => gachaItemById(id)!);
  const a = equip(d, {}, one, 'a');
  assert.deepEqual(a.data.homeTheme, { ...d.homeTheme, stageItem: 'stage-wings' });
  assert.equal(equipState(a.data, two, 'a').replaces, one.name);
  const b = equip(a.data, a.log, two, 'a');
  assert.equal(homeThemeOf(b.data).stageItem, 'stage-neon');
  const c = unequip(b.data, b.log, two, 'a');
  assert.equal(homeThemeOf(c.data).stageItem, 'stage-wings');
  const e = unequip(c.data, c.log, one, 'a');
  assert.deepEqual(JSON.parse(JSON.stringify(e.data.homeTheme)), d.homeTheme);
  // あとで図鑑から外しても、白い出窓に戻る
  assert.equal(homeThemeOf(unequip(b.data, {}, two, 'a').data).stageItem, undefined);
});

test('ステージ: 持っていなければ使えない。書き出して読みこんでも残る', () => {
  const none = user({ gacha: newGachaState() });
  for (const i of DECO_ITEMS.filter((x) => x.deco === 'stage')) assert.equal(equipState(none, i, 'a').blocked, 'not-owned');
  const { data } = equip(user(), {}, gachaItemById('stage-crane')!, 'a');
  assert.equal(homeThemeOf(JSON.parse(JSON.stringify(data))).stageItem, 'stage-crane');
});

test('ステージ: 絵が全部そろい、置き場所が絵の中に収まり、動く物は絵のある層だけ', () => {
  const art = read('src/components/stage-art.ts');
  const moves = read('src/components/home-stage.tsx');
  for (const [, f] of art.matchAll(/require\('\.\.\/\.\.\/(assets\/stage\/[^']+)'\)/g)) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), f);
  for (const id of STAGE_IDS) {
    const body = art.slice(art.indexOf(`'${id}': {`)).split('\n  },')[0];
    const layers = [...body.matchAll(/name: '([^']+)', img: [^,]+, box: \[([^\]]+)\]/g)];
    assert.ok(layers.length >= 2 && layers.some(([, n]) => n === 'back'), id);
    for (const [, n, b] of layers) {
      const [x, y, w, h] = b.split(',').map(Number);
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0002 && y + h <= 1.0002, `${id} ${n}`);
    }
    const line = moves.slice(moves.indexOf(`  '${id}': {`)).split('\n')[1];
    for (const [, a, c] of line.matchAll(/(?:'([a-z0-9-]+)'|\b(ring|claw|front)): \{ kind/g)) assert.ok(layers.some(([, n]) => n === (a ?? c)), `${id} ${a ?? c}`);
  }
});
