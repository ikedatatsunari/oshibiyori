import { test } from 'node:test';
import assert from 'node:assert/strict';

import { canUndo, equip, equipArea, equipState, homeThemeOf, revertChange, roomOf, unequip, type EquipLog } from '../src/lib/equip.ts';
import { ALL_ITEMS, CATALOG_ITEMS, DECO_ITEMS, gachaItemById, type GachaItem } from '../src/lib/gacha/catalog.ts';
import { altarFor, newGachaState } from '../src/lib/gacha/engine.ts';
import { SLOTS } from '../src/lib/room3d.ts';
import { offerSwap, STARTER_THEME, starterRoom, swapChara } from '../src/lib/starter.ts';
import { FONTS } from '../src/lib/studio.ts';
import type { AppData, Oshi, SlotItem } from '../src/lib/types.ts';

const oshi = (id: string, name: string): Oshi => ({ id, name, colors: ['#FF5C9A'], createdAt: '2026-01-01', photoUri: `file:///${id}.jpg` });
const it = (id: string): GachaItem => gachaItemById(id)!;
const all = (list: GachaItem[]) => Object.fromEntries(list.map((i) => [i.id, 1]));

/** a がホームの推し。b のグッズも、着せ替えのアイテムも全部持っている人 */
const full = (p: Partial<AppData> = {}): AppData => ({
  version: 1,
  oshis: [oshi('a', 'あおい'), oshi('b', 'ひかり')],
  anniversaries: [],
  homeOshiId: 'a',
  gacha: { ...newGachaState(), owned: all(CATALOG_ITEMS), oshiOwned: { a: all(ALL_ITEMS), b: all(ALL_ITEMS) }, oshiAltar: {} },
  ...p,
});
const none = (): AppData => ({ ...full(), gacha: { ...newGachaState(), oshiOwned: {} } });

test('装備: 景品は全種類、その場で装備できて、元に戻すと元のデータと同じになる', () => {
  for (const item of CATALOG_ITEMS) {
    const d = full({ home: { oshiIds: [], props: [], room3d: { wall: '#FFE3EE', floor: 'wood', slots: {} } } });
    assert.equal(equipState(d, item, 'b').on, false, item.id);
    const r = equip(d, {}, item, 'b');
    assert.equal(equipState(r.data, item, 'b').on, true, item.id);
    assert.ok(canUndo(r.data, r.log, item, 'b'));
    const back = unequip(r.data, r.log, item, 'b');
    assert.equal(equipState(back.data, item, 'b').on, false, item.id);
    assert.deepEqual(back.log, {});
    // 値のない項目の有無だけは問わない（保存すると消える）
    if (equipArea(item) !== 'altar') assert.deepEqual(JSON.parse(JSON.stringify({ ...back.data, oshis: back.data.oshis.map((o) => ({ ...o, decor: undefined })) })), JSON.parse(JSON.stringify(d)), item.id);
    else assert.deepEqual(altarFor(back.data.gacha!, 'b'), altarFor(d.gacha!, 'b'));
  }
});

test('装備: 持っていない物・別の推しの物は、装備できない', () => {
  for (const item of CATALOG_ITEMS) {
    const d = none();
    assert.equal(equipState(d, item, 'a').blocked, 'not-owned', item.id);
    const r = equip(d, {}, item, 'a', 0);
    assert.equal(r.data, d);
    assert.deepEqual(r.log, {});
  }
  const d = none();
  d.gacha = { ...d.gacha!, owned: { 'badge-gold': 1 }, oshiOwned: { a: { 'badge-gold': 1 } } };
  assert.equal(equipState(d, it('badge-gold'), 'a').blocked, undefined);
  assert.equal(equipState(d, it('badge-gold'), 'b').blocked, 'not-owned');
});

test('装備: 装備しても、持ち物・ダイヤ・かけら・天井は変わらない', () => {
  let d = full();
  const before = { ...d.gacha!, oshiAltar: undefined };
  let log: EquipLog = {};
  for (const item of CATALOG_ITEMS) ({ data: d, log } = equip(d, log, item, 'a'));
  const after = { ...d.gacha!, oshiAltar: undefined };
  for (const k of ['owned', 'oshiOwned', 'paid', 'free', 'tickets', 'pity', 'total'] as const) assert.deepEqual(after[k], before[k], k);
});

test('祭壇: 引いた推しの祭壇の空いた枠に置き、ほかの推しの祭壇は変えない', () => {
  const d = full();
  d.gacha!.oshiAltar = { a: ['frame-basic', null, null, null, null, null, null, null, null], b: ['badge-gloss', null, null, null, null, null, null, null, null] };
  const r = equip(d, {}, it('cheki-sign'), 'b');
  assert.deepEqual(altarFor(r.data.gacha!, 'b').slice(0, 3), ['badge-gloss', 'cheki-sign', null]);
  assert.deepEqual(altarFor(r.data.gacha!, 'a'), altarFor(d.gacha!, 'a'));
});

