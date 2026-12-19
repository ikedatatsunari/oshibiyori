import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GACHA_ITEMS, GACHA_RARITIES } from '../src/lib/gacha/catalog.ts';
import {
  DIA_PRODUCTS,
  adsLeft,
  annivBonusDay,
  annivNoBonusReason,
  autoAltar,
  bagBadges,
  canBuy,
  claimAnnivTickets,
  claimPass,
  diamonds,
  grantAd,
  grantLogin,
  grantPurchase,
  loginDiamonds,
  payFor,
  formatRate,
  newGachaState,
  normalizeGachaState,
  oddsTable,
  pull,
  rollRarity,
  startAnnivDay,
  type GachaState,
} from '../src/lib/gacha/engine.ts';

// 再現できる乱数
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}
const ok = (r: ReturnType<typeof pull>) => {
  assert.notEqual(typeof r, 'string');
  return r as Exclude<typeof r, string>;
};

test('rates add up to 100 and every rarity has items', () => {
  assert.equal(GACHA_RARITIES.reduce((a, r) => a + r.rate, 0), 100);
  for (let i = 0; i < 4; i++) assert.ok(GACHA_ITEMS.some((it) => it.rarity === i));
  const t = oddsTable();
  const sum = t.flatMap((r) => r.items).reduce((a, x) => a + x.rate, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9);
});

test('rollRarity follows rates roughly', () => {
  const rng = seeded(7);
  const n = [0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) n[rollRarity(rng)]++;
  assert.ok(Math.abs(n[0] / 20000 - 0.55) < 0.02);
  assert.ok(Math.abs(n[3] / 20000 - 0.03) < 0.01);
});

test('floor never gives lower rarity', () => {
  const rng = seeded(3);
  for (let i = 0; i < 2000; i++) assert.ok(rollRarity(rng, 2) >= 2);
});

test('daily free pull, then tickets, then no-tickets', () => {
  let s: GachaState = { ...newGachaState(), tickets: 1, free: 0 };
  s = ok(pull(s, 1, { today: '2026-12-18', rng: seeded(1) })).state;
  assert.equal(s.tickets, 1);
  assert.equal(s.freeDate, '2026-12-18');
  s = ok(pull(s, 1, { today: '2026-12-18', rng: seeded(2) })).state;
  assert.equal(s.tickets, 0);
  assert.equal(pull(s, 1, { today: '2026-12-18' }), 'no-tickets');
  assert.notEqual(typeof pull(s, 1, { today: '2026-12-19' }), 'string');
});

test('10-pull always has SSR or better', () => {
  for (let seed = 1; seed < 300; seed++) {
    const r = ok(pull({ ...newGachaState(), tickets: 10 }, 10, { today: 'x', rng: seeded(seed) }));
    assert.equal(r.results.length, 10);
    assert.ok(r.results.some((x) => x.item.rarity >= 2));
    assert.equal(r.state.tickets, 0);
  }
});

test('pity: 10th single pull without SSR is SSR or better', () => {
  const alwaysLow = () => 0; // いつもR
  let s: GachaState = { ...newGachaState(), tickets: 100 };
  for (let i = 0; i < 9; i++) {
    const r = ok(pull(s, 1, { today: `d${i}`, rng: alwaysLow }));
    assert.equal(r.results[0].item.rarity, 0);
    s = r.state;
  }
  assert.equal(s.pity, 9);
  const r = ok(pull(s, 1, { today: 'd9', rng: alwaysLow }));
  assert.ok(r.results[0].item.rarity >= 2);
  assert.equal(r.state.pity, 0);
});

test('anniversary: first pull of the day is UR, tickets once a day', () => {
  const s = newGachaState();
  const r = ok(pull(s, 1, { today: '2027-07-07', anniversary: true, rng: () => 0 }));
  assert.equal(r.results[0].item.rarity, 3);
  const r2 = ok(pull({ ...r.state, tickets: 5 }, 1, { today: '2027-07-07', anniversary: true, rng: () => 0 }));
  assert.equal(r2.results[0].item.rarity, 0);
  const c = claimAnnivTickets(s, '2027-07-07', true);
  assert.equal(c?.tickets, s.tickets + 10);
  assert.equal(claimAnnivTickets(c!, '2027-07-07', true), null);
});

