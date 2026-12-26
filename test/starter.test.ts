import { test } from 'node:test';
import assert from 'node:assert/strict';

import { itemById, ownedItemIds } from '../src/lib/items.ts';
import { pruneRoom, SLOTS } from '../src/lib/room3d.ts';
import { countRedraw, needsRedraw, prizeOfArt, REDRAW_MAX, rememberArt } from '../src/lib/room-decor.ts';
import { removeOshi } from '../src/lib/oshi-ops.ts';
import { charaTouched, currentRoom, currentTheme, offerSwap, onlyChara, STARTER_THEME, starterRoom, swapChara } from '../src/lib/starter.ts';
import { altarBgFor, altarFor, collectionProgress, newGachaState, ownedFor, pull, type GachaState } from '../src/lib/gacha/engine.ts';
import type { AppData, Oshi } from '../src/lib/types.ts';

const CHARA = { id: 'ryusei', name: '水ノ都 龍青' };
const ryusei: Oshi = { id: 'ryusei', name: CHARA.name, colors: ['#1E9BFF'], createdAt: '', photoUri: 'file:///p/r.jpg', cutoutUri: 'file:///p/r.png' };
const BUNDLED = [ryusei.photoUri!, ryusei.cutoutUri!];
const mine: Oshi = { id: 'me', name: 'ひかり', colors: ['#FF5C9A'], createdAt: '', photoUri: 'file:///p/m.jpg' };
const first = (): AppData => ({
  version: 1,
  starter: true,
  charaFiles: BUNDLED,
  oshis: [ryusei],
  anniversaries: [{ id: 'ryusei-bday', oshiId: 'ryusei', kind: 'birthday', title: '', date: '2000-07-07', repeatYearly: true }],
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

test('swapChara: a room the user arranged keeps its things; only 龍青 is replaced, prizes stay up', () => {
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
  assert.deepEqual(data.home!.room3d, { wall: '#FFE3EE', floor: 'wood', slots: { 'floor-c': mineAt, 'desk-1': { kind: 'item', ref: 'prop-cake' }, 'desk-2': mineAt, 'wall-b': { kind: 'gacha', ref: 'file:///p/a.png' }, 'wall-l1': { kind: 'gacha', ref: 'file:///p/b.png' }, 'floor-l': undefined } });
  assert.deepEqual(data.goodsBoard, [{ key: 'k', kind: 'oshi', ref: 'me', x: 0.1, y: 0.2, s: 1, r: 0 }]);
  assert.deepEqual(data.gacha!.oshiOwned, { me: { 'badge-gold': 1 } });
  // 飾ってある景品は、新しい推しの絵に作り直す。ほかの推しの物はそのまま
  assert.deepEqual(needsRedraw(data.gacha!.art, data.home!.room3d!), [{ uri: 'file:///p/a.png', itemId: 'badge-gold', oshiId: 'me' }]);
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

const collected = (): AppData => ({
  ...first(),
  gacha: {
    ...newGachaState(),
    owned: { 'badge-gold': 3, 'frame-aurora': 1, 'st-star': 1 },
    oshiOwned: { ryusei: { 'badge-gold': 3, 'frame-aurora': 1 } },
    oshiAltar: { ryusei: ['frame-aurora', null, null, null, 'badge-gold', null, null, null, null] },
    cosmetics: ['night'],
    altarBg: { ryusei: 'night' },
    annivCardText: { ryusei: '推し始めた日 1周年' },
    art: { 'badge-gold:ryusei:x': 'file:///p/unused.png' },
    shards: 12, pity: 4, total: 9, free: 340, paid: 100,
  },
  stories: [{ id: 's1', oshiId: 'ryusei', title: '出会い', body: '', date: '2026-12-27' }],
  logs: [{ id: 'l1', oshiIds: ['ryusei'], kind: 'live', title: '', date: '2026-12-27' }],
  goods: [{ id: 'g1', name: '', count: 1, imageUri: '', cutout: true, oshiIds: ['ryusei'], createdAt: '' }],
  todos: [{ id: 't1', title: '', due: '', oshiId: 'ryusei', done: false }],
});

test('swapChara: what was collected with 龍青 goes to the new oshi, and no number changes', () => {
  const d = collected();
  const { data, files } = swapChara(d, mine, 'ryusei');
  const [a, b] = [d.gacha!, data.gacha!];
  assert.deepEqual(ownedFor(b, 'me'), ownedFor(a, 'ryusei'));
  assert.deepEqual(altarFor(b, 'me'), altarFor(a, 'ryusei'));
  assert.equal(altarBgFor(b, 'me'), 'night');
  assert.deepEqual(b.annivCardText, { me: '推し始めた日 1周年' });
  assert.deepEqual(collectionProgress(b, undefined, 'me'), collectionProgress(a, undefined, 'ryusei'));
  for (const k of ['owned', 'shards', 'pity', 'total', 'free', 'paid', 'tickets', 'cosmetics'] as const) assert.deepEqual(b[k], a[k], k);
  assert.ok(!JSON.stringify([b, data.stories, data.logs, data.goods, data.todos]).includes('ryusei'));
  assert.equal(data.stories![0].oshiId, 'me');
  // 部屋に飾っていない写しの画像は片付ける
  assert.ok(files.includes('file:///p/unused.png'));
  // 保存を2回押しても、個数は増えない
  assert.deepEqual(swapChara(data, mine, 'ryusei').data, data);
});

test('swapChara: when the new oshi already has things, the counts add up and its own altar stays', () => {
  const d = collected();
  const g = d.gacha as GachaState;
  g.owned = { ...g.owned, 'badge-gold': 5 };
  g.oshiOwned!.me = { 'badge-gold': 2 };
  g.oshiAltar!.me = ['badge-gold', null, null, null, null, null, null, null, null];
  const b = swapChara(d, mine, 'ryusei').data.gacha!;
  assert.deepEqual(b.oshiOwned, { me: { 'badge-gold': 5, 'frame-aurora': 1 } });
  assert.equal(altarFor(b, 'me')[0], 'badge-gold');
  assert.deepEqual(b.owned, d.gacha!.owned);
});

test('swapChara: 龍青 called back and swapped again brings over only the new part', () => {
  const once = swapChara(collected(), mine, 'ryusei').data;
  const again: AppData = { ...once, oshis: [ryusei], gacha: { ...once.gacha!, owned: { ...once.gacha!.owned, 'cheki-sign': 1 }, oshiOwned: { ...once.gacha!.oshiOwned, ryusei: { 'cheki-sign': 1 } } } };
  const b = swapChara(again, { ...mine, id: 'you' }, 'ryusei').data.gacha!;
  assert.deepEqual(b.oshiOwned, { me: { 'badge-gold': 3, 'frame-aurora': 1 }, you: { 'cheki-sign': 1 } });
});

test('swapChara: prizes from before they were split by oshi come along too', () => {
  const old = { ...newGachaState(), owned: { 'badge-gold': 2, 'st-star': 1 }, altar: ['badge-gold', null, null, null, null, null, null, null, null] };
  delete old.oshiOwned;
  delete old.oshiAltar;
  const b = swapChara({ ...first(), gacha: old }, mine, 'ryusei').data.gacha!;
  assert.deepEqual(ownedFor(b, 'me'), { 'badge-gold': 2, 'st-star': 1 });
  assert.equal(altarFor(b, 'me')[0], 'badge-gold');
});

test('after a swap, the next pull treats what 龍青 won as already owned', () => {
  const b = swapChara(collected(), mine, 'ryusei').data.gacha!;
  const r = pull({ ...b, tickets: 10 }, 10, { today: '2026-12-28', rng: () => 0.5, oshiId: 'me' } as Parameters<typeof pull>[2]);
  assert.ok(typeof r === 'object');
  const total = (g: GachaState) => Object.values(ownedFor(g, 'me')).reduce((x, y) => x + y, 0);
  assert.equal(total(r.state), total(b) + 10);
});

test('deleting 龍青 the ordinary way still leaves the prizes and stories where they were', () => {
  const d = collected();
  const { data } = removeOshi(d, 'ryusei');
  assert.deepEqual(data.gacha!.oshiOwned, d.gacha!.oshiOwned);
  assert.equal(data.stories![0].oshiId, 'ryusei');
});

test('a won frame stays on the new oshi when save is pressed twice', () => {
  const d: AppData = { ...first(), oshis: [{ ...ryusei, decor: { frame: 'frame-gold' } }], gacha: { ...newGachaState(), owned: { 'frame-gold': 1 } } };
  const once = swapChara(d, mine, 'ryusei').data;
  assert.equal(once.oshis[0].decor?.frame, 'frame-gold');
  assert.equal(swapChara(once, mine, 'ryusei').data.oshis[0].decor?.frame, 'frame-gold');
});

test('no swap button once 龍青 has a photo, song or anniversary of the user', () => {
  const withOshi = (p: Partial<Oshi>): AppData => ({ ...first(), oshis: [{ ...ryusei, ...p }] });
  assert.equal(charaTouched(first(), CHARA), false);
  // 起動した直後で、まだ写真が付いていないとき
  assert.equal(offerSwap({ ...withOshi({ photoUri: undefined, cutoutUri: undefined }), charaFiles: undefined }, CHARA), true);
  for (const p of [{ photoUri: 'file:///p/mine.jpg' }, { cutoutUri: 'file:///p/mine.png' }, { song: { title: 's' } }]) assert.equal(offerSwap(withOshi(p), CHARA), false, JSON.stringify(p));
  const d = first();
  assert.equal(offerSwap({ ...d, anniversaries: [...d.anniversaries, { ...d.anniversaries[0], id: 'mine' }] }, CHARA), false);
});

test('swapChara: 龍青 placed freely in the 2D room becomes the new oshi in the same place', () => {
  const at = { x: 0.3, y: 0.6, s: 1.2, r: 5 };
  const layers = [{ key: 'a', kind: 'oshi' as const, ref: 'ryusei', ...at }, { key: 'b', kind: 'cutout' as const, ref: 'ryusei', ...at }, { key: 'c', kind: 'item' as const, ref: 'prop-plant', ...at }];
  const { data } = swapChara({ ...first(), home: { oshiIds: ['ryusei'], props: [], layers } }, mine, 'ryusei');
  assert.deepEqual(data.home!.layers, [{ key: 'a', kind: 'oshi', ref: 'me', ...at }, { key: 'b', kind: 'oshi', ref: 'me', ...at }, layers[2]]);
  assert.deepEqual(data.home!.oshiIds, ['me']);
});

test('redrawing a prize is tried a few times across launches, then the old picture stays', () => {
  const uri = 'file:///p/a.png';
  const room = { wall: '#FFFFFF', floor: 'wood' as const, slots: { 'desk-1': { kind: 'gacha' as const, ref: uri } } };
  const d: AppData = { ...first(), home: { oshiIds: [], props: [], room3d: room }, gacha: { ...newGachaState(), oshiOwned: { ryusei: { 'badge-gold': 1 } }, art: { 'badge-gold:ryusei:x': uri } } };
  let saved = JSON.stringify(swapChara(d, mine, 'ryusei').data);
  let tried = 0;
  while (tried < 20) {
    // 開き直すたびに、保存したデータから考える
    const now = JSON.parse(saved) as AppData;
    if (!needsRedraw(now.gacha!.art, now.home!.room3d!).length) break;
    tried++;
    saved = JSON.stringify({ ...now, gacha: { ...now.gacha!, art: countRedraw(now.gacha!.art, uri) } });
  }
  assert.equal(tried, REDRAW_MAX);
  const end = JSON.parse(saved) as AppData;
  assert.deepEqual(end.home!.room3d!.slots['desk-1'], { kind: 'gacha', ref: uri });
  assert.deepEqual(prizeOfArt(end.gacha!.art, uri)?.oshiId, 'me');
  // 自分で飾り直せば、新しい絵になり、前の絵は片付く
  assert.deepEqual(rememberArt(end.gacha!.art, 'badge-gold:me:new', 'file:///p/b.png'), { art: { 'badge-gold:me:new': 'file:///p/b.png' }, old: [uri] });
});
