import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ALL_ITEMS, CATALOG_ITEMS, DECO_ITEMS, GACHA_ITEMS, placeLabel, seriesById, seriesPool } from '../src/lib/gacha/catalog.ts';
import {
  adoptLoginItems,
  assignLegacyOwned,
  autoAltar,
  collectionProgress,
  DIA_TEN,
  exchangeItem,
  grantLogin,
  newGachaState,
  normalizeGachaState,
  oddsTable,
  ownedFor,
  PASS_DAILY,
  pull,
  restoreGacha,
  seeLoginNotice,
  SHARD_COST,
  SHARD_GAIN,
  type GachaState,
} from '../src/lib/gacha/engine.ts';
import { ITEM_USES, ITEMS, ownedItemIds } from '../src/lib/items.ts';
import { bonusOf, bonusWeek, FIRST_WEEK, LOGIN_BASE, nextTier, RATE_TIERS, recordLogin, restoreLogin, shouldShowLoginBonus, tierOf, tomorrowBonus } from '../src/lib/login-bonus.ts';
import { prizesOf } from '../src/lib/room-decor.ts';
import { applyRoomTheme, pruneRoom, ROOM_THEMES } from '../src/lib/room3d.ts';
import { restoreProgress } from '../src/lib/restore.ts';
import type { LoginState } from '../src/lib/types.ts';

const d = (y: number, m: number, day: number, h = 9, min = 0) => new Date(y, m - 1, day, h, min);
const deco = seriesPool(seriesById('deco')!);

/** start から、days に入っている日（0 = 初日）だけ開く */
function visit(days: number[], from?: LoginState, start = d(2026, 1, 1)) {
  let state = from;
  let sum = 0;
  const each: number[] = [];
  for (const n of days) {
    const r = recordLogin(state, new Date(start.getFullYear(), start.getMonth(), start.getDate() + n, 9))!;
    state = r.state;
    sum += r.bonus.dia;
    each.push(r.bonus.dia);
  }
  return { state: state!, sum, each };
}
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

test('counts once a day and keeps the streak; the clock going back gives nothing', () => {
  let s = recordLogin(undefined, d(2026, 12, 22))!.state;
  assert.equal(recordLogin(s, d(2026, 12, 22, 23)), null);
  s = recordLogin(s, d(2026, 12, 23))!.state;
  assert.deepEqual([s.total, s.streak], [2, 2]);
  assert.equal(recordLogin(s, d(2026, 12, 22)), null);
  assert.equal(recordLogin(s, d(2026, 12, 23)), null);
  assert.ok(recordLogin(s, d(2026, 12, 24)));
});

test('clock forward: each skipped-ahead day pays once, then nothing until that date passes', () => {
  const ahead = visit([0, 1, 2, 3]);
  assert.equal(recordLogin(ahead.state, d(2026, 1, 2)), null);
  assert.equal(recordLogin(ahead.state, d(2026, 1, 4)), null);
  assert.equal(ahead.sum, visit([0, 1, 2, 3]).sum);
});

test('midnight and month end count as the next day', () => {
  const s = recordLogin(undefined, d(2026, 12, 31, 23, 59))!.state;
  const r = recordLogin(s, d(2027, 1, 1, 0, 0))!;
  assert.deepEqual([r.state.streak, r.missed, r.state.last], [2, 0, '2027-01-01']);
});

test('first week pays one 10-pull, even with days off', () => {
  assert.equal(visit(range(0, 7)).sum, DIA_TEN);
  assert.equal(visit([0, 3, 4, 9, 20, 21, 40]).sum, DIA_TEN);
  assert.deepEqual(visit(range(0, 7)).each, [...FIRST_WEEK]);
});

test('from day 8 the rate follows the streak, and milestones are added once', () => {
  const { each } = visit(range(0, 40));
  assert.equal(each[7], 30); // 8日目
  assert.equal(each[9], 330); // 10日目の節目
  assert.equal(each[13], 35); // 連続14日
  assert.equal(each[29], 540); // 連続30日・節目
  assert.equal(each[30], 40);
  for (const t of RATE_TIERS) assert.ok(Number.isInteger(LOGIN_BASE * t.rate), 'ダイヤが端数にならない');
  assert.ok(Math.max(...RATE_TIERS.map((t) => LOGIN_BASE * t.rate)) < PASS_DAILY, '毎日の分はダイヤパスより少ない');
});

test('totals for a month and a year (figures in the report)', () => {
  assert.equal(visit(range(0, 30)).sum, 2580);
  assert.equal(visit(range(0, 365)).sum, 20480);
});

