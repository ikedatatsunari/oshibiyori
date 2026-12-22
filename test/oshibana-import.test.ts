import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strToU8, zipSync } from 'fflate';

import { importOshibana, toHex, toYMD } from '../src/lib/oshibana-import.ts';

const json = (o: unknown) => strToU8(JSON.stringify(o));

test('empty export (same shape as the real sample) is recognised with no oshi', () => {
  const zip = zipSync({
    'index.json': json({ exportedAt: '2026-12-10T05:00:34.837358', firebaseId: 'abc', device: { os: 'iOS' }, oshiIds: [], galleryIds: [], galleryItemIds: [], groupIds: [] }),
    'profile/index.json': json({ displayName: 'テスト', defaultAvatarColor: '#2AA148' }),
    'group/index.json': json([]),
    'dictionary/index.json': json([]),
  });
  const r = importOshibana(zip);
  assert.equal(r.isOshibana, true);
  assert.equal(r.oshis.length, 0);
  assert.match(r.warnings.join(), /推しが登録されていません/);
  assert.ok(!r.shape.includes('テスト'), 'shape must not leak values');
});

test('guessed oshi folder: name, colors (hex and Flutter int), dates, photo', () => {
  const zip = zipSync({
    'index.json': json({ oshiIds: ['id123'], galleryIds: [], galleryItemIds: [], groupIds: [] }),
    'oshi/id123/index.json': json({
      name: 'ひかり',
      createdAt: '2025-01-01T00:00:00',
      colors: ['#FF6FA5', 0xff44aa44],
      birthday: '2001-12-24T00:00:00.000',
      oshiStartedAt: '2023-04-01T00:00:00.000',
      anniversaries: [{ title: '1stライブ', date: '2026-03-15T00:00:00.000', repeat: false }],
    }),
    'oshi/id123/avatar.jpg': new Uint8Array([1, 2, 3]),
  });
  const r = importOshibana(zip);
  assert.equal(r.oshis.length, 1);
  const o = r.oshis[0];
  assert.equal(o.name, 'ひかり');
  assert.deepEqual(o.colors, ['#FF6FA5', '#44AA44']);
  assert.equal(o.photo?.path, 'oshi/id123/avatar.jpg');
  const byTitle = Object.fromEntries(o.anniversaries.map((a) => [a.title, a]));
  assert.equal(byTitle['誕生日'].date, '2001-12-24');
  assert.equal(byTitle['誕生日'].kind, 'birthday');
  assert.equal(byTitle['推し始めた日'].kind, 'oshi-start');
  assert.equal(byTitle['1stライブ'].repeatYearly, false);
  assert.ok(!o.anniversaries.some((a) => a.date === '2025-01-01'), 'createdAt is not an anniversary');
  assert.ok(!r.shape.includes('id123'), 'ids are masked in shape');
  assert.ok(!r.shape.includes('ひかり'));
});

test('single-file oshi and wrapped root folder', () => {
  const zip = zipSync({
    'export/index.json': json({ oshiIds: ['x9'] }),
    'export/oshis/x9.json': json({ displayName: 'そら', themeColor: 'FF3A6FF2', debutDate: { year: 2020, month: 6, day: 1 } }),
  });
  const r = importOshibana(zip);
  assert.equal(r.oshis[0].name, 'そら');
  assert.deepEqual(r.oshis[0].colors, ['#3A6FF2']);
  assert.equal(r.oshis[0].anniversaries[0].kind, 'debut');
  assert.equal(r.oshis[0].anniversaries[0].date, '2020-06-01');
});

test('value helpers', () => {
  assert.equal(toHex('#abcdef'), '#ABCDEF');
  assert.equal(toHex('0xFF112233'), '#112233');
  assert.equal(toHex('hello'), null);
  assert.equal(toYMD('2024/2/9'), '2024-02-09');
  assert.equal(toYMD({ _seconds: 1700000000 }) !== null, true);
  assert.equal(toYMD('not a date'), null);
});

test('toYMD rejects days that do not exist in that month', () => {
  assert.equal(toYMD('2000-02-31'), null);
  assert.equal(toYMD('2023-02-29'), null);
  assert.equal(toYMD('2024-02-29'), '2024-02-29');
  assert.equal(toYMD('2024-04-31'), null);
  assert.equal(toYMD({ year: 2024, month: 6, day: 31 }), null);
});
