import { test } from 'node:test';
import assert from 'node:assert/strict';

import { itemById, ownedItemIds } from '../src/lib/items.ts';
import { pruneRoom, SLOTS } from '../src/lib/room3d.ts';
import { currentRoom, currentTheme, offerSwap, onlyChara, STARTER_THEME, starterRoom, swapChara } from '../src/lib/starter.ts';
import { newGachaState } from '../src/lib/gacha/engine.ts';
import type { AppData, Oshi } from '../src/lib/types.ts';

const CHARA = { id: 'ryusei', name: '水ノ都 龍青' };
const ryusei: Oshi = { id: 'ryusei', name: CHARA.name, colors: ['#1E9BFF'], createdAt: '', photoUri: 'file:///p/r.jpg', cutoutUri: 'file:///p/r.png' };
const mine: Oshi = { id: 'me', name: 'ひかり', colors: ['#FF5C9A'], createdAt: '', photoUri: 'file:///p/m.jpg' };
const first = (): AppData => ({
  version: 1,
  starter: true,
  oshis: [ryusei],
  anniversaries: [{ id: 'b', oshiId: 'ryusei', kind: 'birthday', title: '', date: '2000-07-07', repeatYearly: true }],
  widgetStyle: 'ryusei',
  home: { oshiIds: [], props: [] },
  tutorialDone: true,
});
const refs = (r: { slots: Record<string, { ref: string } | undefined> }) => Object.values(r.slots).flatMap((v) => (v ? [v.ref] : []));

test('starter room: every place is filled with items that exist, SR or lower', () => {
  const r = starterRoom([ryusei], [], 'ryusei');
  assert.deepEqual(Object.keys(r.slots).sort(), SLOTS.map((s) => s.id).sort());
  const items = [...Object.values(r.slots).flatMap((v) => (v?.kind === 'item' ? [v.ref] : [])), STARTER_THEME.bgItem!, ...STARTER_THEME.stickers!];
  for (const id of items) {
    const it = itemById(id);
    assert.ok(it, id);
    assert.ok(it.basic || it.rarity === 'R' || it.rarity === 'SR', `${id} ${it.rarity}`);
  }
  assert.deepEqual(r.slots['floor-c'], { kind: 'cutout', ref: 'ryusei' });
});

test('starter decorations are not owned and change nothing in the gacha', () => {
  const d = first();
  const owned = ownedItemIds(d);
  assert.ok(!owned.includes('prop-couch') && !owned.includes('bg-city'));
  assert.equal(d.gacha, undefined);
});

test('people who already use the app keep the room and the theme they had', () => {
  const d: AppData = { ...first(), starter: undefined };
  const r = currentRoom(d, ownedItemIds(d), 'ryusei');
  assert.equal(r.wall, '#10306B');
  assert.deepEqual(refs(r).sort(), ['prop-plant', 'ryusei', 'ryusei']);
  assert.deepEqual(currentTheme(d, ryusei, 'ryusei'), { bg: 'ryusei', effect: 'hearts' });
  assert.deepEqual(currentTheme(d, mine, 'ryusei'), { bg: 'oshi', effect: 'hearts' });
  assert.equal(offerSwap(d, CHARA), false);
});

test('a room or theme the user chose wins over the starter', () => {
  const room = { wall: '#FFE3EE', floor: 'wood' as const, slots: {} };
  const d: AppData = { ...first(), home: { oshiIds: [], props: [], room3d: room }, homeTheme: { bg: 'night', effect: 'none' } };
  assert.equal(currentRoom(d, [], 'ryusei'), room);
  assert.deepEqual(currentTheme(d, ryusei, 'ryusei'), { bg: 'night', effect: 'none' });
});

test('goods and further oshi take their places in the starter room', () => {
  const g = { id: 'g1', name: '', count: 1, imageUri: '', cutout: true, oshiIds: [], createdAt: '' };
  const r = starterRoom([ryusei, mine], [g], 'ryusei');
  assert.deepEqual(r.slots['shelf-1-1'], { kind: 'goods', ref: 'g1' });
  assert.deepEqual(r.slots['floor-l'], { kind: 'oshi', ref: 'me' });
});

test('offerSwap: only while 龍青 is alone and nothing was decorated or renamed', () => {
  assert.equal(offerSwap(first(), CHARA), true);
  assert.equal(offerSwap({ ...first(), oshis: [ryusei, mine] }, CHARA), false);
  assert.equal(offerSwap({ ...first(), oshis: [] }, CHARA), false);
  assert.equal(offerSwap({ ...first(), oshis: [{ ...ryusei, name: 'ひかり' }] }, CHARA), false);
  assert.equal(offerSwap({ ...first(), homeTheme: { bg: 'night', effect: 'none' } }, CHARA), false);
  assert.equal(offerSwap({ ...first(), home: { oshiIds: [], props: [], room3d: { wall: '#FFFFFF', floor: 'wood', slots: {} } } }, CHARA), false);
  assert.equal(onlyChara({ ...first(), oshis: [ryusei, mine] }, 'ryusei'), false);
});

