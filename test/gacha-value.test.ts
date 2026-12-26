import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_ITEMS, BDAY_ITEMS, DECO_ITEMS, GACHA_ITEMS, GACHA_SERIES, SHOP_ITEMS, seriesById, seriesPool, type GachaSeries } from '../src/lib/gacha/catalog.ts';
import {
  SHARD_COST,
  SHARD_GAIN,
  SHOP_ITEM_DIA,
  SHOP_SETS,
  buyShopSet,
  shopSetPrice,
  activeBanners,
  altarBgFor,
  altarFor,
  assignLegacyOwned,
  autoAltar,
  bagBadges,
  buyAltarBg,
  buyShopItem,
  collectionProgress,
  diamonds,
  exchangeItem,
  exchangeable,
  newGachaState,
  normalizeGachaState,
  ownedFor,
  pull,
  restoreGacha,
  setAltarBg,
  setAltarFor,
  type GachaState,
} from '../src/lib/gacha/engine.ts';

const today = '2026-12-22';
/** 決まった順に数を返す乱数 */
const seq = (xs: number[]) => {
  let i = 0;
  return () => xs[i++ % xs.length];
};
const isErr = <T,>(v: T | string): v is string => typeof v === 'string';

test('かけら: 同じ推しで2枚目からかけらになり、ダブり自体も残る', () => {
  let s: GachaState = { ...newGachaState(), tickets: 5 };
  // rng 0 → R、R の最初のアイテム
  const a = pull(s, 1, { today, rng: () => 0, oshiId: 'a' });
  assert.ok(!isErr(a));
  assert.equal(a.results[0].isNew, true);
  assert.equal(a.results[0].shards, undefined);
  s = a.state;
  const b = pull(s, 1, { today, rng: () => 0, oshiId: 'a' });
  assert.ok(!isErr(b));
  assert.equal(b.results[0].isNew, false);
  assert.equal(b.results[0].shards, SHARD_GAIN[0]);
  assert.equal(b.state.shards, SHARD_GAIN[0]);
  const id = b.results[0].item.id;
  assert.equal(b.state.owned[id], 2);
  assert.equal(ownedFor(b.state, 'a')[id], 2);
});

test('推しごと: 別の推しで同じアイテムは新しく、かけらにならない', () => {
  const s: GachaState = { ...newGachaState(), tickets: 5 };
  const a = pull(s, 1, { today, rng: () => 0, oshiId: 'a' });
  assert.ok(!isErr(a));
  const b = pull(a.state, 1, { today, rng: () => 0, oshiId: 'b' });
  assert.ok(!isErr(b));
  assert.equal(b.results[0].isNew, true);
  assert.equal(b.state.shards ?? 0, 0);
  const id = a.results[0].item.id;
  assert.equal(ownedFor(b.state, 'a')[id], 1);
  assert.equal(ownedFor(b.state, 'b')[id], 1);
  assert.equal(b.state.owned[id], 2);
  assert.equal(collectionProgress(b.state, GACHA_ITEMS, 'a').have, 1);
  assert.equal(collectionProgress(b.state, GACHA_ITEMS, 'c').have, 0);
});

test('推しごと: 以前のデータはホームの推しのものになり、ダブりはかけらになる（ダブりは残る）', () => {
  const old = { tickets: 3, owned: { 'frame-basic': 3, 'frame-aurora': 2, 'badge-gold': 1 }, pity: 2, total: 6, altar: ['frame-aurora', null, null, null, null, null, null, null, null], paid: 0, free: 100 };
  const s = assignLegacyOwned(old, 'ryusei');
  assert.deepEqual(ownedFor(s, 'ryusei'), old.owned);
  assert.deepEqual(ownedFor(s, 'other'), {});
  assert.equal(altarFor(s, 'ryusei')[0], 'frame-aurora');
  assert.equal(altarFor(s, 'other')[0], null);
  assert.equal(s.shards, 2 * SHARD_GAIN[0] + 1 * SHARD_GAIN[3]);
  assert.deepEqual(s.owned, old.owned);
  assert.equal(s.tickets, 3);
  assert.equal(s.pity, 2);
  assert.equal(diamonds(s), 100);
  // 2回目は何も変えない（かけらを二重に足さない）
  const again = assignLegacyOwned(s, 'other');
  assert.deepEqual(again, s);
  assert.equal(normalizeGachaState(s).shards, s.shards);
});

