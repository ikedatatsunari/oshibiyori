import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isOlder, versionFromDisassembly, versionString } from '../scripts/check-ipa-libs.mjs';

test('ipa の確認: libwebp の版の関数の逆アセンブルから版を読み、1.3.2 より古いかを決める', () => {
  // ビルド36の SDWebImageWebPCoder.framework の WebPGetDecoderVersion（1.1.0）
  const b36 = `000000000000c0ac <_WebPGetDecoderVersion>:
    c0ac: 52802000     \tmov\tw0, #0x100              ; =256
    c0b0: 72a00020     \tmovk\tw0, #0x1, lsl #16
    c0b4: d65f03c0     \tret`;
  assert.deepEqual(versionFromDisassembly(b36), [1, 1, 0]);
  assert.ok(isOlder([1, 1, 0]));
  assert.deepEqual(versionFromDisassembly('mov\tw0, #0x600\nmovk\tw0, #0x1, lsl #16\nret'), [1, 6, 0]);
  assert.deepEqual(versionFromDisassembly('mov\tw0, #0x302\nmovk\tw0, #0x1, lsl #16'), [1, 3, 2]);
  assert.ok(!isOlder([1, 3, 2]));
  assert.ok(!isOlder([1, 6, 0]));
  assert.ok(isOlder([1, 3, 1]));
  assert.ok(isOlder([0, 9, 9]));
  assert.equal(versionString([1, 6, 0]), '1.6.0');
  // 読めないものは版にしない（分からないまま通さない）
  assert.equal(versionFromDisassembly('ret'), null);
  assert.equal(versionFromDisassembly('mov\tw1, #0x100'), null);
});

import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { tiedEnough, walk } from '../scripts/check-ipa-libs.mjs';
import { arMembers, parseMachO, stableFunctions, textOf, versionFunctions } from '../scripts/macho.mjs';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/macho/${name}`, import.meta.url));

test('ipa の確認: 作業フォルダの、指す先のないリンクで止まらない（ビルド37で止まった形）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'walk-'));
  try {
    mkdirSync(join(dir, 'Release-iphoneos', 'libwebp'), { recursive: true });
    writeFileSync(join(dir, 'Release-iphoneos', 'libwebp', 'liblibwebp.a'), '');
    symlinkSync('/nonexistent/app.app', join(dir, 'Release-iphoneos', 'app.app'));
    assert.deepEqual(walk(dir), [join(dir, 'Release-iphoneos', 'libwebp', 'liblibwebp.a')]);
    assert.deepEqual(walk(join(dir, 'missing')), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ipa の確認: 名前の消えたアプリ本体でも、同じビルドの .a のコードが入っているかを数えられる', () => {
  // .a には目次（__.SYMDEF）と、組んだファイルが入っている
  const lib = arMembers(fixture('liblibwebp.a')).filter((m) => parseMachO(m.data));
  assert.deepEqual(lib.map((m) => m.name), ['webp_fake.o']);
  const obj = parseMachO(lib[0].data);
  assert.ok(obj);
  // .a の中の版を返す関数は、名前がなくても形で見つかる（1.6.0 が2つ）
  assert.equal(versionFunctions(textOf(obj)!).get(0x010600), 2);
  const funcs = stableFunctions(obj!, 16);
  assert.ok(funcs.length >= 4, `関数 ${funcs.length} 個`);
  const app = textOf(parseMachO(fixture('app-new'))!)!;
  const old = textOf(parseMachO(fixture('app-old'))!)!;
  // 本物のアプリと同じく、使われない版の関数はリンクで消えている
  assert.equal(versionFunctions(app).size, 0);
  const count = (text: Buffer) => funcs.filter((f) => text.indexOf(f) >= 0).length;
  assert.ok(tiedEnough(count(app), funcs.length), `一致 ${count(app)}/${funcs.length}`);
  // 1つでもちがう関数がある古い libwebp では、一致が足りない
  assert.ok(!tiedEnough(count(old), funcs.length), `一致 ${count(old)}/${funcs.length}`);
});

test('ipa の確認: 一致の決め方', () => {
  assert.ok(tiedEnough(400, 420));
  assert.ok(!tiedEnough(300, 420), '8割に届かない');
  assert.ok(tiedEnough(9, 9), '関数が少ない部品は、全部一致すればよい');
  assert.ok(!tiedEnough(0, 0));
  assert.ok(!tiedEnough(9, 30), '少なすぎる');
});
