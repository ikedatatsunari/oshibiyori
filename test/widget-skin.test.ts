import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

import { equip, equipState, unequip } from '../src/lib/equip.ts';
import { gachaItemById, isShared, seriesById, seriesPool } from '../src/lib/gacha/catalog.ts';
import { activeBanners, exchangeable, exchangeItem, newGachaState, normalizeGachaState, oddsTable, pull, SHARD_COST, SHARD_GAIN } from '../src/lib/gacha/engine.ts';
import { ITEMS, ownedItemIds } from '../src/lib/items.ts';
import type { AppData } from '../src/lib/types.ts';
import { isWidgetSkin, SKIN_CANVAS, skinArt, skinFileName, skinPlan, WIDGET_SKIN_IDS, widgetSizes, type WidgetFam } from '../src/lib/widget-skin.ts';

const FAMS: WidgetFam[] = ['s', 'm'];
const file = (id: string, fam: WidgetFam) => new URL(`../assets/widget/${id}-${fam}.webp`, import.meta.url);
const widgets = ITEMS.filter((i) => i.type === 'widget');
const data = (p: Partial<AppData> = {}): AppData => ({ version: 1, oshis: [{ id: 'a', name: 'あおい', colors: ['#FF5C9A'], createdAt: '2026-01-01' }], anniversaries: [], gacha: { ...newGachaState(), owned: { 'wg-cafe': 1, 'wg-wheel': 1 } }, ...p });

test('ウィジェットの着せ替え: 10種が、どれも景品・置き場所の表・小と中の絵を持つ', () => {
  assert.deepEqual(widgets.map((i) => i.id).sort(), [...WIDGET_SKIN_IDS].sort());
  assert.equal(widgets.length, 10);
  assert.deepEqual(['R', 'SR', 'SSR', 'UR'].map((r) => widgets.filter((i) => i.rarity === r).length), [3, 3, 2, 2]);
  const images = readFileSync(new URL('../src/lib/widget-skin-images.ts', import.meta.url), 'utf8');
  for (const id of WIDGET_SKIN_IDS) for (const fam of FAMS) {
    assert.ok(existsSync(file(id, fam)), `${id}-${fam}`);
    assert.ok(images.includes(`assets/widget/${id}-${fam}.webp`));
  }
});

test('ウィジェットの着せ替え: 絵の画素数は、ウィジェットで表示できる上限より小さい', () => {
  for (const id of WIDGET_SKIN_IDS) for (const fam of FAMS) {
    const b = readFileSync(file(id, fam));
    assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8X'); // 透明つきの WebP。24ビットずつ 幅-1・高さ-1
    const [w, h] = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    assert.ok(w * h < 500_000, `${id}-${fam} ${w}x${h}`);
    assert.ok(Math.abs(w / h - SKIN_CANVAS[fam].w / SKIN_CANVAS[fam].h) < 0.01);
    assert.ok(statSync(file(id, fam)).size < 160_000, `${id}-${fam}`);
  }
});

test('ウィジェットの着せ替え: 写真と文字は画面の中にあり、重ならず、文字の行は看板に収まる', () => {
  for (const id of WIDGET_SKIN_IDS) for (const fam of FAMS) {
    const { photo: p, text: t } = skinPlan(id)[fam];
    const c = SKIN_CANVAS[fam];
    for (const b of [p, t]) assert.ok(b.x >= 5 && b.y >= 5 && b.x + b.w <= c.w - 5 && b.y + b.h <= c.h - 5, `${id}-${fam}`);
    assert.ok(p.x + p.w <= t.x || p.y + p.h <= t.y, `${id}-${fam}: 写真と文字が重なる`);
    assert.ok(Math.min(p.w, p.h) >= (fam === 's' ? 60 : 88), `${id}-${fam}: 写真が小さい`);
    const a = skinArt(id, fam, c);
    const lines = [a.font.name, a.font.count, a.font.title, a.font.next].filter((x) => x > 0);
    const tall = lines.reduce((s, x) => s + x * 1.2, 0) + a.gap * (lines.length - 1);
    assert.ok(tall <= t.h + 1.5, `${id}-${fam}: ${tall} > ${t.h}`);
    assert.ok(a.font.name >= 10.4 && a.font.title >= 9.5 && a.font.count >= 18);
  }
});