test('推しごと: 祭壇・痛バ・おまかせは推しごと', () => {
  let s = assignLegacyOwned({ ...newGachaState(), owned: { 'badge-gold': 2, 'frame-basic': 1 } }, 'a');
  s = setAltarFor(s, 'b', ['frame-basic', null, null, null, null, null, null, null, null]);
  assert.equal(altarFor(s, 'b')[0], 'frame-basic');
  assert.equal(altarFor(s, 'a')[0], null);
  assert.equal(bagBadges(s, ALL_ITEMS, 'a').length, 2);
  assert.equal(bagBadges(s, ALL_ITEMS, 'b').length, 0);
  assert.equal(autoAltar(s, ALL_ITEMS, 'a')[0], 'badge-gold');
  assert.equal(autoAltar(s, ALL_ITEMS, 'b')[0], null);
});

test('交換所: かけらで好きなアイテムと交換、足りなければ交換できない', () => {
  const pool = GACHA_ITEMS;
  const ur = GACHA_ITEMS.find((i) => i.rarity === 3)!;
  let s: GachaState = { ...newGachaState(), shards: SHARD_COST[3] - 1 };
  assert.equal(exchangeItem(s, ur.id, 'a', pool), 'no-shards');
  s = { ...s, shards: SHARD_COST[3] + 5 };
  const r = exchangeItem(s, ur.id, 'a', pool);
  assert.ok(!isErr(r));
  assert.equal(r.shards, 5);
  assert.equal(ownedFor(r, 'a')[ur.id], 1);
  assert.equal(r.owned[ur.id], 1);
  assert.equal(r.actions, 1);
  // 天井・引いた回数・ダイヤは変わらない
  assert.equal(r.total, s.total);
  assert.equal(r.pity, s.pity);
  assert.equal(diamonds(r), diamonds(s));
  // 開催していない弾・ショップのものは交換できない
  assert.equal(exchangeItem({ ...s, shards: 9999 }, BDAY_ITEMS[0].id, 'a', pool), 'not-exchangeable');
  assert.equal(exchangeItem({ ...s, shards: 9999 }, SHOP_ITEMS[0].id, 'a', [...pool, ...SHOP_ITEMS]), 'not-exchangeable');
});

test('ショップ: ふち色違いトレカはダイヤで確率なし、推しごとに1つ', () => {
  const it = SHOP_ITEMS[0];
  let s: GachaState = { ...newGachaState(), free: 100, paid: SHOP_ITEM_DIA };
  const r = buyShopItem(s, it.id, 'a');
  assert.ok(!isErr(r));
  assert.equal(diamonds(r), 100);
  assert.equal(r.free, 0); // 無償から先に使う
  assert.equal(ownedFor(r, 'a')[it.id], 1);
  assert.equal(buyShopItem({ ...r, free: 1000 }, it.id, 'a'), 'owned');
  const other = buyShopItem({ ...r, free: 1000 }, it.id, 'b');
  assert.ok(!isErr(other));
  assert.equal(buyShopItem({ ...r, free: 0, paid: 0 }, SHOP_ITEMS[1].id, 'a'), 'no-dia');
  assert.equal(buyShopItem(s, GACHA_ITEMS[0].id, 'a'), 'not-for-sale');
  s = r;
  assert.equal(s.actions, 1);
});

test('ショップ: 祭壇の背景は全推しで使え、持っていない背景は選べない', () => {
  let s: GachaState = { ...newGachaState(), free: 0, paid: 0 };
  assert.equal(altarBgFor(s, 'a'), 'wood');
  assert.equal(setAltarBg(s, 'a', 'night'), s);
  assert.equal(buyAltarBg(s, 'night'), 'no-dia');
  assert.equal(buyAltarBg(s, 'wood'), 'not-for-sale');
  const r = buyAltarBg({ ...s, free: 600 }, 'night');
  assert.ok(!isErr(r));
  assert.equal(diamonds(r), 100);
  assert.equal(buyAltarBg({ ...r, free: 999 }, 'night'), 'owned');
  s = setAltarBg(setAltarBg(r, 'a', 'night'), 'b', 'night');
  assert.equal(altarBgFor(s, 'a'), 'night');
  assert.equal(altarBgFor(s, 'b'), 'night');
  assert.equal(altarBgFor(s, 'c'), 'wood');
});