test('a day off lowers the rate by one step per day, not to the start', () => {
  const long = visit(range(0, 40)).state;
  assert.equal(tierOf(long.rateDays!), 4);
  const one = recordLogin(long, d(2026, 1, 1 + 41))!;
  assert.deepEqual([one.missed, one.state.streak, one.bonus.tier, one.bonus.dia], [1, 1, 3, 35]);
  const two = recordLogin(long, d(2026, 1, 1 + 42))!;
  assert.equal(two.bonus.tier, 2);
  assert.equal(recordLogin(long, d(2026, 6, 1))!.bonus.tier, 0);
  // 休んだあとも、続ければまた上がる
  assert.equal(nextTier(one.state.rateDays!)!.inDays, 16);
  const low = visit([0, 1]).state;
  assert.equal(recordLogin(low, d(2026, 1, 4))!.state.rateDays, 1);
});

test('saved data from the previous version: joins at its own day and keeps its streak rate', () => {
  const old: LoginState = { total: 40, streak: 20, last: '2026-12-25', owned: ['st-star'] };
  const r = recordLogin(old, d(2026, 12, 26))!;
  assert.deepEqual([r.bonus.firstWeek, r.bonus.dia, r.state.rateDays, r.state.owned], [undefined, 35, 21, ['st-star']]);
  const early = recordLogin({ total: 4, streak: 2, last: '2026-12-25', owned: [] }, d(2026, 12, 26))!;
  assert.equal(early.bonus.firstWeek, 5);
});

test('broken numbers do not become NaN', () => {
  const r = recordLogin({ total: NaN, streak: null as unknown as number, last: '2026-12-25', owned: [] }, d(2026, 12, 26))!;
  assert.deepEqual([r.state.total, r.state.streak, r.bonus.dia], [1, 1, 100]);
});

test('the screen shows the same amounts that are paid', () => {
  let s = visit([0]).state;
  for (let n = 1; n < 60; n++) {
    const said = tomorrowBonus(s).dia;
    const shown = bonusWeek(s.total, s.rateDays!).find((x) => x.day === s.total + 1);
    const r = recordLogin(s, d(2026, 1, 1 + n))!;
    assert.equal(r.bonus.dia, said);
    if (shown) assert.equal(shown.bonus!.dia, r.bonus.dia);
    assert.deepEqual(bonusOf(r.state.total, r.state.rateDays!), r.bonus);
    s = r.state;
  }
  assert.deepEqual(bonusWeek(10, 10).map((x) => x.state), ['done', 'done', 'today', 'next', 'next', 'next', 'next']);
  assert.equal(bonusWeek(10, 10)[0].day, 8);
});

test('grantLogin: free diamonds once a day, shown until seen', () => {
  const s = grantLogin({ ...newGachaState(), free: 0 }, '2026-12-26', 100);
  assert.deepEqual([s.free, s.paid, s.loginNotice?.unseen], [100, 0, true]);
  assert.equal(grantLogin(s, '2026-12-26', 100), s);
  assert.equal(seeLoginNotice(s).loginNotice?.unseen, false);
});

/* ───────── アイテム → ガチャ ───────── */

test('every item is either a starter or a prize, with unique ids', () => {
  assert.equal(DECO_ITEMS.length + ITEMS.filter((i) => i.basic).length, ITEMS.length);
  assert.equal(ITEMS.filter((i) => i.type !== 'widget').length, 101); // ウィジェットの10種は widget-skin.test.ts
  const ids = CATALOG_ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const r of [0, 1, 2, 3]) assert.ok(DECO_ITEMS.some((i) => i.rarity === r));
  // はじめから、部屋・フレーム・背景・スタンプ・インテリアを1つ以上使える
  const start = ownedItemIds({});
  for (const t of ['room', 'frame', 'background', 'sticker', 'prop']) assert.ok(ITEMS.some((i) => i.type === t && start.includes(i.id)), t);
});

test('odds: rarity rates are unchanged and the first series still has only its 20 goods', () => {
  for (const pool of [GACHA_ITEMS, deco, seriesPool(seriesById('studio')!)]) {
    const t = oddsTable(pool);
    assert.deepEqual(t.map((x) => Math.round(x.rate * 1e6) / 1e6), [55, 30, 12, 3]);
    const sum = t.flatMap((x) => x.items).reduce((a, x) => a + x.rate, 0);
    assert.ok(Math.abs(sum - 100) < 1e-9);
  }
  assert.equal(seriesPool(seriesById('vol1')!).length, 20);
  assert.equal(deco.filter((i) => i.deco !== 'widget').length, 52);
});