test('ウィジェットの着せ替え: 機種ごとの大きさ。新しい機種でも絵が画面をおおう', () => {
  assert.deepEqual(widgetSizes(393, 852), { s: { w: 158, h: 158 }, m: { w: 338, h: 158 } });
  assert.deepEqual(widgetSizes(667, 375).s, { w: 148, h: 148 });
  for (const [w, h] of [[402, 874], [420, 912], [440, 956]]) {
    const near = widgetSizes(w, h);
    assert.ok(near.s.w >= 158 && near.s.w < 182 && near.m.w >= 338 && near.m.w < 392, JSON.stringify(near));
  }
  for (const [w, h] of [[430, 932], [393, 852], [375, 667], [320, 568], [414, 736], [402, 874]]) for (const id of WIDGET_SKIN_IDS) for (const fam of FAMS) {
    const size = widgetSizes(w, h)[fam];
    const a = skinArt(id, fam, size);
    assert.ok(a.w >= size.w - 1e-9 && a.h >= size.h - 1e-9);
    for (const b of [a.text, a.photo]) assert.ok(Math.abs(b.x) + b.w / 2 <= size.w / 2 + 1 && Math.abs(b.y) + b.h / 2 <= size.h / 2 + 1, `${id}-${fam}`);
  }
  assert.equal(new Set(WIDGET_SKIN_IDS.flatMap((id) => FAMS.map((f) => skinFileName(id, f)))).size, 20);
  assert.equal(isWidgetSkin('toString'), false);
  assert.equal(isWidgetSkin(undefined), false);
});

test('ウィジェットの着せ替え: きせかえの弾に入り、レア度の確率は変わらない。ダブり・交換・復元も動く', () => {
  const pool = seriesPool(seriesById('deco')!);
  for (const i of widgets) assert.ok(pool.some((x) => x.id === i.id && x.deco === 'widget') && isShared(i.id));
  assert.deepEqual(oddsTable(pool).map((x) => Math.round(x.rate * 1e6) / 1e6), [55, 30, 12, 3]);
  const s0 = { ...newGachaState(), oshiOwned: {}, freeDate: 'x' };
  const only = pool.filter((i) => i.id === 'wg-wheel');
  const a = pull(s0, 1, { rng: () => 0.999, today: '2026-12-30', oshiId: 'a', pool: only });
  if (a === 'no-tickets') return assert.fail();
  assert.equal(a.results[0].item.id, 'wg-wheel');
  const b = pull(a.state, 1, { rng: () => 0.999, today: '2026-12-30', oshiId: 'a', pool: only });
  if (b === 'no-tickets') return assert.fail();
  assert.equal(b.results[0].shards, SHARD_GAIN[3]);
  const list = exchangeable(activeBanners('2026-12-30'), 'a');
  assert.ok(widgets.every((w) => list.some((i) => i.id === w.id)));
  const bought = exchangeItem({ ...s0, shards: SHARD_COST[2] }, 'wg-globe', 'a', list);
  assert.ok(typeof bought === 'object');
  const back = normalizeGachaState(JSON.parse(JSON.stringify(b.state)));
  assert.ok(ownedItemIds({ gacha: back }).includes('wg-wheel'));
});

test('ウィジェットの着せ替え: 装備・入れかえ・元に戻す。はじめのデザインは残る', () => {
  const d = data({ widgetStyle: 'pastel' });
  const cafe = gachaItemById('wg-cafe')!;
  const wheel = gachaItemById('wg-wheel')!;
  assert.equal(equipState(d, gachaItemById('wg-tv')!, 'a').blocked, 'not-owned');
  const one = equip(d, {}, cafe, 'a');
  assert.equal(one.data.widgetItem, 'wg-cafe');
  assert.equal(one.data.widgetStyle, 'pastel');
  assert.equal(equipState(one.data, wheel, 'a').replaces, cafe.name);
  const two = equip(one.data, one.log, wheel, 'a');
  assert.equal(two.data.widgetItem, 'wg-wheel');
  const undo = unequip(two.data, two.log, wheel, 'a');
  assert.equal(undo.data.widgetItem, 'wg-cafe');
  // 図鑑から外すと、前に選んでいた色のデザインにもどる
  const off = unequip(one.data, {}, cafe, 'a');
  assert.equal(off.data.widgetItem, undefined);
  assert.equal(off.data.widgetStyle, 'pastel');
  // 推しがいなくても使える
  assert.equal(equip(data({ oshis: [] }), {}, cafe, '').data.widgetItem, 'wg-cafe');
});