test('弾: 常設だけの日、誕生日から7日間は誕生日ガチャ（年またぎ・前年分も）', () => {
  assert.deepEqual(activeBanners('2026-06-01').map((b) => b.series.id), ['vol1', 'deco', 'studio']);
  const bd = [{ oshiId: 'a', date: '2000-06-01' }, { oshiId: 'b', date: '1999-12-30' }];
  const d1 = activeBanners('2026-06-01', bd);
  assert.deepEqual(d1.map((b) => [b.series.id, b.oshiId, b.until]), [['vol1', undefined, undefined], ['bday', 'a', '2026-06-07'], ['deco', undefined, undefined], ['studio', undefined, undefined]]);
  assert.equal(activeBanners('2026-06-07', bd).length, 4);
  assert.equal(activeBanners('2026-06-08', bd).length, 3);
  assert.equal(activeBanners('2026-05-31', bd).length, 3);
  // 12/30 生まれは翌年1/5まで
  const jan = activeBanners('2027-01-05', bd);
  assert.deepEqual(jan.map((b) => [b.series.id, b.oshiId, b.until]), [['vol1', undefined, undefined], ['bday', 'b', '2027-01-05'], ['deco', undefined, undefined], ['studio', undefined, undefined]]);
  assert.equal(activeBanners('2027-01-06', bd).length, 3);
  // 2/29 生まれは、うるう年でない年は 2/28 から
  assert.equal(activeBanners('2027-02-28', [{ oshiId: 'c', date: '2000-02-29' }]).length, 4);
});

test('弾: 期間限定・復刻は期間のあいだだけ、復刻は元の弾のアイテムが出る', () => {
  const lim: GachaSeries = { id: 'xmas', kind: 'limited', title: 'クリスマス', sub: '', featured: 'x', windows: [{ start: '2026-12-20', end: '2026-12-25' }] };
  const rev: GachaSeries = { id: 'xmas-r', kind: 'revival', title: '復刻', sub: '', featured: 'x', revivalOf: 'bday', windows: [{ start: '2027-12-20', end: '2027-12-25' }] };
  const list = [...GACHA_SERIES, lim, rev];
  assert.deepEqual(activeBanners('2026-12-22', [], list).map((b) => b.series.id), ['vol1', 'xmas', 'deco', 'studio']);
  assert.deepEqual(activeBanners('2026-12-26', [], list).map((b) => b.series.id), ['vol1', 'deco', 'studio']);
  assert.deepEqual(activeBanners('2027-12-20', [], list).map((b) => b.series.id), ['vol1', 'xmas-r', 'deco', 'studio']);
  assert.deepEqual(seriesPool(rev).map((i) => i.id), BDAY_ITEMS.map((i) => i.id));
  // ショップはガチャに出ない
  assert.deepEqual(seriesPool(seriesById('shop')!), []);
});

test('誕生日ガチャ: 第1弾＋お祝いグッズが出て、引いたものは誕生日の推しのもの。交換所にも並ぶ', () => {
  const banners = activeBanners('2026-06-02', [{ oshiId: 'a', date: '2000-06-01' }]);
  const bday = banners.find((b) => b.series.kind === 'birthday')!;
  const pool = seriesPool(bday.series);
  assert.equal(pool.length, GACHA_ITEMS.length + BDAY_ITEMS.length);
  // UR を出す（rng 0.99 → UR、最後のUR = お祝いのUR）
  const r = pull({ ...newGachaState(), tickets: 1 }, 1, { today: '2026-06-02', rng: seq([0.99, 0.99]), oshiId: bday.oshiId, pool });
  assert.ok(!isErr(r));
  assert.equal(r.results[0].item.id, 'bday-stage');
  assert.equal(ownedFor(r.state, 'a')['bday-stage'], 1);
  const ex = exchangeable(banners).map((i) => i.id);
  assert.ok(ex.includes('bday-stage'));
  assert.ok(!exchangeable(activeBanners('2026-06-20', [{ oshiId: 'a', date: '2000-06-01' }])).some((i) => i.id === 'bday-stage'));
  // 誕生日のグッズは、誕生日の推しにだけ交換できる
  assert.ok(exchangeable(banners, 'a').some((i) => i.id === 'bday-stage'));
  assert.ok(!exchangeable(banners, 'b').some((i) => i.id === 'bday-stage'));
  assert.equal(exchangeable(banners, 'b').length, GACHA_ITEMS.length + DECO_ITEMS.length);
});

