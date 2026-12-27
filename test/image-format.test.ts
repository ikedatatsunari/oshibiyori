import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isAvif, READ_LIMIT } from '../src/lib/image-format.ts';

const enc = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
/** ftyp の箱（主ブランド・版・互換ブランド）のあとに、中身のつもりのでたらめなバイトを続ける */
const ftyp = (major: string, compat: string[], tail = 40, size?: number) => {
  const body = [...enc('ftyp'), ...enc(major), 0, 0, 0, 0, ...compat.flatMap(enc)];
  return new Uint8Array([...be32(size ?? body.length + 4), ...body, ...Array.from({ length: tail }, (_, i) => (i * 37) & 255)]);
};

test('画像の見分け: 主ブランドか互換ブランドに avif / avis があれば AVIF（偽の AVIF も、互換ブランドだけのものも）', () => {
  // 中身はでたらめでも、箱が AVIF を名のれば libavif に渡されるので AVIF として扱う
  assert.ok(isAvif(ftyp('avif', ['mif1', 'miaf'])));
  assert.ok(isAvif(ftyp('avis', ['msf1'])));
  assert.ok(isAvif(ftyp('mif1', ['miaf', 'avif'])), '互換ブランドだけに avif');
  assert.ok(isAvif(ftyp('mif1', ['avis'])));
  // 大きさ 1（64ビットの大きさ）・0（最後まで）の箱
  const large = new Uint8Array([...be32(1), ...enc('ftyp'), 0, 0, 0, 0, ...be32(24), ...enc('avif'), 0, 0, 0, 0]);
  assert.ok(isAvif(large));
  assert.ok(isAvif(ftyp('mif1', ['avif'], 10, 0)));
  // 互換ブランドが20個あって、最後だけ avif（先頭64バイトだけ見ると抜けてしまう形）
  const many = Array.from({ length: 19 }, (_, i) => `x${String(i).padStart(3, '0')}`);
  assert.ok(isAvif(ftyp('mif1', [...many, 'avif'])));
  // 箱が読める上限より大きい・箱の終わりまで読めていない・64ビットの大きさが4GB超 → 中身を見ずに AVIF として扱う
  const big = ftyp('mif1', ['miaf'], 10, READ_LIMIT * 2);
  assert.ok(isAvif(big.subarray(0, READ_LIMIT), READ_LIMIT * 2));
  assert.ok(isAvif(ftyp('mif1', ['miaf'], 0, 200)), '箱の大きさがファイルより大きい');
  assert.ok(isAvif(new Uint8Array([...be32(1), ...enc('ftyp'), 0, 0, 0, 1, 0, 0, 0, 0, ...enc('heic')])));
});

test('画像の見分け: ふつうの JPEG・PNG・HEIC・WebP・短いファイルは AVIF ではない', () => {
  assert.ok(!isAvif(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...enc('JFIF'), 0, 1, 1, 0])), 'JPEG');
  assert.ok(!isAvif(new Uint8Array([0x89, ...enc('PNG'), 13, 10, 26, 10, 0, 0, 0, 13, ...enc('IHDR')])), 'PNG');
  assert.ok(!isAvif(ftyp('heic', ['mif1', 'heic'])), 'HEIC');
  assert.ok(!isAvif(ftyp('mif1', ['heic', 'heix'])), 'HEIF');
  assert.ok(!isAvif(new Uint8Array([...enc('RIFF'), 36, 0, 0, 0, ...enc('WEBP'), ...enc('VP8 ')])), 'WebP');
  assert.ok(!isAvif(ftyp('isom', ['mp41'])), '動画');
  assert.ok(!isAvif(ftyp('qt  ', ['qt  '])), 'QuickTime の動画');
  // 互換ブランドが多くても avif がなければ AVIF ではない（HEIC・動画をまちがって弾かない）
  assert.ok(!isAvif(ftyp('heic', Array.from({ length: 20 }, () => 'mif1'))), '互換ブランドの多い HEIC');
  assert.ok(!isAvif(ftyp('mp42', ['isom', 'mp41', 'iso2', 'avc1', 'dash', 'hvc1', 'iso6', 'mp71', 'heix', 'msf1', 'miaf', 'MiHB', 'MiHE', 'MiPr'])), '互換ブランドの多い動画');
  // 箱の大きさが 0（最後まで）でも、読めた中に avif がなければ AVIF ではない
  assert.ok(!isAvif(ftyp('heic', ['mif1'], 20, 0)));
  assert.ok(!isAvif(new Uint8Array([])));
  assert.ok(!isAvif(new Uint8Array([0, 0, 0, 8, ...enc('ftyp')])));
  // 箱の大きさの外にある avif は、互換ブランドではない
  assert.ok(!isAvif(new Uint8Array([...be32(16), ...enc('ftyp'), ...enc('mif1'), 0, 0, 0, 0, ...enc('avif')])));
});
