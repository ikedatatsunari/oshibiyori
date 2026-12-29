import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { glFileUri, guardUploads, imageHead } from '../src/lib/gl-image.ts';
import { CALM_MS, hidden, missed, MISS_LIMIT, opensIn3D, parseStart, REST_MS, shown, type GlStart } from '../src/lib/gl-start.ts';
import { createRereads, needsShot, nextShot, REREADS, SHOT_LIMIT, type Shot } from '../src/lib/image-tries.ts';
import { catchFrame, catchRender } from '../src/components/gacha3d/catch-render.ts';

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
  const skipped: string[] = [];
  guardUploads(gl, (uri) => files.includes(uri), (uri) => skipped.push(uri));
  gl.texSubImage2D(0, 0, { localUri: '/private/shot.png' });
  gl.texSubImage2D(0, 0, { localUri: 'file:///gone.png' });
  assert.deepEqual([skipped, sent.length], [['/private/shot.png', 'file:///gone.png'], 0]);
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
  const s = (misses: number) => JSON.stringify({ build: '36', misses, at: now, open: null });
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

/** 端末に残る記録だけを通して、次の起動へ渡す */
const relaunch = (s: GlStart) => parseStart(JSON.stringify(s), '36');
const T0 = 1_800_000_000_000;

test('落ちた回数: 開いて何分たってから落ちても、見せている間なら次の起動で1回と数える', () => {
  let s = relaunch(shown(parseStart(null, '36'), T0));
  assert.deepEqual([s.misses, s.open], [1, null]);
  assert.ok(opensIn3D(s, T0 + 600_000));
  s = relaunch(shown(s, T0 + 600_000));
  assert.equal(s.misses, 2);
  assert.ok(!opensIn3D(s, T0 + 700_000));
  // 数えるのは1回だけ（3Dを開かずに起動し直しても増えない）
  assert.equal(relaunch(s).misses, 2);
});

test('落ちた回数: 画面を離れる・裏に回す・そのあと終了するのは数えない', () => {
  const s = shown(parseStart(null, '36'), T0);
  for (const ms of [0, 500, CALM_MS, 3_600_000]) assert.equal(relaunch(hidden(s, ms)).misses, 0, `${ms}`);
});

test('落ちた回数: 8秒以上見せてふつうに離れたら0に戻り、すぐ離れたときは前の回数のまま', () => {
  const once = missed(parseStart(null, '36'), T0);
  assert.equal(hidden(shown(once, T0 + 1000), CALM_MS - 1).misses, 1);
  assert.equal(hidden(shown(once, T0 + 1000), CALM_MS).misses, 0);
  // たまに落ちるだけなら、間にうまく動いた回があるので平面にならない
  let s = parseStart(null, '36');
  for (let i = 0; i < 6; i++) {
    s = relaunch(shown(s, T0 + i * 1e6));
    assert.ok(opensIn3D(s, T0 + i * 1e6 + 1000));
    s = hidden(shown(s, T0 + i * 1e6 + 1000), 20_000);
  }
  // 休みが明けて3Dに戻ったあと、すぐ離れても、また休みにはならない
  const rested = hidden(shown({ ...once, misses: 2 }, T0 + REST_MS), 1000);
  assert.ok(opensIn3D(rested, T0 + REST_MS + 2000));
});

test('落ちた回数は、祭壇・ガチャの痛バ・グッズの痛バ・部屋で別々に数える', () => {
  const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  const all = ['components/gacha3d/use3d.tsx', 'app/(tabs)/myhome.tsx'].flatMap((p) => [...read(p).matchAll(/createGlGuard\('([^']+)'\)/g)].map((m) => m[1]));
  assert.deepEqual(all.sort(), ['altar', 'gacha-bag', 'itabag', 'room']);
  assert.match(read('app/gacha/altar.tsx'), /use3D\(tab === 'altar' \? 'altar' : 'gacha-bag'\)/);
  assert.match(read('app/goods/itabag.tsx'), /use3D\('itabag'\)/);
});

test('読めない画像は決まった回数だけ読み直し、写し直しも上限で止まる', () => {
  const r = createRereads();
  assert.equal([1, 2, 3, 4].filter(() => r.take('a')).length, REREADS);
  assert.ok(r.take('b'));
  r.forget('a');
  assert.ok(r.take('a'));

  // 写しても写しても読めないとき
  let last: Shot = { key: '', gone: 0, shots: 0 };
  let shots = 0;
  for (let gone = 0; gone < 20; gone++) {
    if (!needsShot(last, 'k', gone)) continue;
    last = nextShot(last, 'k', gone);
    shots++;
  }
  assert.equal(shots, SHOT_LIMIT);
  // 読めている間は写し直さず、中身が変わればまた写す
  assert.ok(!needsShot({ key: 'k', gone: 1, shots: 1 }, 'k', 1));
  assert.ok(needsShot(last, 'k2', 20));
  assert.equal(nextShot(last, 'k2', 20).shots, 1);
});

test('毎コマの処理の例外も受け止め、1回だけ知らせて、そのあとは何も動かさない', () => {
  const fails: string[] = [];
  const gl = { render: () => {} };
  catchRender(gl as never, (m) => fails.push(m));
  let ran = 0;
  const bad = catchFrame(() => {
    throw new TypeError('x');
  });
  const good = catchFrame(() => void ran++);
  const frame = (f: typeof bad) => f({ gl } as never, 0.016);
  frame(good);
  frame(bad);
  frame(bad);
  frame(good);
  assert.deepEqual([fails, ran], [['TypeError: x'], 1]);
  // 別の3D（眺める画面と元の画面）は止めない
  const other = { render: () => {} };
  catchRender(other as never);
  good({ gl: other } as never, 0.016);
  assert.equal(ran, 2);
});

test('3Dの部品はどれも、例外を受け止める useFrame を使う', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir, { recursive: true }) as string[]) {
    if (!/\.tsx?$/.test(f) || /gacha3d\/(gl(\.web)?\.tsx|catch-render\.ts)$/.test(f)) continue;
    assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /import \{[^}]*useFrame[^}]*\} from '@react-three/, f);
  }
});