test('引く弾にないレア度は近いレア度から出る', () => {
  const onlyR = GACHA_ITEMS.filter((i) => i.rarity === 0);
  const r = pull({ ...newGachaState(), tickets: 1 }, 1, { today, rng: () => 0.99, pool: onlyR });
  assert.ok(!isErr(r));
  assert.equal(r.results[0].item.rarity, 0);
});

test('復元: 推しごとの所持・背景はどちらも残り、交換したあとに古いバックアップを戻してもかけらは戻らない', () => {
  const backup = assignLegacyOwned({ ...newGachaState(), owned: { 'frame-basic': 2 }, total: 2 }, 'a');
  assert.equal(backup.shards, 1);
  // この端末：かけらを使って交換（引いた回数は同じ）
  let dev: GachaState = { ...backup, shards: SHARD_COST[0] };
  const ex = exchangeItem(dev, 'badge-gloss', 'a', GACHA_ITEMS);
  assert.ok(!isErr(ex));
  dev = ex;
  const r = restoreGacha(dev, backup)!;
  assert.equal(r.shards, 0);
  assert.equal(ownedFor(r, 'a')['badge-gloss'], 1);
  // 新しい機種（何もしていない）にバックアップを戻すと、かけら・所持・背景が戻る
  const withBg = buyAltarBg({ ...backup, free: 500 }, 'gold');
  assert.ok(!isErr(withBg));
  const fresh = restoreGacha(assignLegacyOwned(newGachaState(), 'x'), { ...withBg, actions: 1 })!;
  assert.equal(fresh.shards, 1);
  assert.deepEqual(fresh.cosmetics, ['gold']);
  assert.equal(ownedFor(fresh, 'a')['frame-basic'], 2);
  // ダイヤでショップを使ったあと、古いバックアップを戻してもダイヤは戻らない
  const shop = buyShopItem({ ...backup, free: SHOP_ITEM_DIA }, SHOP_ITEMS[0].id, 'a');
  assert.ok(!isErr(shop));
  const back = restoreGacha(shop, { ...backup, free: SHOP_ITEM_DIA })!;
  assert.equal(diamonds(back), 0);
  assert.equal(ownedFor(back, 'a')[SHOP_ITEMS[0].id], 1);
});

test('壊れた保存データでも、かけら・推しごとの数は数として読める', () => {
  const s = normalizeGachaState({ owned: {}, shards: '12', actions: 'x', oshiOwned: { a: { 'frame-basic': '2', bad: -1 }, b: 'oops' }, cosmetics: ['night', 3] });
  assert.equal(s.shards, 12);
  assert.equal(s.actions, 0);
  assert.deepEqual(s.oshiOwned, { a: { 'frame-basic': 2 } });
  assert.deepEqual(s.cosmetics, ['night']);
});

test('ショップのアイテムは id がほかと重ならず、すべてどこかの弾に入っている', () => {
  const ids = ALL_ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const it of ALL_ITEMS) assert.ok(seriesById(it.series), it.id);
});

test('誕生日カードの帯: 12文字を超える名前は2行に分け、30文字でも読める大きさにする', async () => {
  const { bdayNameLayout, splitName, textUnits, charUnits } = await import('../src/lib/gacha/text-fit.ts');
  const w = 225; // iPhone SE でめくったカードの幅
  const short = bdayNameLayout('水ノ都 龍青', w);
  assert.deepEqual(short.lines, ['水ノ都 龍青']);
  assert.equal(short.size, w * 0.075);
  const z12 = bdayNameLayout('あ'.repeat(12), w);
  assert.equal(z12.lines.length, 1);
  const z20 = bdayNameLayout('あ'.repeat(20), w);
  assert.equal(z20.lines.length, 2);
  assert.ok(z20.size >= 16, String(z20.size));
  const z30 = bdayNameLayout('あ'.repeat(30), w);
  assert.deepEqual(z30.lines.map((l) => l.length), [15, 15]);
  assert.ok(z30.size >= 12.8, String(z30.size));
  // 英字・半角カナの数え方
  assert.equal(charUnits('A'), 0.7);
  assert.equal(charUnits('ｱ'), 0.6);
  assert.equal(charUnits('あ'), 1);
  const en = bdayNameLayout('SEVENTEEN JEONGHAN', w);
  assert.deepEqual(en.lines, ['SEVENTEEN', 'JEONGHAN']);
  // 区切りは空白・（ を優先
  assert.deepEqual(splitName('星野ミカ（ほしのみか）'), ['星野ミカ', '（ほしのみか）']);
  // 小さい「ィ」や「ー」で行を始めない
  for (const name of ['星野ミカ（ほしのみか）オフィシャル推し活ネーム長めの例', 'あああああああああああああィシャル', 'ああああああああああああーーーーー']) {
    const [, second] = splitName(name);
    assert.ok(!/^[ィーッャ]/.test(second), second);
  }
  // どの名前も、使える幅を超えない
  for (const name of ['あ'.repeat(30), 'A'.repeat(30), 'ｾﾌﾞﾝﾃｨｰﾝ ｼﾞｮﾝﾊﾝ', '星野ミカ（ほしのみか）オフィシャル推し活ネーム長めの例', 'SEVENTEEN JEONGHAN']) {
    const l = bdayNameLayout(name, w);
    const limit = l.lines.length === 1 ? w * 0.8 : w * 0.86;
    for (const line of l.lines) assert.ok(l.size * textUnits(line) <= limit + 1e-9, `${name} / ${line}`);
  }
});