test('new flag, altar and bag', () => {
  const s: GachaState = { ...newGachaState(), owned: { 'badge-gloss': 3, 'badge-gold': 1, 'frame-aurora': 1 } };
  const altar = autoAltar(s);
  assert.equal(altar.length, 9);
  assert.equal(altar[0], 'frame-aurora');
  assert.equal(altar[3], null);
  assert.equal(bagBadges(s).length, 4);
  assert.equal(bagBadges(s)[0].id, 'badge-gold');
  const r = ok(pull({ ...newGachaState(), owned: {} }, 1, { today: 'a', rng: () => 0 }));
  assert.equal(r.results[0].isNew, true);
});

test('diamonds pay after free and tickets, free diamonds first', () => {
  let s: GachaState = { ...newGachaState(), tickets: 0, free: 50, paid: 100 };
  s = ok(pull(s, 1, { today: 'd', rng: () => 0 })).state; // 無料
  const r = ok(pull(s, 1, { today: 'd', rng: () => 0 }));
  assert.equal(r.pay, 'diamond');
  assert.equal(r.state.free, 0);
  assert.equal(r.state.paid, 50);
  assert.equal(payFor(r.state, 1, 'd'), null);
  assert.equal(payFor({ ...r.state, free: 1000 }, 10, 'd'), 'diamond');
});

test('login diamonds: daily, weekly streak, milestones, once a day', () => {
  assert.equal(loginDiamonds(2, 2).dia, 20);
  assert.equal(loginDiamonds(7, 7).dia, 120);
  assert.equal(loginDiamonds(10, 1).dia, 320);
  const s = grantLogin({ ...newGachaState(), free: 0 }, '2026-12-18', 2, 2);
  assert.equal(s.free, 20);
  assert.equal(grantLogin(s, '2026-12-18', 2, 2), s);
});

test('ads: 3 a day', () => {
  let s: GachaState = { ...newGachaState(), free: 0 };
  for (let i = 0; i < 3; i++) s = grantAd(s, 'd')!;
  assert.equal(s.free, 45);
  assert.equal(adsLeft(s, 'd'), 0);
  assert.equal(grantAd(s, 'd'), null);
  assert.equal(adsLeft(s, 'e'), 3);
});

test('purchase: age, monthly limit, first bonus, pass', () => {
  const p = { sku: 'jp.oshikinenbi.app.dia.4', yen: 1980, paid: 1250, free: 0, label: '' };
  let s: GachaState = { ...newGachaState(), free: 0 };
  assert.equal(canBuy(s, p, '2026-12-18'), 'need-age');
  s = { ...s, age: 'u16' };
  assert.equal(canBuy(s, p, '2026-12-18'), 'ok');
  s = grantPurchase(s, p.sku, '2026-12-18', '2026-12-18T10:00');
  assert.equal(s.paid, 1250);
  assert.equal(s.free, 1250); // 初回ボーナス
  s = grantPurchase(s, p.sku, '2026-12-18', '2026-12-18T10:01', 'tx2');
  assert.equal(s.free, 1250);
  assert.equal(grantPurchase(s, p.sku, '2026-12-18', '2026-12-18T10:02', 'tx2'), s); // 同じ取引は1回だけ
  assert.equal(diamonds(s), 3750);
  assert.equal(canBuy(s, p, '2026-12-18'), 'limit'); // 3,960円 + 1,980円 > 5,000円
  assert.equal(canBuy(s, p, '2027-01-01'), 'ok');
  s = grantPurchase(s, 'jp.oshikinenbi.app.pass30', '2026-12-18', 'x');
  assert.equal(s.passUntil, '2027-01-16');
  const c = claimPass(s, '2026-12-18')!;
  assert.equal(c.free! - s.free!, 50);
  assert.equal(claimPass(c, '2026-12-18'), null);
  assert.equal(claimPass(c, '2027-01-17'), null);
});

