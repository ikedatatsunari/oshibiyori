import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { GachaRarity } from '../src/lib/gacha/catalog.ts';
import { cuesOf, edgesOf, momentAt, showOf } from '../src/lib/gacha/open-show.ts';

const ALL: GachaRarity[] = [0, 1, 2, 3];
const frames = (r: GachaRarity) => Array.from({ length: Math.ceil((showOf(r).done + 1) * 60) }, (_, i) => ({ t: i / 60, m: momentAt(showOf(r), i / 60) }));

test('3Dの開封: はじける前も後も、引いたレア度より上の色を見せない', () => {
  for (const r of ALL) for (const { t, m } of frames(r)) assert.ok(m.tier <= r, `${r} ${t}`);
});

test('3Dの開封: 光の色は上がるだけで、下がってがっかりさせない', () => {
  for (const r of ALL) {
    const seen = frames(r).map((f) => f.m.tier);
    assert.deepEqual(seen, [...seen].sort());
    assert.equal(seen.at(-1), r);
  }
});

test('3Dの開封: 終わりには、カードの表がまっすぐこちらを向いて止まっている', () => {
  for (const r of ALL) {
    const m = momentAt(showOf(r), showOf(r).done);
    const turns = m.card.spin / (Math.PI * 2);
    assert.ok(Math.abs(turns - Math.round(turns)) < 1e-6);
    assert.ok(Math.abs(m.card.tilt) < 1e-6);
    assert.equal(m.card.near, 1);
    assert.equal(m.print, 1);
    assert.equal(m.frame, 1);
  }
});

test('3Dの開封: 強い点滅をしない（どの1秒でも、大きな明滅は3回まで）', () => {
  for (const r of ALL) {
    const fs = frames(r);
    // 明るさが2割以上変わるたびに、向きの変わり目を1回と数える
    const turns: number[] = [];
    let ref = 0;
    let dir = 0;
    for (const { t, m } of fs) {
      const v = m.flash + m.house * 0.5;
      if (Math.abs(v - ref) < 0.2) continue;
      if (Math.sign(v - ref) !== dir) turns.push(t);
      dir = Math.sign(v - ref);
      ref = v;
    }
    for (const a of turns) assert.ok(turns.filter((b) => b >= a && b < a + 1).length <= 6);
  }
});

test('3Dの開封: RとSRは今までの演出より長くしない。高いレア度ほど長く、URでも5秒まで', () => {
  // 今までの演出で表が見えるまで: R 約2.3秒、SR 約2.8秒
  assert.ok(showOf(0).face <= 2.3 && showOf(1).face <= 2.8);
  for (const r of [1, 2, 3] as const) assert.ok(showOf(r).done > showOf((r - 1) as GachaRarity).done);
  assert.ok(showOf(3).done <= 5);
});

test('3Dの開封: 音と振動は、演出が終わるまでに全部鳴る', () => {
  for (const r of ALL) {
    const s = showOf(r);
    const cues = cuesOf(s);
    assert.ok(cues.every((c) => c.at >= 0 && c.at <= s.done));
    assert.ok(cues.some((c) => c.sound === 'boom' && c.at === s.burst));
  }
});

test('3Dの開封: カードの向きと傾きが、途中で急に飛ばない', () => {
  for (const r of ALL) {
    const s = showOf(r);
    for (let t = 0; t < s.done; t += 1 / 1000) {
      const a = momentAt(s, t).card;
      const b = momentAt(s, t + 1 / 1000).card;
      // いちばん速く回る所でも、1/1000秒に2度まで
      assert.ok(Math.abs(b.spin - a.spin) < Math.PI / 90 && Math.abs(b.tilt - a.tilt) < Math.PI / 360, `${r} ${t}`);
    }
  }
});

test('3Dの開封: カードが返る音の山は、表が見え始める時（真横を向いた時）', () => {
  for (const r of ALL) {
    const s = showOf(r);
    const last = edgesOf(s).at(-1)!;
    const left = Math.PI * (2 + 2 * s.turns) - momentAt(s, last).card.spin;
    assert.ok(Math.abs(left - Math.PI / 2) < 0.1, `${r} ${left}`);
    assert.ok(cuesOf(s).some((c) => c.sound === 'turn' && c.at === last));
  }
});
