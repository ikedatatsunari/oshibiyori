import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CATALOG_ITEMS, GACHA_ITEMS, isShared, seriesById, seriesPool, SHARED_SERIES } from '../src/lib/gacha/catalog.ts';
import { activeBanners, exchangeable, exchangeItem, newGachaState, oddsTable, ownedFor, pull, restoreGacha, SHARD_COST, SHARD_GAIN } from '../src/lib/gacha/engine.ts';
import { isBack3D, isFx3D } from '../src/lib/item3d.ts';
import { ITEMS, ownedItemIds } from '../src/lib/items.ts';
import { exportOwned, exportScale, fitText, FONTS, monthGrid, movePhoto, ownedFirst, PHOTO_VIEW, TEMPLATES, trialIds, unlocked, verticalChars } from '../src/lib/studio.ts';

const studio = seriesPool(seriesById('studio')!);

test('40 new prizes: ten each of templates, fonts, backgrounds and effects', () => {
  assert.equal(studio.length, 40);
  for (const t of ['template', 'font', 'background', 'effect']) assert.equal(studio.filter((i) => i.deco === t).length, 10, t);
  // どのレア度にも、少なくとも3種類ある
  for (const r of [0, 1, 2, 3]) assert.ok(studio.filter((i) => i.rarity === r).length >= 3);
});

test('every template and font prize opens exactly one template or font, and the other way round', () => {
  for (const [type, list] of [['template', TEMPLATES], ['font', FONTS]] as const) {
    const prizes = ITEMS.filter((i) => i.type === type).map((i) => i.id).sort();
    const used = list.map((x) => x.item).filter((x): x is string => !!x).sort();
    assert.deepEqual(used, prizes);
  }
});

test('what was free stays free', () => {
  const start = new Set(ownedItemIds({}));
  assert.deepEqual(unlocked(TEMPLATES, start).map((t) => t.kind), ['celebrate', 'ryusei', 'ryusei-wall', 'countdown', 'wallpaper', 'polaroid', 'ticket', 'header', 'tcg', 'magazine', 'uchiwa', 'neon', 'film', 'letter', 'story', 'icon', 'bday', 'stage']);
  assert.equal(unlocked(FONTS, start).length, 17);
  const one = new Set([...start, 'tpl-news']);
  assert.ok(unlocked(TEMPLATES, one).some((t) => t.kind === 'news'));
  assert.equal(ownedFirst(TEMPLATES, one).length, TEMPLATES.length);
  assert.equal(ownedFirst(TEMPLATES, one)[18].kind, 'news');
});

test('the new series does not change the odds of the first two', () => {
  assert.deepEqual(seriesPool(seriesById('vol1')!), GACHA_ITEMS);
  assert.equal(seriesPool(seriesById('deco')!).filter((i) => i.deco !== 'widget').length, 52);
  const rates = oddsTable(studio);
  assert.deepEqual(rates.map((x) => Math.round(x.rate * 1e6) / 1e6), [55, 30, 12, 3]);
  assert.ok(Math.abs(rates.flatMap((x) => x.items).reduce((a, x) => a + x.rate, 0) - 100) < 1e-9);
  const ids = activeBanners('2026-12-26').map((b) => b.series.id);
  assert.deepEqual(ids, ['vol1', 'deco', 'studio']);
  assert.deepEqual([...SHARED_SERIES], ['deco', 'studio']);
});

test('a studio prize is shared by all oshi; duplicates, exchange and restore work', () => {
  const s0 = { ...newGachaState(), oshiOwned: {}, freeDate: 'x' };
  const a = pull(s0, 1, { rng: () => 0, today: '2026-12-26', oshiId: 'a', pool: studio });
  if (a === 'no-tickets') return assert.fail();
  const id = a.results[0].item.id;
  assert.ok(isShared(id));
  assert.ok(ownedItemIds({ gacha: a.state }).includes(id));
  assert.equal(ownedFor(a.state, 'b')[id], 1);
  const b = pull(a.state, 1, { rng: () => 0, today: '2026-12-26', oshiId: 'b', pool: studio });
  if (b === 'no-tickets') return assert.fail();
  assert.equal(b.results[0].shards, SHARD_GAIN[0]);
  const list = exchangeable(activeBanners('2026-12-26'), 'a');
  const ex = exchangeItem({ ...b.state, shards: SHARD_COST[3] }, 'tpl-museum', 'a', list);
  if (typeof ex === 'string') return assert.fail(ex);
  assert.equal(ex.shards, 0);
  const back = restoreGacha(ex, JSON.parse(JSON.stringify(a.state)))!;
  for (const x of [id, 'tpl-museum']) assert.ok(ownedItemIds({ gacha: back }).includes(x), x);
});

