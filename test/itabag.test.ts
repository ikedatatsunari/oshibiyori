import { test } from 'node:test';
import assert from 'node:assert/strict';

import { liveItabag, slotPoints } from '../src/lib/itabag.ts';
import type { GoodsItem } from '../src/lib/types.ts';

const g = (id: string): GoodsItem => ({ id, name: id, count: 1, imageUri: '', cutout: false, oshiIds: [], createdAt: '' });

test('liveItabag: fits the slots to the shape and empties slots of deleted goods', () => {
  const bag = liveItabag({ color: '#FFFFFF', shape: 'square', size: 3, slots: ['a', 'gone', null] }, [g('a')]);
  assert.equal(bag.slots.length, slotPoints('square', 3).length);
  assert.deepEqual(bag.slots.slice(0, 3), ['a', null, null]);
});

test('liveItabag: two placements in a row both stay when each starts from the latest bag', () => {
  const goods = [g('a'), g('b')];
  let saved = liveItabag(undefined, goods);
  // 画面の置き場所変更と同じ形: その場の最新の痛バに足す
  const place = (i: number, id: string) => {
    const cur = liveItabag(saved, goods);
    saved = { ...cur, slots: cur.slots.map((x, k) => (k === i ? id : x)) };
  };
  place(0, 'a');
  place(1, 'b');
  assert.deepEqual(saved.slots.slice(0, 2), ['a', 'b']);
});