test('a won item is shared by all oshi, usable at once, and duplicates become shards', () => {
  const rng = () => 0; // R の1つめ
  const first = pull({ ...newGachaState(), freeDate: 'x', oshiOwned: {} }, 1, { rng, today: '2026-12-26', oshiId: 'a', pool: deco });
  if (first === 'no-tickets') return assert.fail();
  const id = first.results[0].item.id;
  assert.equal(first.results[0].isNew, true);
  assert.ok(ownedItemIds({ gacha: first.state }).includes(id));
  assert.equal(ownedFor(first.state, 'b')[id], 1);
  assert.equal(first.state.oshiOwned?.a?.[id], undefined);
  const again = pull(first.state, 1, { rng, today: '2026-12-26', oshiId: 'b', pool: deco });
  if (again === 'no-tickets') return assert.fail();
  assert.equal(again.results[0].isNew, false);
  assert.equal(again.results[0].shards, SHARD_GAIN[0]);
  // 祭壇・部屋の景品には並ばない
  assert.equal(autoAltar(again.state, ALL_ITEMS, 'a')[0], null);
  assert.equal(prizesOf(again.state, 'a').length, 0);
});

test('10 pulls guarantee SSR or better in the item series too', () => {
  const r = pull({ ...newGachaState(), oshiOwned: {} }, 10, { rng: () => 0, today: '2026-12-26', oshiId: 'a', pool: deco });
  if (r === 'no-tickets') return assert.fail();
  assert.ok(r.results.some((x) => x.item.rarity >= 2));
  assert.ok(r.results.every((x) => x.item.type === 'deco'));
});

test('exchange: an item can be taken with shards and is shared', () => {
  const s: GachaState = { ...newGachaState(), oshiOwned: {}, shards: SHARD_COST[3] };
  const r = exchangeItem(s, 'room-stage', 'a', deco);
  if (typeof r === 'string') return assert.fail(r);
  assert.equal(r.shards, 0);
  assert.equal(ownedFor(r, 'b')['room-stage'], 1);
});

test('items from the old login bonus stay, are not shared out per oshi, and count as owned in the gacha', () => {
  const login = { owned: ['st-ryusei', 'st-star', 'room-stage', 'unknown-item'] };
  const g = adoptLoginItems(assignLegacyOwned({ ...newGachaState(), owned: { 'badge-gold': 1 }, oshiOwned: undefined }, 'a'), login.owned);
  assert.equal(adoptLoginItems(g, login.owned), g);
  for (const id of ['st-ryusei', 'st-star', 'room-stage']) assert.ok(ownedItemIds({ login, gacha: g }).includes(id), id);
  assert.equal(g.owned['st-star'], 1);
  assert.equal(g.owned['st-ryusei'], undefined);
  assert.deepEqual(g.oshiOwned, { a: { 'badge-gold': 1 } });
  assert.equal(collectionProgress(g, deco, 'zzz').have, 2);
  // 読み込み直しても同じ
  const saved = normalizeGachaState(JSON.parse(JSON.stringify(g)));
  assert.equal(ownedFor(saved, 'b')['room-stage'], 1);
  // 分ける前のデータに着せ替えが入っていても、推しのものにはしない
  assert.deepEqual(assignLegacyOwned({ ...newGachaState(), owned: { 'st-star': 1 } }, 'a').oshiOwned, {});
});

/* ───────── 復元 ───────── */

test('restoreLogin: no second first week, no lost items, and the streak joins across phones', () => {
  const backup: LoginState = { total: 50, streak: 20, rateDays: 20, last: '2026-12-25', owned: ['st-star'] };
  // 新しい機種で次の日に1回開いてから復元
  const phone = restoreLogin({ total: 1, streak: 1, rateDays: 1, last: '2026-12-26', owned: ['st-mic'] }, backup)!;
  assert.deepEqual([phone.total, phone.streak, phone.rateDays, phone.last], [50, 21, 21, '2026-12-26']);
  assert.deepEqual(phone.owned.sort(), ['st-mic', 'st-star']);
  // 1日あいていたら、つながらない
  assert.equal(restoreLogin({ total: 1, streak: 1, rateDays: 1, last: '2026-12-27', owned: [] }, backup)!.streak, 1);
  // 古いバックアップに戻しても、はじめの7日には戻らない
  const now: LoginState = { total: 9, streak: 9, rateDays: 9, last: '2026-12-26', owned: [] };
  const back = restoreLogin(now, { total: 1, streak: 1, last: '2026-12-18', owned: ['st-star'] })!;
  assert.deepEqual([back.total, back.streak, back.rateDays], [9, 9, 9]);
  assert.equal(recordLogin(back, d(2026, 12, 26)), null);
  assert.equal(restoreLogin(undefined, backup)!.total, 50);
  assert.equal(restoreLogin(now, undefined)!.total, 9);
  assert.equal(restoreLogin(undefined, undefined), undefined);
});