test('ダイヤのパック: 価格と個数（2026-12-18 改定）', () => {
  const amounts = DIA_PRODUCTS.map((p) => [p.sku, p.yen, p.paid]);
  assert.deepEqual(amounts, [
    ['jp.oshikinenbi.app.dia.1', 160, 100],
    ['jp.oshikinenbi.app.dia.2', 480, 270],
    ['jp.oshikinenbi.app.dia.3', 980, 560],
    ['jp.oshikinenbi.app.dia.4', 1980, 1250],
    ['jp.oshikinenbi.app.dia.5', 4900, 3150],
    ['jp.oshikinenbi.app.dia.6', 9800, 6500],
    ['jp.oshikinenbi.app.pass30', 600, 300],
  ]);
  const packs = DIA_PRODUCTS.filter((x) => !x.pass);
  for (const p of packs) assert.ok(p.label.includes(p.paid.toLocaleString('en-US')));
  // ¥480以上は大きいほど1ダイヤあたりが安い。¥1,980以上は、それより小さいどのパックより安い（¥160はお試し価格で例外）
  const unit = (p: (typeof packs)[number]) => p.yen / p.paid;
  for (let i = 2; i < packs.length; i++) assert.ok(unit(packs[i]) < unit(packs[i - 1]));
  for (let i = 3; i < packs.length; i++) for (let j = 0; j < i; j++) assert.ok(unit(packs[i]) < unit(packs[j]));
});

test('提供割合: 確定枠の割合も出せて、抽選と同じ計算になっている', () => {
  // SSR以上確定の枠: SSR 12/(12+3)=80%、UR 20%
  const ssr = oddsTable(GACHA_ITEMS, 2);
  assert.deepEqual(ssr.map((r) => r.label), ['SSR', 'UR']);
  assert.deepEqual(ssr.map((r) => formatRate(r.rate)), ['80%', '20%']);
  assert.ok(Math.abs(ssr.flatMap((r) => r.items).reduce((a, x) => a + x.rate, 0) - 100) < 1e-9);
  // 記念日のUR確定の枠: UR 100%、UR5種で各20%
  const ur = oddsTable(GACHA_ITEMS, 3);
  assert.deepEqual(ur.map((r) => formatRate(r.rate)), ['100%']);
  assert.equal(ur[0].items.length, 5);
  for (const x of ur[0].items) assert.equal(formatRate(x.rate), '20%');
  // 通常はこれまでどおり
  assert.deepEqual(oddsTable().map((r) => formatRate(r.rate)), ['55%', '30%', '12%', '3%']);
  // 実際の抽選も表示どおり（SSR以上確定の枠でURがだいたい20%）
  const rng = seeded(11);
  let urCount = 0;
  for (let i = 0; i < 20000; i++) if (rollRarity(rng, 2) === 3) urCount++;
  assert.ok(Math.abs(urCount / 20000 - 0.2) < 0.015);
});

test('天井: 保存データの回数が欠けたり壊れたりしても天井が効く', () => {
  const alwaysLow = () => 0; // いつもR
  for (const bad of [undefined, null, 'abc', NaN, -3, '4', 99]) {
    let s = { ...newGachaState(), tickets: 100, pity: bad } as unknown as GachaState;
    let hit = -1;
    for (let i = 0; i < 12; i++) {
      const r = ok(pull(s, 1, { today: `d${i}`, rng: alwaysLow }));
      s = r.state;
      assert.ok(Number.isFinite(s.pity), `pity=${String(bad)} のあと数でなくなった`);
      if (r.results[0].item.rarity >= 2) {
        hit = i;
        break;
      }
    }
    assert.ok(hit >= 0, `pity=${String(bad)} で天井が効かなかった`);
  }
});

test('保存データの整え: 数の項目を直し、ほかはそのまま', () => {
  const n = normalizeGachaState({ tickets: '3', owned: { a: 2, b: 'x', c: -1 }, total: undefined, paid: 120, free: NaN, freeDate: '2026-12-19', annivDate: '2026-12-01' });
  assert.equal(n.tickets, 3);
  assert.deepEqual(n.owned, { a: 2 });
  assert.equal(n.pity, 0);
  assert.equal(n.total, 0);
  assert.equal(n.paid, 120);
  assert.equal(n.free, 0);
  assert.equal(n.freeDate, '2026-12-19');
  assert.equal(n.annivDate, '2026-12-01');
  assert.equal(normalizeGachaState({ ...newGachaState(), pity: 7 }).pity, 7);
  assert.deepEqual(normalizeGachaState('garbage'), newGachaState());
});

