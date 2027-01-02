import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { fileUris, rebaseFileUris } from '../src/lib/backup-uris.ts';
import { ALL_ITEMS } from '../src/lib/gacha/catalog.ts';
import { exchangeItem, moveOshiGacha, newGachaState, normalizeGachaState, type GachaState } from '../src/lib/gacha/engine.ts';
import { bdayCaptureKey } from '../src/lib/gacha/altar-view.ts';
import { addPhotos, cropRect, FIRST_CROP, fitLong, GOODS_PHOTO_MAX, moveCrop, ownPhoto, photoCounts, photoMark, unusedPhotos, zoomCrop, type GoodsPhoto } from '../src/lib/goods-photo.ts';
import { choosePhoto, deletePhotos } from '../src/lib/goods-photo-ops.ts';
import { removeOshi } from '../src/lib/oshi-ops.ts';
import { restoreProgress } from '../src/lib/restore.ts';
import { needsRedraw } from '../src/lib/room-decor.ts';
import { swapChara } from '../src/lib/starter.ts';
import type { AppData, Oshi } from '../src/lib/types.ts';

const photo = (id: string): GoodsPhoto => ({ id, uri: `file:///d/photos/gp-${id}.jpg`, small: `file:///d/photos/gp-${id}-s.jpg`, w: 900, h: 1200 });
const placed = (id: string) => ({ id, ...FIRST_CROP });
const oshi = (id: string): Oshi => ({ id, name: id, colors: ['#1E9BFF'], createdAt: '', photoUri: `file:///d/photos/${id}.jpg` });
const gacha = (over: Partial<GachaState> = {}): GachaState => ({
  ...newGachaState(),
  owned: { 'badge-gold': 3, 'cheki-white': 1 },
  oshiOwned: { ryusei: { 'badge-gold': 2, 'cheki-white': 1 }, b: { 'badge-gold': 1 } },
  oshiAltar: { ryusei: ['badge-gold', null, null, null, null, null, null, null, null] },
  photos: [photo('p1'), photo('p2'), photo('p3')],
  photoUse: { ryusei: { 'badge-gold': placed('p1'), 'cheki-white': placed('p2') }, b: { 'badge-gold': placed('p1') } },
  ...over,
});
const app = (g = gacha()): AppData => ({ version: 1, oshis: [oshi('ryusei'), oshi('b')], anniversaries: [], homeOshiId: 'ryusei', gacha: g });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);

test('写真の位置: 動かしても大きさを変えても、枠の外に出ず、すき間ができない', () => {
  for (const aspect of [0.4, 0.75, 1, 1.8, 3])
    for (const plane of [0.7, 1]) {
      let c = { ...FIRST_CROP };
      for (const [dx, dy, z] of [[0.4, 0.4, 1], [-3, 2, 2.5], [5, -5, 9], [0.2, 0.1, 0.2]]) {
        c = zoomCrop(aspect, plane, moveCrop(aspect, plane, c, dx, dy), z);
        const r = cropRect(aspect, plane, c);
        assert.ok(r.left >= 0 && r.top >= 0 && r.left + r.w <= 1 + 1e-9 && r.top + r.h <= 1 + 1e-9);
        // 縦横の比が変わらない（写真がつぶれない）
        near((r.w * aspect) / r.h, plane);
      }
    }
});

test('写真の位置: 指と同じだけ動き、大きさを変えてもまん中は動かない', () => {
  const c = { x: 0.5, y: 0.5, zoom: 2 };
  const a = cropRect(0.75, 1, c);
  const b = cropRect(0.75, 1, moveCrop(0.75, 1, c, 0.1, -0.1));
  near(a.left - b.left, 0.1 * a.w);
  near(b.top - a.top, 0.1 * a.h);
  const z = cropRect(0.75, 1, zoomCrop(0.75, 1, c, 3));
  near(z.left + z.w / 2, a.left + a.w / 2);
  near(z.top + z.h / 2, a.top + a.h / 2);
});

test('取り込み: 上限を超えた分は入れずに返す。小さい写真は引きのばさない', () => {
  const many = Array.from({ length: GOODS_PHOTO_MAX }, (_, i) => photo(`x${i}`));
  const r = addPhotos(gacha(), many);
  assert.equal(r.gacha.photos!.length, GOODS_PHOTO_MAX);
  assert.equal(r.rest.length, 3);
  assert.deepEqual(r.gacha.photos!.slice(-3).map((p) => p.id), ['p1', 'p2', 'p3']);
  assert.deepEqual(fitLong(4032, 3024, 1080), { width: 1080, height: 810 });
  assert.deepEqual(fitLong(300, 400, 640), { width: 300, height: 400 });
});

