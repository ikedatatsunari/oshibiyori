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