test('10 pulls guarantee SSR or better in the studio series', () => {
  const r = pull({ ...newGachaState(), oshiOwned: {} }, 10, { rng: () => 0, today: '2026-12-26', oshiId: 'a', pool: studio });
  if (r === 'no-tickets') return assert.fail();
  assert.ok(r.results.some((x) => x.item.rarity >= 2));
});

test('saved images reach the planned width on every screen density', () => {
  for (const t of TEMPLATES) for (const dpr of [2, 3]) assert.ok(Math.abs(t.size.w * exportScale(t, dpr) * dpr - t.px) < 1e-6);
  for (const t of TEMPLATES) assert.ok(t.px >= 1040, t.kind);
});

test('fitText: short names keep their size, long ones shrink or wrap inside the width', () => {
  assert.deepEqual(fitText('星宮ひかり', 20, 300), { lines: ['星宮ひかり'], size: 20 });
  const long = 'アレクサンドラ・フォン・ローゼンクランツ姫宮';
  const one = fitText(long, 30, 200);
  assert.ok(one.size * long.length <= 200);
  const two = fitText(long, 30, 200, 2);
  assert.equal(two.lines.length, 2);
  assert.equal(two.lines.join(''), long);
  assert.ok(two.size > one.size);
  assert.ok(fitText('', 20, 100).size === 20);
});

test('verticalChars and monthGrid', () => {
  assert.deepEqual(verticalChars('誕生日 🎂', 8), ['誕', '生', '日', '🎂']);
  assert.equal(verticalChars('あいうえおかきくけこ', 5).join(''), 'あいうえ…');
  const g = monthGrid(2027, 2); // 2/1 は月曜
  assert.deepEqual(g[0], [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(g.flat().filter(Boolean).length, 28);
  assert.ok(g.every((w) => w.length === 7));
});

test('movePhoto stays inside its limits', () => {
  let v = PHOTO_VIEW;
  for (let i = 0; i < 40; i++) v = movePhoto(v, { x: 0.25, y: -0.25, zoom: 0.15 });
  assert.deepEqual(v, { x: 1, y: -1, zoom: 3 });
  assert.equal(movePhoto(PHOTO_VIEW, { zoom: -1 }).zoom, 1);
});

test('series text matches the number of prizes, and every bundled image exists', () => {
  assert.match(seriesById('studio')!.sub, new RegExp(`全${studio.length}種`));
  assert.ok(CATALOG_ITEMS.some((i) => i.id === seriesById('studio')!.featured));
  const src = readFileSync(new URL('../src/components/studio/art.tsx', import.meta.url), 'utf8');
  for (const m of src.matchAll(/require\('\.\.\/\.\.\/\.\.\/(assets\/studio\/[^']+)'\)/g)) assert.ok(readFileSync(new URL(`../${m[1]}`, import.meta.url)).length > 0, m[1]);
  for (const i of ITEMS.filter((x) => x.series === 'studio' && (x.type === 'background' || x.type === 'effect'))) assert.ok(isBack3D(i.id) || isFx3D(i.id) || src.includes(`'${i.id}'`), i.id); // SSR・UR は立体の絵（item3d.test.ts で確認）
});

test('exporting: an item still on trial is never turned into an image', async () => {
  assert.deepEqual(trialIds(['tpl-scrap', undefined, 'bg-lace', 'fx-petal'], new Set(['fx-petal'])), ['tpl-scrap', 'bg-lace']);
  let trying: string[] = [];
  let log: string[] = [];
  const run = (prepare = async () => true) => {
    log = [];
    return exportOwned({
      trying: () => trying,
      guide: () => log.push('guide'),
      prepare: async () => {
        log.push('prepare');
        return prepare();
      },
      shoot: async () => {
        log.push('shoot');
        return 'image';
      },
    });
  };
  assert.equal(await run(), 'image');
  assert.deepEqual(log, ['prepare', 'shoot']);
  // はじめからお試し中なら、許可も聞かずに案内だけ
  trying = ['tpl-museum'];
  assert.equal(await run(), null);
  assert.deepEqual(log, ['guide']);
  // 用意の間にお試しの物へ替えられたら、写さずに案内
  trying = [];
  assert.equal(await run(async () => { trying = ['bg-stained']; return true; }), null);
  assert.deepEqual(log, ['prepare', 'guide']);
  // 許可されなかったら写さない
  trying = [];
  assert.equal(await run(async () => false), null);
  assert.deepEqual(log, ['prepare']);
});
