import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { stageOf, STAGE_PLANS, type StagePlan } from '../src/lib/gacha/altar-stage.ts';
import { ALTAR_BGS } from '../src/lib/gacha/catalog.ts';
import { altarBgFor, buyAltarBg, hasAltarBg, newGachaState, setAltarBg } from '../src/lib/gacha/engine.ts';

const plans = Object.entries(STAGE_PLANS) as [string, StagePlan][];
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('祭壇ステージ: 売っている背景は、どれも専用の3Dと、選ぶときの見本の絵がある', () => {
  assert.equal(ALTAR_BGS.length, 10);
  assert.deepEqual(ALTAR_BGS.map((b) => b.id).sort(), plans.map(([id]) => id).sort());
  const swatch = read('src/components/gacha/altar-bg.tsx');
  for (const b of ALTAR_BGS) {
    assert.ok(existsSync(new URL(`../assets/gacha/stage-${b.id}.jpg`, import.meta.url)), b.id);
    assert.ok(swatch.includes(`assets/gacha/stage-${b.id}.jpg`), b.id);
    assert.equal(b.dia, b.id === 'wood' ? 0 : 500, b.id);
  }
});

test('祭壇ステージ: 前に買った背景は、id も持ち物も選んだ推しもそのまま使える', () => {
  let s = { ...newGachaState(), cosmetics: ['night', 'live', 'sakura', 'gold'], altarBg: { a: 'gold' } };
  for (const id of ['wood', 'night', 'live', 'sakura', 'gold']) assert.ok(hasAltarBg(s, id), id);
  assert.equal(altarBgFor(s, 'a'), 'gold');
  assert.equal(buyAltarBg(s, 'night'), 'owned');
  s = setAltarBg(s, 'b', 'ice') as typeof s;
  assert.equal(altarBgFor(s, 'b'), 'wood', '買っていない背景は選べない');
});

test('祭壇ステージ: 知らない id は、はじめから使える木の棚になる', () => {
  assert.equal(stageOf(undefined), 'wood');
  assert.equal(stageOf('toString'), 'wood');
  assert.equal(stageOf('rose'), 'rose');
});

test('祭壇ステージ: 9つの枠は左から右・上から下に並び、飾った物どうしが重ならない', () => {
  for (const [id, p] of plans) {
    const s = p.scale ?? 0.64;
    assert.equal(p.slots.length, 9, id);
    for (let r = 0; r < 3; r++) {
      const [a, b, c] = p.slots.slice(r * 3, r * 3 + 3);
      // うちわ・缶バッジは幅がおよそ1
      assert.ok(b[0] - a[0] >= s && c[0] - b[0] >= s, `${id} 段${r}の横`);
    }
    for (let i = 0; i < 6; i++) {
      const [up, down] = [p.slots[i], p.slots[i + 3]];
      assert.ok(up[1] - down[1] > 0.5 && up[2] <= down[2], `${id} 枠${i}の上下`);
    }
    // 推しの写真は、いちばん上のまん中の物に、ほとんど隠れない
    assert.ok(p.photo.at[1] + p.photo.size / 2 > p.slots[1][1] + s * 1.4, `${id} 写真`);
  }
});

test('祭壇ステージ: 画像ファイルは同梱の物だけを使い、端末で写した画像は推しの写真の部品からだけ読む', () => {
  for (const id of [...Object.keys(STAGE_PLANS), 'parts']) {
    const src = read(`src/components/gacha3d/stages/${id}.tsx`);
    assert.doesNotMatch(src, /TextureLoader|loadTexture|file:/, id);
    if (id !== 'parts') assert.match(src, /<StagePhoto/, id);
    if (id !== 'parts') assert.match(src, /\bstill\b/, id);
  }
});