test('選ぶ・元に戻す: そのグッズだけが変わり、同じ写真を別の推しでも使える', () => {
  const d = choosePhoto(app(), 'b', 'badge-gold', { id: 'p3', x: 0.2, y: 0.3, zoom: 2 }).data;
  assert.equal(ownPhoto(d.gacha, 'b', 'badge-gold')!.photo.id, 'p3');
  assert.equal(ownPhoto(d.gacha, 'ryusei', 'badge-gold')!.photo.id, 'p1');
  const back = choosePhoto(d, 'ryusei', 'badge-gold', null).data;
  assert.equal(ownPhoto(back.gacha, 'ryusei', 'badge-gold'), undefined);
  assert.equal(ownPhoto(back.gacha, 'ryusei', 'cheki-white')!.photo.id, 'p2');
  assert.deepEqual(back.gacha!.oshiOwned, gacha().oshiOwned);
  assert.deepEqual(photoCounts(gacha()), { p1: 2, p2: 1 });
});

test('写真を消す: 使っていたグッズは推しの写真に戻り、景品と祭壇は残る。消すのは大小2つのファイル', () => {
  const r = deletePhotos(app(), ['p1']);
  assert.deepEqual(r.files, [photo('p1').uri, photo('p1').small]);
  assert.equal(ownPhoto(r.data.gacha, 'ryusei', 'badge-gold'), undefined);
  assert.equal(ownPhoto(r.data.gacha, 'b', 'badge-gold'), undefined);
  assert.equal(ownPhoto(r.data.gacha, 'ryusei', 'cheki-white')!.photo.id, 'p2');
  assert.deepEqual(r.data.gacha!.oshiOwned, gacha().oshiOwned);
  assert.deepEqual(r.data.gacha!.oshiAltar, gacha().oshiAltar);
});

test('マイホーム: 写真を替えたグッズの絵だけ作り直す。飾っていない絵は片付ける', () => {
  const art = { 'badge-gold:ryusei:k1': 'file:///d/photos/a1.png', 'cheki-white:ryusei:k2': 'file:///d/photos/a2.png', 'badge-gold:b:k3': 'file:///d/photos/a3.png' };
  const room3d = { wall: '#FFF', floor: 'wood', slots: { 'floor-c': { kind: 'gacha', ref: art['badge-gold:ryusei:k1'] } } };
  const d = { ...app(gacha({ art })), home: { oshiIds: [], props: [], room3d } } as unknown as AppData;
  const a = choosePhoto(d, 'ryusei', 'badge-gold', placed('p3'));
  assert.deepEqual(a.files, []);
  assert.deepEqual(needsRedraw(a.data.gacha!.art, a.data.home!.room3d!).map((x) => x.itemId), ['badge-gold']);
  const b = choosePhoto(d, 'ryusei', 'cheki-white', placed('p3'));
  assert.deepEqual(b.files, [art['cheki-white:ryusei:k2']]);
  assert.equal(needsRedraw(b.data.gacha!.art, b.data.home!.room3d!).length, 0);
});

test('祭壇の3D: 飾っているカードの写真や位置が変わると写し直し、選んでいないグッズの目印は前と同じ', () => {
  const ids = ['cheki-white', null, null, null, null, null, null, null, null];
  const g = gacha();
  assert.equal(photoMark(newGachaState(), 'ryusei', ids), '');
  const m = photoMark(g, 'ryusei', ids);
  assert.notEqual(m, '');
  assert.notEqual(photoMark(choosePhoto(app(), 'ryusei', 'cheki-white', { ...placed('p2'), zoom: 1.4 }).data.gacha, 'ryusei', ids), m);
  assert.notEqual(bdayCaptureKey(oshi('ryusei'), 'x|' + m, ['frame-basic']), bdayCaptureKey(oshi('ryusei'), 'x|', ['frame-basic']));
});

test('龍青を入れ替える: 選んだ写真も新しい推しに移り、写真のファイルは消さない', () => {
  const g = moveOshiGacha(gacha(), 'ryusei', 'me');
  assert.equal(ownPhoto(g, 'me', 'badge-gold')!.photo.id, 'p1');
  assert.equal(ownPhoto(g, 'ryusei', 'badge-gold'), undefined);
  const r = swapChara(app(), oshi('me'), 'ryusei');
  assert.equal(ownPhoto(r.data.gacha, 'me', 'cheki-white')!.photo.id, 'p2');
  assert.ok(r.files.every((f) => !f.includes('/gp-')));
});