test('restore: won items from both sides stay; today is paid once', () => {
  const oshis = [{ id: 'a' }] as never;
  const today = '2026-12-26';
  const g0: GachaState = { ...newGachaState(), oshiOwned: {}, free: 700, total: 5, owned: { 'st-mic': 1 }, loginNotice: { date: '2026-12-25', dia: 30 } };
  const backup = { oshis, login: { total: 20, streak: 5, last: '2026-12-25', owned: ['st-star'] }, gacha: g0 };
  const login = recordLogin(backup.login, d(2026, 12, 26))!;
  const device = { oshis, login: login.state, gacha: { ...grantLogin(g0, today, login.bonus.dia), owned: { 'st-mic': 1, 'room-stage': 1 } } };
  const r = restoreProgress(device, backup, today, 'ryusei');
  assert.equal(r.gacha.free, 700 + login.bonus.dia);
  for (const id of ['st-star', 'st-mic', 'room-stage']) assert.ok(ownedItemIds(r).includes(id), id);
  // もう一度戻しても増えない
  assert.equal(restoreProgress({ oshis, ...r }, backup, today, 'ryusei').gacha.free, r.gacha.free);
  assert.ok(restoreGacha(undefined, undefined) === undefined);
});

test('room items change the room without moving what is placed', () => {
  assert.deepEqual(Object.keys(ROOM_THEMES).sort(), ITEMS.filter((i) => i.type === 'room').map((i) => i.id).sort());
  const room = { wall: '#FFE3EE', floor: 'wood' as const, slots: { 'floor-c': { kind: 'item' as const, ref: 'prop-bear' } } };
  const r = applyRoomTheme(room, 'room-stage');
  assert.deepEqual([r.theme, r.floor, r.slots], ['room-stage', 'night', room.slots]);
  assert.equal(pruneRoom(r, [], []).theme, 'room-stage');
});

test('every item prize says where it is used; oshi goods do not', () => {
  for (const it of deco) assert.equal(placeLabel(it), `使う場所：${ITEM_USES[it.deco!]}`);
  for (const it of ALL_ITEMS) assert.equal(placeLabel(it), undefined);
});

test('初回起動: 受け取り画面は、チュートリアルと推しの登録が終わってタブの画面に戻ってから1回だけ出る', () => {
  const r = recordLogin(undefined, d(2026, 12, 26))!;
  const gacha = grantLogin(newGachaState(), '2026-12-26', r.bonus.dia, r.missed);
  const first = { oshis: [{ id: 'ryusei', name: '龍青', colors: [], createdAt: '' }], login: r.state, gacha };
  assert.equal(shouldShowLoginBonus(first, true), false, 'チュートリアルの間');
  const done = { ...first, tutorialDone: true };
  assert.equal(shouldShowLoginBonus(done, false), false, '推しの登録画面が開いている間');
  assert.equal(shouldShowLoginBonus(done, true), true, 'スキップしたとき・登録から戻ったとき');
  assert.equal(shouldShowLoginBonus({ ...done, gacha: seeLoginNotice(gacha) }, true), false, '受け取ったあと');
});

test('アプリを開いたまま日付が変わっても、編集画面の上には出さず、戻ってから出す', () => {
  const day1 = recordLogin(undefined, d(2026, 12, 26))!;
  const seen = seeLoginNotice(grantLogin(newGachaState(), '2026-12-26', day1.bonus.dia, 0));
  const day2 = recordLogin(day1.state, d(2026, 12, 27))!;
  const data = { oshis: [{ id: 'a', name: 'a', colors: [], createdAt: '' }], tutorialDone: true, login: day2.state, gacha: grantLogin(seen, '2026-12-27', day2.bonus.dia, day2.missed) };
  assert.equal(shouldShowLoginBonus(data, false), false);
  assert.equal(shouldShowLoginBonus(data, true), true);
});