test('記念日特典: 追加・日付変更から7日は対象外', () => {
  const s = newGachaState();
  assert.equal(annivBonusDay(s, '2027-03-10', [{ id: 'a', dateSetAt: '2027-03-10' }]).day, false);
  assert.equal(annivBonusDay(s, '2027-03-10', [{ id: 'a', dateSetAt: '2027-03-04' }]).day, false); // 6日目
  assert.deepEqual(annivBonusDay(s, '2027-03-10', [{ id: 'a', dateSetAt: '2027-03-03' }]), { day: true, id: 'a' }); // 7日目
  assert.deepEqual(annivBonusDay(s, '2027-03-10', [{ id: 'old' }]), { day: true, id: 'old' }); // 記録のない昔の記念日
  assert.equal(annivNoBonusReason(s, '2027-03-10', [{ id: 'a', dateSetAt: '2027-03-09' }]), 'new');
});

test('記念日特典: 同じ記念日は年1回、その日のうちは続けて使える', () => {
  let s = startAnnivDay(newGachaState(), '2027-03-10', 'a');
  assert.deepEqual(annivBonusDay(s, '2027-03-10', [{ id: 'a' }]), { day: true }); // 今日はもう始めている
  assert.equal(annivBonusDay(s, '2027-08-10', [{ id: 'a' }]).day, false); // 同じ年にもう一度は不可
  assert.equal(annivNoBonusReason(s, '2027-08-10', [{ id: 'a' }]), 'used');
  assert.equal(annivBonusDay(s, '2028-03-10', [{ id: 'a' }]).day, true); // 次の年はOK
  // 別の記念日なら同じ年でもOK
  assert.deepEqual(annivBonusDay(s, '2027-08-10', [{ id: 'a' }, { id: 'b' }]), { day: true, id: 'b' });
  s = startAnnivDay(s, '2027-03-10', 'b'); // 同じ日に2回始めても記録は1回
  assert.equal(s.annivDays?.length, 1);
});

test('記念日特典: 特典の日は月2日まで', () => {
  let s = startAnnivDay(newGachaState(), '2027-05-01', 'a');
  s = startAnnivDay(s, '2027-05-02', 'b');
  assert.equal(annivBonusDay(s, '2027-05-20', [{ id: 'c' }]).day, false);
  assert.equal(annivNoBonusReason(s, '2027-05-20', [{ id: 'c' }]), 'monthly');
  assert.equal(annivBonusDay(s, '2027-06-01', [{ id: 'c' }]).day, true);
});

test('記念日特典: 日付を今日に変え続けても毎日はもらえない（画面と同じ流れ）', () => {
  let s: GachaState = { ...newGachaState(), tickets: 0, free: 0 };
  let urDays = 0;
  for (let d = 1; d <= 28; d++) {
    const today = `2027-02-${String(d).padStart(2, '0')}`;
    // 毎日、同じ記念日の日付を今日に書き換える → dateSetAt は毎日今日
    const bonus = annivBonusDay(s, today, [{ id: 'a', dateSetAt: today }]);
    let base = s;
    if (bonus.day && bonus.id) base = startAnnivDay(base, today, bonus.id);
    base = claimAnnivTickets(base, today, bonus.day) ?? base;
    const r = pull(base, 1, { today, anniversary: bonus.day, rng: () => 0 });
    if (r === 'no-tickets') continue;
    if (r.results[0].item.rarity === 3) urDays++;
    s = r.state;
  }
  assert.equal(urDays, 0);
  assert.equal(s.annivDays, undefined);
});

test('保存データの整え: 記念日特典の記録', () => {
  const n = normalizeGachaState({ annivDays: ['2027-01-01', 5, 'x'], annivUsed: { a: '2027-01-01', b: 3 } });
  assert.deepEqual(n.annivDays, ['2027-01-01']);
  assert.deepEqual(n.annivUsed, { a: '2027-01-01' });
});
