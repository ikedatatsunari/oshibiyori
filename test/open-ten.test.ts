import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { GachaRarity } from '../src/lib/gacha/catalog.ts';
import { momentAt } from '../src/lib/gacha/open-show.ts';
import { allSettledAt, bigFlow, flipLength, flipMid, hitsOf, openTen, planTen, poseTen, settled, sweepOf, tapTen, tenCues } from '../src/lib/gacha/open-ten.ts';

const ROLL: GachaRarity[] = [0, 1, 0, 2, 0, 0, 3, 1, 0, 0];

test('3Dの10回: 光の色は、いちばん高いレア度まで。それより上は見せない', () => {
  for (const roll of [ROLL, ROLL.map((r) => Math.min(r, 2) as GachaRarity)]) {
    const p = planTen(roll);
    const best = Math.max(...roll);
    for (let t = 0; t < p.dealt; t += 1 / 60) assert.ok(momentAt(p.show, t).tier <= best);
  }
});

test('3Dの10回: 何もしなくても全部めくれて、裏のまま残らない', () => {
  const p = planTen(ROLL);
  const end = allSettledAt(p);
  ROLL.forEach((_, i) => {
    assert.ok(settled(p, i, end));
    assert.deepEqual({ ...poseTen(p, i, end), since: 0, beat: 0 }, { deal: 1, flip: 1, lift: 0, print: 1, rain: ROLL[i] === 3 ? 1 : 0, strain: 0, beat: 0, since: 0 });
  });
  assert.ok(end < 14, `${end}`);
});

test('3Dの10回: 手前に大きく出るカードは、同時に1枚だけ', () => {
  const p = planTen([2, 3, 2, 2, 3, 0, 2, 2, 2, 3]);
  for (let t = 0; t < allSettledAt(p); t += 1 / 60) assert.ok(p.big.filter((b, i) => b && poseTen(p, i, t).lift > 0.3).length <= 1);
});

test('3Dの10回: すべてめくると、残りは1秒以内に表になる。めくり終えた物と、手前に出ている物はそのまま', () => {
  const p = planTen(ROLL);
  const now = p.at[3] + 0.3;
  const q = openTen(p, now);
  assert.deepEqual(q.at.slice(0, 4), p.at.slice(0, 4));
  assert.ok(q.big[3]);
  for (let i = 4; i < 10; i++) assert.ok(settled(q, i, now + 1) && !q.big[i]);
});

test('3Dの10回: 並ぶ前に「すべてめくる」を押しても、並んでからめくる', () => {
  const p = planTen(ROLL);
  assert.ok(openTen(p, 0.5).at.every((a) => a >= p.dealt));
});

test('3Dの10回: 自分でめくったカードはすぐめくれ、もうめくったカードは戻らない', () => {
  const p = planTen(ROLL);
  const now = p.dealt + 0.05;
  const q = tapTen(p, 6, now);
  assert.equal(q.at[6], now);
  assert.equal(tapTen(q, 6, now + 0.1), q);
  assert.equal(tapTen(p, 6, 0.2), p);
});

test('3Dの10回: 音は時間の順に並び、並び終わるまでに鳴る', () => {
  const p = planTen(ROLL);
  const at = tenCues(p).map((c) => c.at);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(at.every((a) => a <= p.dealt));
});

test('3Dの10回: めくれる途中で、カードの向きが急に飛ばない', () => {
  const p = planTen(ROLL);
  for (const q of [p, openTen(p, p.dealt)])
    ROLL.forEach((_, i) => {
      for (let t = q.at[i]; t < q.at[i] + 2; t += 1 / 1000) assert.ok(Math.abs(poseTen(q, i, t + 1 / 1000).flip - poseTen(q, i, t).flip) * 180 < 2, `${i} ${t}`);
      assert.ok(Math.abs(poseTen(q, i, q.at[i] + flipMid(q, i)).flip - 0.5) < 0.06);
    });
});

test('3Dの10回: めくる音は1枚に1回。「すべてめくる」では流れる音が1回だけで、きらめきも1回', () => {
  const p = planTen(ROLL);
  ROLL.forEach((_, i) => assert.equal(hitsOf(p, i).filter((h) => h.sound === 'turn').length, 1));
  assert.equal(sweepOf(p), null);
  const q = openTen(p, p.dealt);
  const all = ROLL.flatMap((_, i) => hitsOf(q, i));
  assert.equal(sweepOf(q)?.sound, 'sweep');
  assert.deepEqual(all.filter((h) => h.sound).map((h) => h.sound), ['shine']);
  assert.equal(all.filter((h) => h.touch).length, ROLL.filter((r) => r >= 2).length);
});

test('3Dの10回: 手前に出たSSRとURは、虹に変わるかめくれるかの瞬間まで見分けがつかない', () => {
  const [a, b] = [planTen([2, 2, 3, 0, 0, 0, 0, 0, 0, 0]), planTen([2, 3, 2, 0, 0, 0, 0, 0, 0, 0])];
  const until = bigFlow(2, true).turn;
  assert.equal(a.at[1], b.at[1]);
  for (let t = a.at[1]; t < a.at[1] + until - 1e-6; t += 1 / 60) assert.deepEqual({ ...poseTen(a, 1, t), since: 0 }, { ...poseTen(b, 1, t), since: 0 });
});

test('3Dの10回: SSR以上を自分でめくると、溜めてからめくれて、残りはその後に続く', () => {
  const p = planTen(ROLL);
  const now = p.dealt + 0.05;
  const q = tapTen(p, 6, now);
  assert.ok(q.big[6]);
  ROLL.forEach((_, i) => assert.ok(i === 6 || q.at[i] >= now + flipLength(q, 6)));
  for (let t = now; t < allSettledAt(q); t += 1 / 60) assert.ok(q.big.filter((b, i) => b && poseTen(q, i, t).lift > 0.3).length <= 1);
  // 手前に出ている間に別のSSR以上をめくったら、溜めずにその場でめくる
  assert.equal(tapTen(q, 3, now + 0.5).big[3], false);
});

test('3Dの10回: 鼓動・虹・めくりの音は、時刻の順に鳴る', () => {
  for (const r of [2, 3] as GachaRarity[]) {
    const at = hitsOf(planTen([r, 0, 0, 0, 0, 0, 0, 0, 0, 2]), 0).map((h) => h.at);
    assert.deepEqual(at, [...at].sort((a, b) => a - b));
  }
});