test('祭壇: いっぱいなら、いちばんレア度の低い物と入れかえ、元に戻すと戻る。装備したばかりの物は残す', () => {
  const ids = ['frame-aurora', 'badge-aurora', 'cheki-sign', 'uchiwa-love', 'sticker-holo', 'frame-stars', 'badge-gloss', 'badge-gold', 'cheki-foil'];
  const d = full();
  d.gacha!.oshiAltar = { a: ids };
  const s = equipState(d, it('frame-basic'), 'a');
  assert.equal(s.replaces, it('badge-gloss').name);
  const one = equip(d, {}, it('frame-basic'), 'a');
  assert.equal(altarFor(one.data.gacha!, 'a')[6], 'frame-basic');
  // 次の1枚は、置いたばかりのRではなく、次に低いSSRと入れかわる
  const two = equip(one.data, one.log, it('uchiwa-look'), 'a');
  assert.equal(altarFor(two.data.gacha!, 'a')[6], 'frame-basic');
  assert.equal(altarFor(two.data.gacha!, 'a')[8], 'uchiwa-look');
  // 先に装備したほうから戻しても、あとの物は消えない
  const back = unequip(two.data, two.log, it('frame-basic'), 'a');
  assert.deepEqual(altarFor(back.data.gacha!, 'a'), [...ids.slice(0, 8), 'uchiwa-look']);
  assert.deepEqual(altarFor(unequip(back.data, back.log, it('uchiwa-look'), 'a').data.gacha!, 'a'), ids);
});

test('祭壇: 枠を選び直すと、置きかえた物は元の枠に戻る。何度動かしても1回で元に戻せる', () => {
  const ids = ['frame-aurora', 'badge-aurora', null, null, null, null, null, null, null];
  const d = full();
  d.gacha!.oshiAltar = { a: ids };
  let s = equip(d, {}, it('cheki-sign'), 'a');
  s = equip(s.data, s.log, it('cheki-sign'), 'a', 0);
  assert.deepEqual(altarFor(s.data.gacha!, 'a').slice(0, 3), ['cheki-sign', 'badge-aurora', null]);
  s = equip(s.data, s.log, it('cheki-sign'), 'a', 1);
  assert.deepEqual(altarFor(s.data.gacha!, 'a').slice(0, 3), ['frame-aurora', 'cheki-sign', null]);
  assert.deepEqual(altarFor(unequip(s.data, s.log, it('cheki-sign'), 'a').data.gacha!, 'a'), ids);
  // 前から飾ってあった物を動かすと、入れかわる（どちらも消えない）
  const m = equip(d, {}, it('frame-aurora'), 'a', 1);
  assert.deepEqual(altarFor(m.data.gacha!, 'a').slice(0, 2), ['badge-aurora', 'frame-aurora']);
  assert.deepEqual(altarFor(unequip(m.data, m.log, it('frame-aurora'), 'a').data.gacha!, 'a'), ids);
});

test('前から使っている物は「外す」で外れ、もう一度押すと同じ場所に戻る', () => {
  const d = full();
  d.gacha!.oshiAltar = { a: [null, null, null, null, 'cheki-sign', null, null, null, null] };
  assert.equal(canUndo(d, {}, it('cheki-sign'), 'a'), false);
  const off = unequip(d, {}, it('cheki-sign'), 'a');
  assert.equal(altarFor(off.data.gacha!, 'a')[4], null);
  const on = equip(off.data, off.log, it('cheki-sign'), 'a');
  assert.equal(altarFor(on.data.gacha!, 'a')[4], 'cheki-sign');
});

test('マイホーム: いっぱいでも、推しの写真・グッズ・景品には触らず、アイテムとだけ入れかえる', () => {
  const photo: SlotItem = { kind: 'oshi', ref: 'a' };
  const slots = Object.fromEntries(SLOTS.map((s) => [s.id, photo]));
  const home = (x: Record<string, SlotItem | undefined>) => ({ home: { oshiIds: [], props: [], room3d: { wall: '#FFE3EE', floor: 'wood' as const, slots: x } } });
  const packed = full(home(slots));
  assert.equal(equipState(packed, it('prop-bear'), 'a').blocked, 'full');
  assert.equal(equip(packed, {}, it('prop-bear'), 'a').data, packed);
  const d = full(home({ ...slots, 'desk-1': { kind: 'item', ref: 'st-star' }, 'desk-2': { kind: 'item', ref: 'prop-crystal' } }));
  const r = equip(d, {}, it('prop-bear'), 'a');
  assert.deepEqual(roomOf(r.data).slots, { ...slots, 'desk-1': { kind: 'item', ref: 'prop-bear' }, 'desk-2': { kind: 'item', ref: 'prop-crystal' } });
});