test('誕生日カードの帯: 絵文字の途中（つなぎ・肌の色・国旗）では行を分けない', async () => {
  const { graphemesFallback, graphemes, splitName, bdayNameLayout } = await import('../src/lib/gacha/text-fit.ts');
  const family = '👨\u200d👩\u200d👧\u200d👦';
  const flag = '🇯🇵';
  const skin = '👍🏽';
  const heart = '❤\ufe0f';
  const kana = 'か\u3099';
  for (const f of [graphemesFallback, graphemes]) {
    assert.deepEqual(f(`a${family}b`), ['a', family, 'b']);
    assert.deepEqual(f(`${flag}${flag}`), [flag, flag]);
    assert.deepEqual(f(`${skin}${heart}`), [skin, heart]);
    assert.deepEqual(f(`${kana}あ`), [kana, 'あ']);
  }
  // 国旗3つ（6文字の地域指示子）は 🇯🇵 🇰🇷 🇺🇸 に分かれる
  assert.deepEqual(graphemesFallback('🇯🇵🇰🇷🇺🇸'), ['🇯🇵', '🇰🇷', '🇺🇸']);
  // どこで分けても絵文字は壊れない
  const names = [
    `推し${family}${family}${family}ファミリーだいすき${flag}${flag}`,
    `${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}${flag}`,
    `ああああああ${skin}${skin}${skin}${skin}${skin}${skin}${skin}${skin}`,
    `ありがとう${heart}${heart}${heart}${heart}${heart}${heart}${heart}${heart}${heart}`,
  ];
  for (const name of names) {
    const [a, b] = splitName(name);
    assert.equal(a + b, name.replace(/^\s+|\s+$/g, ''), name);
    for (const part of [a, b]) {
      assert.ok(!/^[\u200d\ufe0f]/u.test(part) && !/\u200d$/u.test(part), part);
      assert.ok(!/^[\u{1F3FB}-\u{1F3FF}]/u.test(part), part);
      // 国旗の数（地域指示子）は偶数のまま
      assert.equal(([...part].filter((c) => /[\u{1F1E6}-\u{1F1FF}]/u.test(c)).length) % 2, 0, part);
    }
    assert.equal(bdayNameLayout(name, 225).lines.length, 2);
  }
});

test('ショップ: 3色セットは💎500、持っている色は除いて安いほうの値段', () => {
  const set = SHOP_SETS[0];
  assert.equal(SHOP_ITEM_DIA, 200);
  let s: GachaState = { ...newGachaState(), free: 500, paid: 0 };
  assert.deepEqual(shopSetPrice(s, set.id, 'a'), { dia: 500, missing: set.items });
  const r = buyShopSet(s, set.id, 'a');
  assert.ok(typeof r !== 'string');
  assert.equal(diamonds(r), 0);
  for (const id of set.items) assert.equal(ownedFor(r, 'a')[id], 1);
  assert.equal(buyShopSet({ ...r, free: 999 }, set.id, 'a'), 'owned');
  // 1色持っていれば残り2色ぶん（💎400）、2色なら💎200
  s = buyShopItem({ ...newGachaState(), free: 1000 }, set.items[0], 'b') as GachaState;
  assert.equal(shopSetPrice(s, set.id, 'b').dia, 400);
  const two = buyShopItem(s, set.items[1], 'b') as GachaState;
  assert.equal(shopSetPrice(two, set.id, 'b').dia, 200);
  // 足りなければ買えない
  assert.equal(buyShopSet({ ...newGachaState(), free: 499, paid: 0 }, set.id, 'c'), 'no-dia');
  // セットの色はすべてショップのトレカ
  for (const id of set.items) assert.ok(SHOP_ITEMS.some((i) => i.id === id));
});

