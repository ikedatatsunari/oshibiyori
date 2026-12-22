import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { altarView } from '../src/lib/gacha/altar-view.ts';
import { newGachaState, setAltarBg, setAltarFor, type GachaState } from '../src/lib/gacha/engine.ts';

function twoOshi(): GachaState {
  let s: GachaState = { ...newGachaState(), owned: { 'badge-gold': 3, 'frame-aurora': 1 }, altar: ['frame-aurora', null, null, null, null, null, null, null, null] };
  // 古い共通の祭壇から、龍青の祭壇へ引っ越す
  s = setAltarFor(s, 'ryusei', ['badge-gold', 'frame-aurora', null, null, null, null, null, null, null]);
  s = { ...s, oshiOwned: { ...(s.oshiOwned ?? {}), other: { 'badge-holo': 2 } }, cosmetics: ['night'] };
  s = setAltarFor(s, 'other', ['badge-holo', null, null, null, null, null, null, null, null]);
  return setAltarBg(s, 'other', 'night');
}

test('祭壇: 推しごとの祭壇が出て、古い共通の祭壇は読まない', () => {
  const s = twoOshi();
  assert.deepEqual(altarView(s, 'ryusei').ids.slice(0, 2), ['badge-gold', 'frame-aurora']);
  assert.deepEqual(altarView(s, 'other').ids.slice(0, 2), ['badge-holo', null]);
  assert.notDeepEqual(altarView(s, 'ryusei').ids, s.altar);
});

test('祭壇: 背景と痛バの缶バッジも推しごと', () => {
  const s = twoOshi();
  assert.equal(altarView(s, 'other').bg, 'night');
  assert.equal(altarView(s, 'ryusei').bg, 'wood');
  assert.equal(altarView(s, 'other').badges.length, 2);
  assert.ok(altarView(s, 'other').badges.every((b) => b.id === 'badge-holo'));
  assert.equal(altarView(s, 'ryusei').badges.filter((b) => b.type === 'badge').length, 3);
  assert.deepEqual(Object.keys(altarView(s, 'other').owned), ['badge-holo']);
});

test('祭壇の画面: 2Dも3Dも altarView の結果だけを使い、古い共通の祭壇を直接読まない', () => {
  const src = readFileSync(new URL('../src/app/gacha/altar.tsx', import.meta.url), 'utf8');
  assert.ok(!/g\.altar\b|\.altar\s*\?\?/.test(src), '画面のコードが g.altar を読んでいる');
  assert.ok(!/\b(altarFor|bagBadges|ownedFor|altarBgFor)\(/.test(src), '画面のコードが altarView を通さずに読んでいる');
  // 2D の祭壇と 3D の祭壇に同じ view.ids を渡している
  assert.match(src, /<Altar ids=\{view\.ids\}/);
  assert.match(src, /<Altar3DView[\s\S]*?ids=\{view\.ids\}/);
  assert.match(src, /bg=\{view\.bg\}/);
});
