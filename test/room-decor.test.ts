import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GACHA_ITEMS } from '../src/lib/gacha/catalog.ts';
import { newGachaState, type GachaState } from '../src/lib/gacha/engine.ts';
import { autoPlan, emptySlots, isPlaced, oshisWithPrizes, pickSlot, prizeArtKey, prizeOfArt, prizesOf, putAt, rememberArt, replaceGachaRef, stepSlot, type SlotOnScreen } from '../src/lib/room-decor.ts';
import { SLOTS } from '../src/lib/room3d.ts';
import type { Room3D } from '../src/lib/types.ts';

const empty: Room3D = { wall: '#FFE3EE', floor: 'wood', slots: {} };
const oshi = { id: 'a', name: 'あおい', colors: ['#1E9BFF'], photoUri: 'file:///old/photos/a-1.jpg' };

test('置き場所: 空いている場所はすべて一度ずつ数え、前後に送ると全部を1周する', () => {
  assert.deepEqual([...emptySlots(empty)].sort(), SLOTS.map((s) => s.id).sort());
  const seen = new Set<string>();
  let id = 'floor-c';
  for (let i = 0; i < SLOTS.length; i++) {
    seen.add(id);
    assert.equal(stepSlot(stepSlot(id, 1), -1), id);
    id = stepSlot(id, 1);
  }
  assert.equal(id, 'floor-c');
  assert.equal(seen.size, SLOTS.length);
});

test('おまかせ: いまある物は動かさず、レアなものから空きへ1つずつ置く', () => {
  const mine = [...GACHA_ITEMS].sort((a, b) => b.rarity - a.rarity);
  const room = putAt(empty, 'floor-c', { kind: 'item', ref: 'prop-bear' });
  const plan = autoPlan(room, mine, 6);
  assert.equal(plan.length, 6);
  assert.ok(plan.every((p) => p.slotId !== 'floor-c'));
  assert.equal(new Set(plan.map((p) => p.slotId)).size, 6);
  assert.deepEqual(plan.map((p) => p.item.id), mine.slice(0, 6).map((i) => i.id));
  // 空きが少なければ空きの数だけ。空きがなければ何もしない
  const full = SLOTS.slice(1).reduce((r, s) => putAt(r, s.id, { kind: 'item', ref: 'x' }), empty);
  assert.equal(autoPlan(full, mine, 6).length, 1);
  assert.equal(autoPlan(putAt(full, SLOTS[0].id, { kind: 'item', ref: 'x' }), mine, 6).length, 0);
  assert.equal(autoPlan(empty, [], 6).length, 0);
});

test('景品の推し: 景品のある推しだけ並べ、いま見ている推しは景品がなくても残す', () => {
  const g: GachaState = { ...newGachaState(), oshiOwned: { a: { 'badge-gold': 1 }, b: {}, c: { 'frame-aurora': 2, 'frame-basic': 1 } } };
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  assert.deepEqual(oshisWithPrizes(g, list, 'a').map((o) => o.id), ['a', 'c']);
  assert.deepEqual(oshisWithPrizes(g, list, 'd').map((o) => o.id), ['a', 'c', 'd']);
  assert.deepEqual(prizesOf(g, 'c').map((i) => i.id), ['frame-aurora', 'frame-basic']);
  assert.deepEqual(prizesOf(g, 'b'), []);
});

test('景品の画像: アプリの更新で写真のフォルダ名が変わっても作り直さず、写真・名前・色・カードの文字が変わると作り直す', () => {
  const k = prizeArtKey('badge-gold', oshi);
  assert.equal(prizeArtKey('badge-gold', { ...oshi, photoUri: 'file:///new/photos/a-1.jpg' }), k);
  assert.notEqual(prizeArtKey('badge-gold', { ...oshi, photoUri: 'file:///old/photos/a-2.jpg' }), k);
  assert.notEqual(prizeArtKey('badge-gold', { ...oshi, name: 'あお' }), k);
  assert.notEqual(prizeArtKey('badge-gold', { ...oshi, colors: ['#FF5C9A'] }), k);
  assert.notEqual(prizeArtKey('bday-cake', oshi, '2026-01-01'), prizeArtKey('bday-cake', oshi, '2026-02-01'));
});

test('景品の画像: 前の版で作った画像（目印なし）を新しい画像に替え、部屋に飾ってある分も替わる', () => {
  const before = { 'badge-gold:a': 'old.png', 'badge-gold:b': 'b.png', 'badge-gloss:a': 'c.png' };
  const key = prizeArtKey('badge-gold', oshi);
  const r = rememberArt(before, key, 'new.png');
  assert.deepEqual(r.old, ['old.png']);
  assert.deepEqual(r.art, { 'badge-gold:b': 'b.png', 'badge-gloss:a': 'c.png', [key]: 'new.png' });
  // もう一度覚えても、いまの画像は消す対象にならない
  assert.deepEqual(rememberArt(r.art, key, 'new.png').old, []);
  assert.deepEqual(prizeOfArt(before, 'old.png'), { itemId: 'badge-gold', oshiId: 'a', key: 'badge-gold:a' });
  assert.deepEqual(prizeOfArt(r.art, 'new.png'), { itemId: 'badge-gold', oshiId: 'a', key });
  assert.equal(prizeOfArt(undefined, 'x'), undefined);

  const room = putAt(putAt(putAt(empty, 'floor-c', { kind: 'gacha', ref: 'old.png' }), 'desk-1', { kind: 'gacha', ref: 'b.png' }), 'wall-b', { kind: 'gacha', ref: 'old.png' });
  const next = replaceGachaRef(room, 'old.png', 'new.png');
  assert.ok(!isPlaced(next, { kind: 'gacha', ref: 'old.png' }));
  assert.equal(next.slots['floor-c']?.ref, 'new.png');
  assert.equal(next.slots['wall-b']?.ref, 'new.png');
  assert.equal(next.slots['desk-1']?.ref, 'b.png');
  assert.equal(replaceGachaRef(empty, 'old.png', 'new.png'), empty);
});

test('部屋のタップ: 物の上ならその物、重なりは手前から順に、空きはいちばん近い○、遠ければ選ばない', () => {
  const s = (id: string, filled: boolean, x: number, y: number, h: number, depth: number): SlotOnScreen => ({ id, filled, base: { x, y }, top: { x, y: y - h }, half: Math.max(12, h * 0.36), depth });
  const list = [s('front', true, 100, 200, 120, 5), s('back', true, 110, 120, 40, 8), s('near', false, 220, 200, 0, 6), s('far', false, 260, 200, 0, 6)];
  assert.equal(pickSlot(list, 105, 110), 'front');
  assert.equal(pickSlot(list, 105, 110, 'front'), 'back');
  assert.equal(pickSlot(list, 105, 110, 'back'), 'front');
  assert.equal(pickSlot(list, 230, 205), 'near');
  assert.equal(pickSlot(list, 250, 205), 'far');
  assert.equal(pickSlot(list, 250, 20), undefined);
});