test('まだ部屋もホームも選んでいない人: 元に戻すと「選んでいない」に戻り、はじめの見た目がついて変わる', () => {
  for (const id of ['prop-camera', 'room-sakura', 'bg-starry', 'font-yomogi', 'fx-snow']) {
    const d = full();
    const r = equip(d, {}, it(id), 'a');
    const back = unequip(r.data, r.log, it(id), 'a').data;
    assert.equal(back.homeTheme, undefined, id);
    assert.equal(back.home?.room3d, undefined, id);
  }
  // はじめの部屋に置いてあった物はそのまま残る
  const d = full();
  const r = equip(d, {}, it('prop-camera'), 'a');
  for (const [k, v] of Object.entries(roomOf(d).slots)) assert.deepEqual(roomOf(r.data).slots[k], v);
});

test('ホーム: 背景とフォントは別々に変わり、続けて替えても順に戻せる', () => {
  let s = equip(full({ homeTheme: { bg: 'pastel', effect: 'snow' } }), {}, it('bg-starry'), 'a');
  s = equip(s.data, s.log, it('font-potta'), 'a');
  assert.deepEqual(homeThemeOf(s.data), { bg: 'pastel', effect: 'snow', bgItem: 'bg-starry', font: FONTS.find((f) => f.item === 'font-potta')!.id });
  s = equip(s.data, s.log, it('bg-gold'), 'a');
  assert.equal(canUndo(s.data, s.log, it('bg-starry'), 'a'), false);
  s = unequip(s.data, s.log, it('bg-gold'), 'a');
  assert.equal(s.data.homeTheme!.bgItem, 'bg-starry');
  s = unequip(s.data, s.log, it('bg-starry'), 'a');
  assert.equal(s.data.homeTheme!.bgItem, undefined);
  assert.equal(s.data.homeTheme!.effect, 'snow');
});

test('フレームとエフェクトは、ホームの推しにだけ付く。推しがいなければ使えない', () => {
  const r = equip(full(), {}, it('frame-gold'), 'b');
  assert.equal(r.data.oshis[0].decor?.frame, 'frame-gold');
  assert.equal(r.data.oshis[1].decor?.frame, undefined);
  const lonely = full({ oshis: [], homeOshiId: undefined });
  assert.equal(equipState(lonely, it('frame-gold'), 'ryusei').blocked, 'no-oshi');
  assert.equal(equip(lonely, {}, it('fx-snow'), 'ryusei').data, lonely);
});

test('エフェクト: 15種類とも、1回でホームの背景エフェクトと推しの画面の両方に使われる。外すと、選んであった無料のエフェクトに戻る', () => {
  const effects = DECO_ITEMS.filter((i) => i.deco === 'effect');
  assert.equal(effects.length, 15);
  for (const item of effects) {
    const d = full({ homeTheme: { bg: 'pastel', effect: 'rain' } });
    const { data } = equip(d, {}, item, 'a');
    assert.deepEqual(data.homeTheme, { bg: 'pastel', effect: 'rain', fxItem: item.id });
    assert.equal(data.oshis[0].decor?.effect, item.id);
    const off = unequip(data, {}, item, 'a').data;
    assert.equal(off.homeTheme!.fxItem, undefined);
    assert.equal(off.homeTheme!.effect, 'rain');
    assert.equal(off.oshis[0].decor?.effect, undefined);
  }
});

test('エフェクト: 前の版で推しの画面にだけ付けていた人も、押せばホームにも付き、元に戻すと推しの画面の分は残る', () => {
  const d = full({ homeTheme: { bg: 'oshi', effect: 'hearts' } });
  d.oshis[0].decor = { effect: 'fx-snow' };
  assert.equal(equipState(d, it('fx-snow'), 'a').on, false);
  assert.equal(equipState(d, it('fx-live'), 'a').replaces, it('fx-snow').name);
  const r = equip(d, {}, it('fx-snow'), 'a');
  assert.equal(r.data.homeTheme!.fxItem, 'fx-snow');
  const back = unequip(r.data, r.log, it('fx-snow'), 'a').data;
  assert.equal(homeThemeOf(back).fxItem, undefined);
  assert.equal(back.oshis[0].decor?.effect, 'fx-snow');
});

test('元に戻す: ほかの画面で変えたあとは、その変更を消さない。間に増えたダイヤも消えない', () => {
  const r = equip(full(), {}, it('bg-starry'), 'a');
  const later: AppData = { ...r.data, homeTheme: { ...r.data.homeTheme!, bgItem: undefined, bg: 'night' }, gacha: { ...r.data.gacha!, free: 9999 } };
  assert.equal(revertChange(later, Object.values(r.log)[0]), later);
  const rich: AppData = { ...r.data, gacha: { ...r.data.gacha!, free: 9999 } };
  assert.equal(unequip(rich, r.log, it('bg-starry'), 'a').data.gacha!.free, 9999);
});

