import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GACHA_ITEMS, GACHA_RARITIES } from '../src/lib/gacha/catalog.ts';
import {
  autoAltar,
  bagBadges,
  claimAnnivTickets,
  newGachaState,
  oddsTable,
  pull,
  rollRarity,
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
  let s: GachaState = { ...newGachaState(), tickets: 1 };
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
