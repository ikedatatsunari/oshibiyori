import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { altarView , bdayCaptureKey, bdayIdsOfKey } from '../src/lib/gacha/altar-view.ts';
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

const ryu = { id: 'ryusei', name: '水ノ都 龍青', colors: ['#1E9BFF'], photoUri: 'a.jpg' };
const altarA = ['bday-stage', 'frame-aurora', 'bday-cake', null, null, null, null, null, null];

test('誕生日カードの写し直し: 中身が同じなら同じ目印（新しい配列でも写し直さない）', () => {
  const k1 = bdayCaptureKey(ryu, '2026-07-07', altarA);
  const k2 = bdayCaptureKey({ ...ryu, colors: [...ryu.colors] }, '2026-07-07', [...altarA]);
  assert.equal(k1, k2);
  // 並び替え・ほかのアイテムの入れ替え・同じカードを2枚飾っても同じ
  assert.equal(bdayCaptureKey(ryu, '2026-07-07', ['badge-gloss', 'bday-cake', 'frame-aurora', 'bday-stage', 'bday-cake', null, null, null, null]), k1);
  // トレカも2Dと同じ絵を3Dに貼るので写す
  assert.deepEqual(bdayIdsOfKey(k1), ['bday-cake', 'bday-stage', 'frame-aurora']);
});

test('誕生日カードの写し直し: 写真・名前・色・誕生日・飾るカードが変わったときだけ目印が変わる', () => {
  const k = bdayCaptureKey(ryu, '2026-07-07', altarA);
  assert.notEqual(bdayCaptureKey({ ...ryu, photoUri: 'b.jpg' }, '2026-07-07', altarA), k);
  assert.notEqual(bdayCaptureKey({ ...ryu, name: '龍青' }, '2026-07-07', altarA), k);
  assert.notEqual(bdayCaptureKey({ ...ryu, colors: ['#FF5C9A'] }, '2026-07-07', altarA), k);
  assert.notEqual(bdayCaptureKey({ ...ryu, cutoutUri: 'c.png' }, '2026-07-07', altarA), k);
  assert.notEqual(bdayCaptureKey(ryu, '2026-08-01', altarA), k);
  assert.notEqual(bdayCaptureKey(ryu, '2026-07-07', ['bday-stage', null, null, null, null, null, null, null, null]), k);
  // カード（誕生日・記念日・トレカ）がなければ写さない
  assert.equal(bdayCaptureKey(ryu, '2026-07-07', ['badge-gloss', 'cheki-white', null, null, null, null, null, null, null]), '');
  assert.deepEqual(bdayIdsOfKey(bdayCaptureKey(ryu, '2026-07-07', ['frame-aurora', null, null, null, null, null, null, null, null])), ['frame-aurora']);
  // 名前のサインが入るチェキは写す
  assert.deepEqual(bdayIdsOfKey(bdayCaptureKey(ryu, '2026-07-07', ['cheki-sign', 'cheki-white', null, null, null, null, null, null, null])), ['cheki-sign']);
});

test('祭壇の画面: 誕生日カードは目印（capKey）が変わったときだけ写し、古い画像ファイルを消す', () => {
  const src = readFileSync(new URL('../src/app/gacha/altar.tsx', import.meta.url), 'utf8');
  assert.match(src, /!needsShot\(last\.current, capKey, gone\)\) return/);
  assert.match(src, /deleteFileQuietly/);
  assert.match(src, /<BdayFaces capKey=\{bdayKey\}/);
});

test('誕生日カードの画像: 幅512pxで写し、替えたら前のテクスチャを片付け、フォントが読めなくても写す', () => {
  const screen = readFileSync(new URL('../src/app/gacha/altar.tsx', import.meta.url), 'utf8');
  const altar3d = readFileSync(new URL('../src/components/gacha3d/altar3d.tsx', import.meta.url), 'utf8');
  assert.match(screen, /width: 512, height: 717/);
  assert.match(screen, /fontsLoaded \|\| !!fontError \|\| fontWaitOver/);
  // タブを替えても部品を消さない（tab の条件で BdayFaces を出し入れしない）
  assert.doesNotMatch(screen, /tab === 'altar' && bdayKey/);
  assert.match(altar3d, /releaseTexture/);
});

test('3D: 見ていない推しの写真は片付け、誕生日カードは3Dのときだけ写す', () => {
  const kit = readFileSync(new URL('../src/components/gacha3d/kit.tsx', import.meta.url), 'utf8');
  const altar3d = readFileSync(new URL('../src/components/gacha3d/altar3d.tsx', import.meta.url), 'utf8');
  const bag3d = readFileSync(new URL('../src/components/gacha3d/bag3d.tsx', import.meta.url), 'utf8');
  const screen = readFileSync(new URL('../src/app/gacha/altar.tsx', import.meta.url), 'utf8');
  assert.match(kit, /OSHI_TEXTURE_KEEP = 3/);
  assert.match(altar3d, /retainOshiTextures\(oshiKey/);
  assert.match(bag3d, /retainOshiTextures\(oshiKey/);
  assert.match(screen, /oshiKey: oshiId/);
  assert.match(screen, /ready=\{fontsReady && focused && v3\.on\}/);
});