test('推し活パス: 端末の時計を戻しても、毎日分を二度受け取れない', async () => {
  const { grantPurchase, claimPass, DIA_PRODUCTS, PASS_DAILY } = await import('../src/lib/gacha/engine.ts');
  const pass = DIA_PRODUCTS.find((p) => p.pass)!;
  let s = grantPurchase({ ...newGachaState(), free: 0, age: 'adult' }, pass.sku, '2026-12-10', '2026-12-10T01:00:00Z', 'tx1');
  const start = s.free ?? 0;
  // 翌日、さらに翌日に受け取る
  s = claimPass(s, '2026-12-11')!;
  s = claimPass(s, '2026-12-12')!;
  assert.equal(s.free, start + PASS_DAILY * 2);
  // 時計を前の日に戻しても、同じ日にしても受け取れない
  assert.equal(claimPass(s, '2026-12-11'), null);
  assert.equal(claimPass(s, '2026-12-10'), null);
  assert.equal(claimPass(s, '2026-12-12'), null);
  // 時計を戻して、また進めても、まだ受け取っていない日だけ受け取れる
  const next = claimPass(s, '2026-12-13');
  assert.ok(next);
  assert.equal(next.free, start + PASS_DAILY * 3);
  // 期限が切れたあとに新しく買えば、買った日の分を受け取れる（前の受け取り日に関係なく）
  const later = grantPurchase({ ...next, passUntil: '2026-12-20' }, pass.sku, '2027-01-05', '2027-01-05T01:00:00Z', 'tx2');
  assert.equal(later.passClaimed, '2027-01-05');
});

test('記念日: UR確定の配布はやめ、記念日の当日だけ「記念日ガチャ」が開き、URのアニバーサリーカードが景品になる', async () => {
  const { ANNIV_ITEMS } = await import('../src/lib/gacha/catalog.ts');
  const ann = [{ oshiId: 'a', date: '2020-08-10' }, { oshiId: 'b', date: '2019-02-29' }];
  // 当日だけ（前の日・次の日は出ない）
  assert.deepEqual(activeBanners('2027-08-10', [], GACHA_SERIES, ann).map((b) => [b.series.id, b.oshiId, b.until]), [['vol1', undefined, undefined], ['anniv', 'a', '2027-08-10'], ['deco', undefined, undefined], ['studio', undefined, undefined]]);
  assert.equal(activeBanners('2027-08-09', [], GACHA_SERIES, ann).length, 3);
  assert.equal(activeBanners('2027-08-11', [], GACHA_SERIES, ann).length, 2);
  // 2/29 の記念日は、うるう年でない年は 2/28
  assert.equal(activeBanners('2027-02-28', [], GACHA_SERIES, ann).some((b) => b.series.id === 'anniv' && b.oshiId === 'b'), true);
  // 誕生日ガチャと同じ日なら、誕生日 → 記念日の順
  const both = activeBanners('2027-08-10', [{ oshiId: 'a', date: '2000-08-08' }], GACHA_SERIES, ann);
  assert.deepEqual(both.map((b) => b.series.id), ['vol1', 'bday', 'anniv', 'deco', 'studio']);
  // 景品: 第1弾＋アニバーサリーカード（UR）。提供割合ではURが6種に
  const banner = activeBanners('2027-08-10', [], GACHA_SERIES, ann).find((b) => b.series.id === 'anniv')!;
  const pool = seriesPool(banner.series);
  assert.equal(pool.length, GACHA_ITEMS.length + ANNIV_ITEMS.length);
  assert.equal(ANNIV_ITEMS[0].rarity, 3);
  const { oddsTable } = await import('../src/lib/gacha/engine.ts');
  const ur = oddsTable(pool).find((r) => r.label === 'UR')!;
  assert.equal(ur.items.length, 6);
  assert.ok(Math.abs(ur.rate - 3) < 1e-9);
  // 確定はない: いちばん低い乱数ならR
  const low = pull({ ...newGachaState(), tickets: 1 }, 1, { today: '2027-08-10', anniversary: true, rng: () => 0, pool, oshiId: 'a' });
  assert.ok(!isErr(low));
  assert.equal(low.results[0].item.rarity, 0);
  // URが出ればアニバーサリーカードもありうる（URの最後）
  const hi = pull({ ...newGachaState(), tickets: 1 }, 1, { today: '2027-08-10', rng: seq([0.99, 0.99]), pool, oshiId: 'a' });
  assert.ok(!isErr(hi));
  assert.equal(hi.results[0].item.id, 'anniv-card');
  // 交換所: 記念日の当日、その推しにだけ
  assert.ok(exchangeable([banner], 'a').some((i) => i.id === 'anniv-card'));
  assert.ok(!exchangeable([banner], 'b').some((i) => i.id === 'anniv-card'));
  assert.ok(!exchangeable(activeBanners('2027-08-11', [], GACHA_SERIES, ann), 'a').some((i) => i.id === 'anniv-card'));
});