test('推しを消す: 取り込んだ写真は残り、その推しだけが使っていた写真は「使っていない」に入る', () => {
  const r = removeOshi(app(), 'ryusei');
  assert.ok(r.files.every((f) => !f.includes('/gp-')));
  assert.deepEqual(r.data.gacha!.photos, gacha().photos);
  assert.deepEqual(unusedPhotos(r.data.gacha, ['b']).map((p) => p.id), ['p2', 'p3']);
});

test('ダブり・かけらの交換: 選んだ写真も持ち物もなくならない', () => {
  const item = ALL_ITEMS.find((i) => i.id === 'badge-gold')!;
  const s = exchangeItem({ ...gacha(), shards: 9999 }, item.id, 'ryusei', [item]) as GachaState;
  assert.deepEqual(s.photoUse, gacha().photoUse);
  assert.deepEqual(s.photos, gacha().photos);
  assert.equal(s.oshiOwned!.ryusei['badge-gold'], 3);
});

test('バックアップ: 写真のファイルが入り、場所を付け替えても選んだ写真が出る', () => {
  const json = JSON.stringify(app());
  const uris = fileUris(json);
  for (const p of gacha().photos!) assert.ok(uris.includes(p.uri) && uris.includes(p.small));
  const moved = JSON.parse(rebaseFileUris(json, (u) => u.replace('/d/', '/e/'))) as AppData;
  assert.equal(ownPhoto(moved.gacha, 'b', 'badge-gold')!.photo.small, 'file:///e/photos/gp-p1-s.jpg');
});

test('復元: 端末のほうが進んでいても、バックアップの写真と端末の写真のどちらも残る', () => {
  const restored = JSON.parse(rebaseFileUris(JSON.stringify(app()), (u) => u.replace('gp-', 'r-gp-'))) as AppData;
  const device = app(gacha({ total: 99, photos: [photo('p1'), photo('n1')], photoUse: { ryusei: { 'badge-gold': placed('n1'), 'uchiwa-look': placed('n1') } } }));
  const { gacha: g } = restoreProgress(device, restored, '2026-12-30', 'ryusei');
  assert.equal(g.total, 99);
  assert.deepEqual(g.photos!.map((p) => p.id).sort(), ['n1', 'p1', 'p2', 'p3']);
  assert.match(g.photos!.find((p) => p.id === 'p1')!.uri, /r-gp-p1/);
  assert.equal(ownPhoto(g, 'ryusei', 'badge-gold')!.photo.id, 'p1');
  assert.equal(ownPhoto(g, 'ryusei', 'uchiwa-look')!.photo.id, 'n1');
  // 写真を選べない前の版のバックアップを戻しても、端末の写真は残る
  const old = { ...app(gacha({ photos: undefined, photoUse: undefined })) };
  assert.equal(ownPhoto(restoreProgress(device, old, '2026-12-30', 'ryusei').gacha, 'ryusei', 'badge-gold')!.photo.id, 'n1');
});

test('壊れたデータ: おかしな行だけ外し、ほかの写真と景品は残す', () => {
  const s = normalizeGachaState({ ...gacha(), photos: [photo('p1'), null, { id: 3 }], photoUse: { ryusei: { 'badge-gold': { id: 'p1', x: 'a', y: 9, zoom: null }, 'cheki-white': placed('none') }, b: null } });
  assert.deepEqual(s.photos, [photo('p1')]);
  assert.deepEqual(s.photoUse, { ryusei: { 'badge-gold': { id: 'p1', x: 0.5, y: 1, zoom: 1 } } });
  assert.deepEqual(s.oshiOwned, gacha().oshiOwned);
  assert.equal('photos' in normalizeGachaState(newGachaState()), false);
});

test('3Dに渡す写真は、アプリの中に保存した JPEG の小さいほうだけ', () => {
  const read = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(read('components/gacha3d/items3d.tsx'), /photoUri: own\.photo\.small/);
  assert.match(read('app/gacha/altar.tsx'), /src: own\?\.photo\.small/);
  const store = read('lib/photos.ts').split('export async function storeGoodsPhoto')[1].split('\n}\n')[0];
  assert.match(store, /safePickedImage/);
  assert.match(store, /SaveFormat\.JPEG/);
  assert.match(store, /photosDir\(\)/);
});
