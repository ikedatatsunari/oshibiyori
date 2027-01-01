import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import type { GachaRarity } from '../src/lib/gacha/catalog.ts';
import { showOf, type Show } from '../src/lib/gacha/open-show.ts';
import { planTen } from '../src/lib/gacha/open-ten.ts';

/** 5ミリ秒ごとの音の強さ（16bit・モノラルの wav） */
function loudness(name: string) {
  const b = readFileSync(new URL(`../assets/gacha/open-${name}.wav`, import.meta.url));
  const sr = b.readUInt32LE(24);
  const n = Math.round(sr * 0.005);
  const count = Math.floor((b.length - 44) / 2 / n);
  return Array.from({ length: count }, (_, i) => {
    let sum = 0;
    for (let k = 0; k < n; k++) sum += (b.readInt16LE(44 + (i * n + k) * 2) / 32768) ** 2;
    return Math.sqrt(sum / n);
  });
}

const SONGS: [string, Show][] = [
  ...([0, 1, 2, 3] as GachaRarity[]).map((r): [string, Show] => [`one-${r}`, showOf(r)]),
  ...([2, 3] as GachaRarity[]).map((r): [string, Show] => [`ten-${r}`, planTen([0, 0, 0, 0, 0, 0, 0, 0, 0, r]).show]),
];

test('開封の曲: はじける音は、はじける時刻に鳴る（時間割を変えたら曲も作り直す）', () => {
  for (const [name, s] of SONGS) {
    const v = loudness(name);
    // 直前より大きく跳ね上がる所が、時間割の時刻の前後 1/60 秒に入っている
    const jump = v.map((x, i) => (i > 3 ? x - Math.max(v[i - 3], v[i - 4]) : 0));
    const at = jump.indexOf(Math.max(...jump.slice(Math.round((s.burst - 0.12) * 200), Math.round((s.burst + 0.12) * 200)))) / 200;
    assert.ok(Math.abs(at - s.burst) <= 1 / 60, `${name} ${at} ${s.burst}`);
  }
});

test('開封の曲: ためる音は区切りごとに盛り上がりきり、息をのむ間に静かになる', () => {
  for (const [name, s] of SONGS) {
    const v = loudness(name);
    const mean = (from: number, to: number) => { const x = v.slice(Math.round(from * 200), Math.round(to * 200)); return x.reduce((a, b) => a + b, 0) / x.length; };
    s.gates.forEach((g, i) => {
      const from = i ? s.gates[i - 1].at : 0;
      // 鼓動と鼓動の間どうしを比べる
      assert.ok(mean(g.hold - 0.06, g.hold - 0.03) > mean(from + 0.5, from + 0.6), `${name} ${i}`);
      assert.ok(mean(g.hold + 0.1, g.beats.at(-1)! - 0.02) < mean(g.hold - 0.3, g.hold) * 0.55, `${name} ${i}`);
    });
  }
});

test('開封の曲: はじけるか上がるかの瞬間までは、どのレア度の曲も同じ', () => {
  for (const r of [0, 1, 2] as GachaRarity[]) {
    const [a, b] = [loudness(`one-${r}`), loudness(`one-${r + 1}`)];
    const n = Math.round((showOf(r).burst - 0.04) * 200);
    for (let i = 0; i < n; i++) assert.ok(Math.abs(a[i] - b[i]) < 0.001, `${r} ${i}`);
  }
});