test('記念日: 以前にUR確定でURをもらった人のデータはそのまま（URも使った日の記録も消えない）', () => {
  const old = { tickets: 0, owned: { 'frame-aurora': 1 }, pity: 0, total: 1, annivDate: '2026-12-20', annivUsed: { x: '2026-12-20' }, annivDays: ['2026-12-20'], paid: 0, free: 0 };
  const s = assignLegacyOwned(old, 'a');
  assert.equal(ownedFor(s, 'a')['frame-aurora'], 1);
  assert.equal(s.annivDate, '2026-12-20');
  assert.deepEqual(s.annivDays, ['2026-12-20']);
  const r = pull({ ...s, tickets: 1 }, 1, { today: '2026-12-21', rng: () => 0, oshiId: 'a' });
  assert.ok(!isErr(r));
  assert.equal(ownedFor(r.state, 'a')['frame-aurora'], 1);
  assert.equal(r.state.annivDate, '2026-12-20');
});

test('無料ガチャ: 時計を戻しても、同じ日・前の日ではもう引けない（次の日からまた引ける）', async () => {
  const { canFree } = await import('../src/lib/gacha/engine.ts');
  const s = { ...newGachaState(), freeDate: '2027-03-10' };
  assert.equal(canFree(s, '2027-03-10'), false);
  assert.equal(canFree(s, '2027-03-09'), false);
  assert.equal(canFree(s, '2026-12-31'), false);
  assert.equal(canFree(s, '2027-03-11'), true);
  assert.equal(canFree(newGachaState(), '2027-03-10'), true);
});

test('記念日ガチャ: 記念日を追加・日付変更してから7日間は開かない（8日目の当日なら開く）', () => {
  const opened = (today: string, dateSetAt?: string) =>
    activeBanners(today, [], GACHA_SERIES, [{ oshiId: 'a', date: '2020-08-10', dateSetAt }]).some((b) => b.series.id === 'anniv');
  // 当日に日付を入れた・6日前に入れた → 開かない
  assert.equal(opened('2027-08-10', '2027-08-10'), false);
  assert.equal(opened('2027-08-10', '2027-08-04'), false);
  // 7日前に入れた → 開く。昔からある記念日（dateSetAt なし）も開く
  assert.equal(opened('2027-08-10', '2027-08-03'), true);
  assert.equal(opened('2027-08-10'), true);
  // 前の年に入れた記念日は開く
  assert.equal(opened('2027-08-10', '2026-12-01'), true);
});

test('記念日カードの文字: 記念日の名前と「◯周年」（今日の記念日を優先、年なしは名前だけ）', async () => {
  const { annivLabel } = await import('../src/lib/gacha/anniv-label.ts');
  const base = { oshiId: 'a', repeatYearly: true };
  const anns = [
    { ...base, kind: 'event', title: '初ライブ', date: '2022-05-05' },
    { ...base, kind: 'oshi-start', title: '推し始めた日', date: '2023-08-10' },
    { ...base, kind: 'birthday', title: '誕生日', date: '2000-01-01' },
    { ...base, oshiId: 'b', kind: 'debut', title: 'デビュー', date: '2010-01-01' },
  ];
  // 今日の記念日（推し始めた日）→ 3周年
  assert.equal(annivLabel(anns, 'a', '2026-08-10'), '推し始めた日 3周年');
  // 今日の記念日（初ライブ）が優先される
  assert.equal(annivLabel(anns, 'a', '2026-05-05'), '初ライブ 4周年');
  // 当日でなければ推し始めた日。まだ迎えていない年は数えない
  assert.equal(annivLabel(anns, 'a', '2026-08-09'), '推し始めた日 2周年');
  // 年なし・まだ1年たっていない → 名前だけ
  assert.equal(annivLabel([{ ...base, kind: 'event', title: '出会った日', date: '2000-04-01', noYear: true }], 'a', '2026-04-01'), '出会った日');
  assert.equal(annivLabel([{ ...base, kind: 'oshi-start', title: '推し始めた日', date: '2026-04-01' }], 'a', '2026-04-01'), '推し始めた日');
  // 誕生日だけ・ほかの推し → なし
  assert.equal(annivLabel(anns, 'c', '2026-08-10'), undefined);
  assert.equal(annivLabel([anns[2]], 'a', '2026-01-01'), undefined);
});

