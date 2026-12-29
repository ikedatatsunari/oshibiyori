import { test } from 'node:test';
import assert from 'node:assert/strict';

import { removeOshi } from '../src/lib/oshi-ops.ts';
import type { AppData } from '../src/lib/types.ts';

const base = (): AppData => ({
  version: 1,
  oshis: [
    { id: 'a', name: 'A', colors: ['#000000'], createdAt: '', photoUri: 'file:///p/a.jpg', widgetPhotoUri: 'file:///w/a.jpg', cutoutUri: 'file:///p/cut-a.png', widgetCutoutUri: 'file:///w/cut-a.png', heroUri: 'file:///p/hero-a.png', song: { title: 's', fileUri: 'file:///p/song.m4a' } },
    { id: 'b', name: 'B', colors: ['#000000'], createdAt: '', memberIds: ['a'] },
  ],
  anniversaries: [
    { id: 'x', oshiId: 'a', kind: 'birthday', title: '', date: '2000-01-01', repeatYearly: true },
    { id: 'y', oshiId: 'b', kind: 'birthday', title: '', date: '2000-01-01', repeatYearly: true },
  ],
  homeOshiId: 'a',
  widgetOshiId: 'a',
  todos: [{ id: 't', title: '', due: '', oshiId: 'a', done: false }],
  goods: [{ id: 'g', name: '', count: 1, imageUri: '', cutout: false, oshiIds: ['a', 'b'], createdAt: '' }],
  lives: [{ id: 'l', title: '', date: '', venue: '', oshiIds: ['a'], companions: [], setlist: [], plan: [], items: [], expenses: [] }],
  logs: [{ id: 'g1', oshiIds: ['a'], kind: 'other', title: '', date: '2026-01-01' }],
  home: { oshiIds: ['a', 'b'], props: [] },
});

test('removeOshi: clears every reference to the deleted oshi', () => {
  const { data } = removeOshi(base(), 'a');
  assert.deepEqual(data.oshis.map((o) => o.id), ['b']);
  assert.deepEqual(data.oshis[0].memberIds, []);
  assert.deepEqual(data.anniversaries.map((a) => a.id), ['y']);
  assert.equal(data.homeOshiId, undefined);
  assert.equal(data.widgetOshiId, undefined);
  assert.equal(data.todos![0].oshiId, undefined);
  assert.deepEqual(data.goods![0].oshiIds, ['b']);
  assert.deepEqual(data.lives![0].oshiIds, []);
  assert.deepEqual(data.logs![0].oshiIds, []);
  assert.deepEqual(data.home!.oshiIds, ['b']);
});

test('removeOshi: returns all of the oshi files to delete', () => {
  const { files } = removeOshi(base(), 'a');
  assert.deepEqual(files.sort(), ['file:///p/a.jpg', 'file:///p/cut-a.png', 'file:///p/hero-a.png', 'file:///p/song.m4a', 'file:///w/a.jpg', 'file:///w/cut-a.png']);
});

test('removeOshi: other oshi stay as they were, unknown id changes nothing', () => {
  const d = base();
  const { data } = removeOshi(d, 'b');
  assert.equal(data.homeOshiId, 'a');
  assert.equal(data.todos![0].oshiId, 'a');
  assert.equal(removeOshi(d, 'zzz').data, d);
});

test('removeOshiMessage: tells how many gacha goods and stories will no longer be shown', async () => {
  const { removeOshiMessage } = await import('../src/lib/oshi-ops.ts');
  const d = base();
  d.gacha = { oshiOwned: { a: { x: 2, y: 1 }, b: { x: 5 } } } as unknown as AppData['gacha'];
  d.stories = [
    { id: 's1', oshiId: 'a', title: '', body: '', date: '2026-01-01' },
    { id: 's2', oshiId: 'b', title: '', body: '', date: '2026-01-01' },
  ];
  assert.match(removeOshiMessage(d, 'a'), /ガチャのグッズ3個とストーリー1話は見られなくなります/);
  d.stories = [];
  assert.match(removeOshiMessage(d, 'a'), /ガチャのグッズ3個は見られなくなります/);
  assert.equal(removeOshiMessage(base(), 'a'), '登録した記念日も一緒に削除されます。');
});