test('swapChara: 龍青 is gone, my oshi is in every place, the decorations stay', () => {
  const before = first();
  const copy = structuredClone(before);
  const { data, files } = swapChara(before, mine, 'ryusei');
  assert.deepEqual(before, copy);
  assert.deepEqual(data.oshis, [mine]);
  assert.equal(data.homeOshiId, 'me');
  assert.deepEqual(data.anniversaries, []);
  assert.equal(data.widgetStyle, undefined);
  assert.deepEqual(files, ['file:///p/r.jpg', 'file:///p/r.png']);
  assert.equal(offerSwap(data, CHARA), false);
  const room = pruneRoom(currentRoom(data, ownedItemIds(data), 'ryusei'), data.oshis, []);
  assert.deepEqual(Object.keys(room.slots).sort(), SLOTS.map((s) => s.id).sort());
  assert.ok(!refs(room).some((r) => r.includes('ryusei')));
  assert.equal(refs(room).filter((r) => r === 'me').length, 4);
  assert.deepEqual(currentTheme(data, mine, 'ryusei'), STARTER_THEME);
});

test('swapChara: a room the user arranged keeps its things; only 龍青 is replaced', () => {
  const art = { 'badge-gold:ryusei:abc': 'file:///p/a.png', 'badge-gold:other:abc': 'file:///p/b.png' };
  const d: AppData = {
    ...first(),
    widgetStyle: 'dark',
    widgetOshiId: 'ryusei',
    gacha: { ...newGachaState(), art, oshiPick: 'ryusei', oshiOwned: { ryusei: { 'badge-gold': 1 } } },
    home: {
      oshiIds: [],
      props: [],
      room3d: { wall: '#FFE3EE', floor: 'wood', slots: { 'floor-c': { kind: 'cutout', ref: 'ryusei' }, 'desk-1': { kind: 'item', ref: 'prop-cake' }, 'desk-2': { kind: 'item', ref: 'st-ryusei' }, 'wall-b': { kind: 'gacha', ref: 'file:///p/a.png' }, 'wall-l1': { kind: 'gacha', ref: 'file:///p/b.png' }, 'floor-l': undefined } },
    },
    goodsBoard: [{ key: 'k', kind: 'cutout', ref: 'ryusei', x: 0.1, y: 0.2, s: 1, r: 0 }],
  };
  const { data } = swapChara(d, mine, 'ryusei');
  const mineAt = { kind: 'oshi', ref: 'me' };
  assert.deepEqual(data.home!.room3d, { wall: '#FFE3EE', floor: 'wood', slots: { 'floor-c': mineAt, 'desk-1': { kind: 'item', ref: 'prop-cake' }, 'desk-2': mineAt, 'wall-b': mineAt, 'wall-l1': { kind: 'gacha', ref: 'file:///p/b.png' }, 'floor-l': undefined } });
  assert.deepEqual(data.goodsBoard, [{ key: 'k', kind: 'oshi', ref: 'me', x: 0.1, y: 0.2, s: 1, r: 0 }]);
  assert.deepEqual(data.gacha!.oshiOwned, { ryusei: { 'badge-gold': 1 } });
  assert.equal(data.gacha!.oshiPick, undefined);
  assert.equal(data.widgetStyle, 'dark');
  assert.equal(data.widgetOshiId, 'me');
});

test('swapChara twice (save pressed twice) gives the same result', () => {
  const once = swapChara(first(), mine, 'ryusei').data;
  const twice = swapChara(once, mine, 'ryusei');
  assert.deepEqual(twice.data, once);
  assert.deepEqual(twice.files, []);
});

test('an oshi without a photo: the room is still full, and the photo appears once it is added', () => {
  const bare = { ...mine, photoUri: undefined };
  const { data } = swapChara(first(), bare, 'ryusei');
  const r = pruneRoom(currentRoom(data, [], 'ryusei'), data.oshis, []);
  assert.deepEqual(Object.keys(r.slots).sort(), SLOTS.map((s) => s.id).sort());
  assert.ok(Object.values(r.slots).every((v) => v?.kind === 'item'));
  assert.deepEqual(starterRoom([mine], [], 'ryusei').slots['floor-c'], { kind: 'oshi', ref: 'me' });
});