test('記念日カードの文字: 2/29 の記念日は、うるう年でない年の 2/28 にその記念日として数える', async () => {
  const { annivLabel } = await import('../src/lib/gacha/anniv-label.ts');
  const base = { oshiId: 'a', repeatYearly: true };
  const anns = [
    { ...base, kind: 'oshi-start', title: '推し始めた日', date: '2024-08-10' },
    { ...base, kind: 'event', title: '結婚記念日', date: '2020-02-29' },
  ];
  assert.equal(annivLabel(anns, 'a', '2027-02-28'), '結婚記念日 7周年');
  assert.equal(annivLabel(anns, 'a', '2028-02-29'), '結婚記念日 8周年');
  // うるう年の 2/28 はまだ当日ではない
  assert.equal(annivLabel(anns, 'a', '2028-02-28'), '推し始めた日 3周年');
});

test('記念日カードの文字: 当てた日の文字を残し、あとで見る日・2枚目では変わらない（前の版のカードは名前だけ）', async () => {
  const { annivLabel, annivCardLabel } = await import('../src/lib/gacha/anniv-label.ts');
  const { ANNIV_ITEMS } = await import('../src/lib/gacha/catalog.ts');
  const base = { oshiId: 'a', repeatYearly: true };
  const anns = [
    { ...base, kind: 'oshi-start', title: '推し始めた日', date: '2023-08-10' },
    { ...base, kind: 'event', title: '結婚記念日', date: '2020-05-05' },
  ];
  const pool = ANNIV_ITEMS;
  // 結婚記念日に当てる
  const r = pull({ ...newGachaState(), tickets: 2 }, 1, { today: '2027-05-05', oshiId: 'a', pool, cardText: annivLabel(anns, 'a', '2027-05-05') });
  assert.ok(typeof r !== 'string');
  assert.equal(r.state.annivCardText?.a, '結婚記念日 7周年');
  // 別の日・何年たっても同じ文字
  assert.equal(annivCardLabel(r.state.annivCardText, anns, 'a'), '結婚記念日 7周年');
  // 次の年に2枚目（ダブり）を当てても最初の文字のまま
  const r2 = pull(r.state, 1, { today: '2028-05-05', oshiId: 'a', pool, cardText: annivLabel(anns, 'a', '2028-05-05') });
  assert.ok(typeof r2 !== 'string');
  assert.equal(r2.state.annivCardText?.a, '結婚記念日 7周年');
  // ほかのグッズでは残さない
  const r3 = pull({ ...newGachaState(), tickets: 1 }, 1, { today: '2027-05-05', oshiId: 'a', cardText: 'x' });
  assert.ok(typeof r3 !== 'string');
  assert.equal(r3.state.annivCardText, undefined);
  // 交換所で交換しても残す
  const ex = exchangeItem({ ...newGachaState(), shards: 300 }, 'anniv-card', 'a', pool, annivLabel(anns, 'a', '2027-08-10'));
  assert.ok(typeof ex !== 'string');
  assert.equal(ex.annivCardText?.a, '推し始めた日 4周年');
  // 前の版のカード（文字を残していない）: 見る日で変わらない、優先順の記念日の名前だけ
  assert.equal(annivCardLabel(undefined, anns, 'a'), '推し始めた日');
  assert.equal(annivCardLabel({ b: 'x' }, anns, 'a'), '推し始めた日');
  // バックアップから戻しても残る
  const back = restoreGacha(newGachaState(), r.state);
  assert.equal(back?.annivCardText?.a, '結婚記念日 7周年');
  const merged = restoreGacha(ex, r.state);
  assert.ok(merged?.annivCardText?.a);
});
