import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { readZip, writeZip } from '../src/lib/backup-zip.ts';

/** 写真の代わり: 決まった並びのバイト列 */
const photo = (seed: number, size: number) => {
  const b = new Uint8Array(size);
  let x = seed * 2654435761;
  for (let i = 0; i < size; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    b[i] = x >>> 24;
  }
  return b;
};

/** 推し20人（写真・ウィジェット・切り抜き）とグッズ50個の写真を入れたバックアップの中身 */
const fullEntries = () => {
  const e: { name: string; bytes: Uint8Array }[] = [];
  let n = 0;
  for (let i = 0; i < 20; i++) for (const size of [300_000, 40_000, 900_000, 120_000]) e.push({ name: `files/${n++}-o${i}.jpg`, bytes: photo(n, size) });
  for (let i = 0; i < 50; i++) e.push({ name: `files/${n++}-g${i}.png`, bytes: photo(n, 400_000) });
  e.push({ name: 'oshibiyori.json', bytes: strToU8(JSON.stringify({ kind: 'oshibiyori-backup', n })) });
  return e;
};

/** バイト列を、ファイルを少しずつ読むのと同じように渡す */
const reader = (all: Uint8Array) => {
  let at = 0;
  return (len: number) => {
    const out = all.subarray(at, Math.min(all.length, at + len));
    at += out.length;
    return out;
  };
};

async function* each<T>(xs: T[]) {
  for (const x of xs) yield x;
}

test('バックアップの zip: 推し20人・グッズ50個分（約45MB）を少しずつ書いて、ふつうの zip として全部読める', async () => {
  const entries = fullEntries();
  const chunks: Uint8Array[] = [];
  let biggest = 0;
  await writeZip(each(entries), (c) => {
    chunks.push(c);
    biggest = Math.max(biggest, c.length);
  });
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  const out = unzipSync(all);
  assert.equal(Object.keys(out).length, entries.length);
  for (const e of entries) assert.deepEqual(out[e.name], e.bytes);
  // 一度に渡すのは写真1枚ぶりより小さい（全体をまとめて持たない）
  assert.ok(biggest <= 900_000 + 1024, `一度に ${biggest} バイト`);
});

test('バックアップの zip: 少しずつ読んで、1つずつ取り出せる（新しい書き方の zip）', async () => {
  const entries = fullEntries();
  const chunks: Uint8Array[] = [];
  await writeZip(each(entries), (c) => chunks.push(c));
  const all = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  const got = new Map<string, Uint8Array>();
  await readZip(reader(all), (name, bytes) => {
    got.set(name, bytes);
  });
  assert.equal(got.size, entries.length);
  for (const e of entries) assert.deepEqual(got.get(e.name), e.bytes);
});

test('バックアップの zip: 前の版で作った zip（まとめて作った形）も少しずつ読める', async () => {
  const entries = fullEntries().slice(-10);
  const old = zipSync(Object.fromEntries(entries.map((e) => [e.name, e.bytes])), { level: 0 });
  const got = new Map<string, Uint8Array>();
  await readZip(reader(old), (name, bytes) => {
    got.set(name, bytes);
  });
  assert.equal(got.size, entries.length);
  for (const e of entries) assert.deepEqual(got.get(e.name), e.bytes);
});

test('バックアップの zip: データだけを見るときは、写真を貯めずに読み飛ばす', async () => {
  const entries = fullEntries();
  const old = zipSync(Object.fromEntries(entries.map((e) => [e.name, e.bytes])), { level: 0 });
  const seen: string[] = [];
  await readZip(
    reader(old),
    (name, bytes) => {
      seen.push(name);
      assert.equal(JSON.parse(strFromU8(bytes)).kind, 'oshibiyori-backup');
    },
    (name) => name === 'oshibiyori.json',
  );
  assert.deepEqual(seen, ['oshibiyori.json']);
});

test('バックアップの zip: 圧縮した zip（ほかのアプリで作り直したもの）も読める', async () => {
  const entries = fullEntries().slice(-5);
  const z = zipSync(Object.fromEntries(entries.map((e) => [e.name, e.bytes])), { level: 6 });
  const got = new Map<string, Uint8Array>();
  await readZip(reader(z), (name, bytes) => {
    got.set(name, bytes);
  });
  for (const e of entries) assert.deepEqual(got.get(e.name), e.bytes);
});