test('着せ替えの種類は、どれもどこかに装備される', () => {
  assert.deepEqual([...new Set(DECO_ITEMS.map(equipArea))].sort(), ['bg', 'effect', 'font', 'frame', 'room', 'stage', 'template', 'theme', 'widget']);
});

/** 初回起動の人（龍青の見本のホーム）。着せ替えのアイテムと、龍青のグッズを全部当てた */
const CHARA = { id: 'ryusei', name: '水ノ都 龍青' };
const first = (): AppData => ({
  version: 1,
  starter: true,
  charaFiles: [oshi('ryusei', CHARA.name).photoUri!, 'file:///c.png'],
  oshis: [{ ...oshi('ryusei', CHARA.name), cutoutUri: 'file:///c.png', decor: { frame: 'frame-ryusei', effect: 'fx-sparkle' } }],
  anniversaries: [],
  home: { room: 'room-ryusei', oshiIds: [], props: [] },
  gacha: { ...newGachaState(), owned: all(CATALOG_ITEMS), oshiOwned: { ryusei: all(ALL_ITEMS) }, oshiAltar: {} },
});

test('初回の人: 装備しても見本の飾りは残り、元に戻すと見本のまま（保存もしない）に戻る。入れ替えのボタンも消えない', () => {
  for (const item of CATALOG_ITEMS) {
    const d = first();
    // 見本ですでに使っている物は、外すまで何もしない
    if (equipState(d, item, 'ryusei').on) continue;
    const r = equip(d, {}, item, 'ryusei');
    assert.equal(equipState(r.data, item, 'ryusei').on, true, item.id);
    assert.equal(offerSwap(r.data, CHARA), true, item.id);
    const { bgItem, font, fxItem, stageItem, ...rest } = homeThemeOf(r.data);
    assert.deepEqual({ ...rest, bgItem: STARTER_THEME.bgItem }, STARTER_THEME, item.id);
    assert.ok(bgItem && (equipArea(item) === 'font') === !!font);
    assert.equal(fxItem, equipArea(item) === 'effect' ? item.id : undefined);
    assert.equal(stageItem, equipArea(item) === 'stage' ? item.id : undefined);
    const [was, now] = [starterRoom(d.oshis, [], 'ryusei').slots, roomOf(r.data).slots];
    const changed = Object.keys(was).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(now[k]));
    assert.equal(changed.length, equipArea(item) === 'room' ? 1 : 0, item.id);
    // 龍青の写真・切り抜き・ちびキャラには触らない
    for (const k of changed) assert.ok(was[k]!.kind === 'item' && was[k]!.ref !== 'st-ryusei');
    const back = unequip(r.data, r.log, item, 'ryusei').data;
    assert.equal(back.homeTheme, undefined, item.id);
    assert.equal(back.home?.room3d, undefined, item.id);
  }
});

test('初回の人: 全部続けて装備しても、入れ替えのボタンは出たまま。自分で飾りを外したり色を替えたりすると消える', () => {
  let d = first();
  let log: EquipLog = {};
  for (const item of CATALOG_ITEMS) ({ data: d, log } = equip(d, log, item, 'ryusei'));
  assert.equal(offerSwap(d, CHARA), true);
  const room = roomOf(d);
  assert.equal(offerSwap({ ...d, home: { ...d.home!, room3d: { ...room, slots: { ...room.slots, 'floor-c': undefined } } } }, CHARA), false);
  assert.equal(offerSwap({ ...d, home: { ...d.home!, room3d: { ...room, wall: '#FFFFFF', theme: undefined } } }, CHARA), false);
  assert.equal(offerSwap({ ...d, homeTheme: { ...homeThemeOf(d), effect: 'snow' } }, CHARA), false);
});

test('初回の人: 装備してから自分の推しに入れ替えると、当てたフレーム・背景・部屋は残り、見本の枠は付かない', () => {
  let s = equip(first(), {}, it('frame-gold'), 'ryusei');
  s = equip(s.data, s.log, it('bg-starry'), 'ryusei');
  s = equip(s.data, s.log, it('prop-crystal'), 'ryusei');
  const next = swapChara(s.data, oshi('me', 'みお'), 'ryusei').data;
  assert.equal(next.oshis[0].decor?.frame, 'frame-gold');
  assert.equal(next.homeTheme!.bgItem, 'bg-starry');
  assert.ok(Object.values(roomOf(next).slots).some((v) => v?.ref === 'prop-crystal'));
  const plain = first();
  plain.gacha = newGachaState();
  assert.equal(swapChara(plain, oshi('me', 'みお'), 'ryusei').data.oshis[0].decor, undefined);
});
