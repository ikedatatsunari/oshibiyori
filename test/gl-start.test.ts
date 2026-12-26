import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { glFileUri, guardUploads, imageHead } from '../src/lib/gl-image.ts';
import { MISS_LIMIT, opensIn3D, parseStart, REST_MS } from '../src/lib/gl-start.ts';

const asset = (p: string) => new Uint8Array(readFileSync(new URL(`../assets/${p}`, import.meta.url)));

/** iPhone の expo-gl と同じ決まり：file:// で始まり、端末にあるファイルだけを読む。それ以外は空のまま渡って落ちる */
function iphoneGL(files: string[]) {
  const sent: string[] = [];
  const send = (...args: unknown[]) => {
    const d = args.at(-1) as { localUri?: string } | null;
    if (!d || typeof d.localUri !== 'string') return void sent.push('pixels');
    if (!d.localUri.startsWith('file://') || !files.includes(d.localUri)) throw new Error('アプリが落ちる');
    sent.push(d.localUri);
  };
  return { gl: { texImage2D: send, texSubImage2D: send }, sent };
}

test('3Dの画像: 画面を写した画像（file:// が付かない）も、iPhoneが読める場所の形にして渡す', () => {
  const shot = '/private/var/mobile/tmp/ReactNative/A B.png';
  const { gl, sent } = iphoneGL(['file:///private/var/mobile/tmp/ReactNative/A%20B.png']);
  assert.throws(() => gl.texSubImage2D(0, 0, { localUri: shot }));
  gl.texSubImage2D(0, 0, { localUri: glFileUri(shot) });
  assert.equal(sent.length, 1);
  assert.equal(glFileUri('file:///a/b+c.jpg'), 'file:///a/b%2Bc.jpg');
  assert.equal(glFileUri('file:///a/%E6%8E%A8.jpg'), 'file:///a/%E6%8E%A8.jpg');
});

test('3Dの画像: 読めないファイルや消えたファイルは描画に渡さず、ほかの画像はそのまま渡す', () => {
  const files = ['file:///ok.png'];
  const { gl, sent } = iphoneGL(files);
  let skipped = 0;
  guardUploads(gl, (uri) => files.includes(uri), () => skipped++);
  gl.texSubImage2D(0, 0, { localUri: '/private/shot.png' });
  gl.texSubImage2D(0, 0, { localUri: 'file:///gone.png' });
  assert.deepEqual([skipped, sent.length], [2, 0]);
  gl.texSubImage2D(0, 0, { localUri: 'file:///ok.png' });
  gl.texImage2D(0, 0, new Uint8Array(4));
  gl.texImage2D(0, 0, null);
  assert.deepEqual(sent, ['file:///ok.png', 'pixels', 'pixels']);
});

test('3Dの画像: 読める形式（JPEG・PNG）だけ大きさが分かり、ほかの形式や壊れたファイルは分ける', () => {
  assert.deepEqual(imageHead(asset('chara/ryusei_chibi.png')) !== null, true);
  const jpg = asset('gacha/cardbg.jpg');
  assert.ok(imageHead(jpg)!.width > 100);
  assert.equal(imageHead(jpg.slice(0, 40)), null);
  assert.equal(imageHead(asset('studio/bg-lace.webp')), null);
  assert.equal(imageHead(new Uint8Array()), null);
  // HEIC の先頭
  assert.equal(imageHead(new TextEncoder().encode('\0\0\0\x18ftypheic\0\0\0\0mif1heic')), null);
});

test('3Dで使う同梱の画像は、すべて iPhone の3Dが読める形式', () => {
  for (const dir of ['gacha', 'room3d', 'chara', 'items', 'gacha3d']) {
    for (const f of readdirSync(new URL(`../assets/${dir}/`, import.meta.url), { recursive: true }) as string[]) {
      if (/\.(png|jpe?g|webp|heic|gif)$/i.test(f)) assert.ok(imageHead(asset(`${dir}/${f}`)), `${dir}/${f}`);
    }
  }
});

test('いつも3Dから始め、続けて落ちたときだけ休み、版が替わるか1日たてば3Dに戻る', () => {
  const now = 1_800_000_000_000;
  assert.ok(opensIn3D(parseStart(null, '36'), now));
  // 以前の版の記録や壊れた記録では平面にしない
  for (const raw of ['broken', 'probing', '{}', 'null']) assert.ok(opensIn3D(parseStart(raw, '36'), now), raw);
  const s = (misses: number) => JSON.stringify({ build: '36', misses, at: now });
  assert.ok(opensIn3D(parseStart(s(1), '36'), now));
  assert.ok(!opensIn3D(parseStart(s(MISS_LIMIT), '36'), now + 1000));
  assert.ok(opensIn3D(parseStart(s(MISS_LIMIT), '37'), now + 1000));
  assert.ok(opensIn3D(parseStart(s(MISS_LIMIT), '36'), now + REST_MS));
  // 時計が戻っても、いつまでも平面のままにしない
  assert.ok(opensIn3D(parseStart(s(MISS_LIMIT), '36'), now - 1000));
});

test('3Dの画面はどれも、描く前に画像の見張りと例外の受け止めを付ける', () => {
  for (const p of ['gacha3d/kit.tsx', 'gacha3d/viewer.tsx', 'room3d.tsx']) {
    const src = readFileSync(new URL(`../src/components/${p}`, import.meta.url), 'utf8');
    assert.equal(src.match(/<Canvas\n/g)?.length, src.match(/protectGL\(gl, onFail\)/g)?.length, p);
  }
});
