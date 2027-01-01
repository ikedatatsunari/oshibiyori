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
const peak = (v: number[], from: number, to: number) => Math.max(...v.slice(Math.round(from * 200), Math.round(to * 200)));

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

test('開封の曲: ためる音は、はじける前（URは暗転の前）に盛り上がりきる。URの暗転の間は静か', () => {
  for (const [name, s] of SONGS) {
    const v = loudness(name);
    const end = s.hush ?? s.burst;
    assert.ok(peak(v, end - 0.3, end) > peak(v, 0, 0.3) * 1.3, name);
    if (s.hush !== null) assert.ok(peak(v, s.hush + 0.14, s.hush + 0.22) < peak(v, s.hush - 0.3, s.hush) * 0.75, name);
  }
});
