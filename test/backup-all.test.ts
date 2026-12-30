import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8 } from 'fflate';

import { fileUris, rebaseFileUris } from '../src/lib/backup-uris.ts';
import { readZip, writeZip } from '../src/lib/backup-zip.ts';
import { newGachaState, normalizeGachaState } from '../src/lib/gacha/engine.ts';
import { FIRST_CROP, ownPhoto } from '../src/lib/goods-photo.ts';
import { restoreProgress } from '../src/lib/restore.ts';
import type { AppData } from '../src/lib/types.ts';

test('バックアップを新しい端末に戻す: グッズの写真50枚・ステージ・ウィジェットの着せ替え・グッズ50個が全部残る', async () => {
  const file = (n: string) => `file:///old/photos/${n}.jpg`;
  const photos = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, uri: file(`gp-p${i}`), small: file(`gp-p${i}-s`), w: 900, h: 1200 }));
  const data: AppData = {
    version: 1,
    oshis: Array.from({ length: 20 }, (_, i) => ({ id: `o${i}`, name: `推し${i}`, colors: ['#1E9BFF'], createdAt: '', photoUri: file(`o${i}`) })),
    anniversaries: [],
    homeOshiId: 'o0',
    goods: Array.from({ length: 50 }, (_, i) => ({ id: `g${i}`, name: `グッズ${i}`, count: 1, imageUri: file(`goods-g${i}`), oshiIds: ['o0'], createdAt: '' })),
    homeTheme: { bg: 'pastel', effect: 'none', stageItem: 'stage-wings' },
    widgetItem: 'wg-jewel',
    gacha: { ...newGachaState(), total: 80, owned: { 'badge-gold': 1, 'stage-wings': 1, 'wg-jewel': 2 }, oshiOwned: { o0: { 'badge-gold': 1 } }, photos, photoUse: { o0: { 'badge-gold': { id: 'p49', ...FIRST_CROP } } } },
  };
  const json = JSON.stringify(data);
  const uris = fileUris(json);
  assert.equal(uris.length, 20 + 50 + 100);

  const chunks: Uint8Array[] = [];
  async function* entries() {
    for (const u of uris) yield { name: `files/${u.split('/').pop()}`, bytes: strToU8(u) };
    yield { name: 'data.json', bytes: strToU8(json) };
  }
  await writeZip(entries(), (c) => chunks.push(c.slice()));
  const zip = Buffer.concat(chunks);
  let at = 0;
  const got = new Map<string, Uint8Array>();
  await readZip(
    (n) => {
      const out = new Uint8Array(zip.subarray(at, at + n));
      at += out.length;
      return out;
    },
    (name, bytes) => {
      got.set(name, bytes);
    },
  );
  for (const u of uris) assert.equal(strFromU8(got.get(`files/${u.split('/').pop()}`)!), u);

  const back = JSON.parse(rebaseFileUris(strFromU8(got.get('data.json')!), (u) => u.replace('/old/photos/', '/new/photos/r-'))) as AppData;
  back.gacha = normalizeGachaState(back.gacha);
  const device: AppData = { version: 1, oshis: [], anniversaries: [], gacha: newGachaState() };
  const after = { ...back, ...restoreProgress(device, back, '2026-12-30', 'o0') };
  assert.equal(after.homeTheme!.stageItem, 'stage-wings');
  assert.equal(after.widgetItem, 'wg-jewel');
  assert.equal(after.gacha.owned['stage-wings'], 1);
  assert.equal(after.gacha.owned['wg-jewel'], 2);
  assert.equal(after.gacha.photos!.length, 50);
  assert.equal(ownPhoto(after.gacha, 'o0', 'badge-gold')!.photo.uri, 'file:///new/photos/r-gp-p49.jpg');
  assert.equal(after.goods!.length, 50);
  assert.ok(!JSON.stringify(after).includes('/old/'));
});
