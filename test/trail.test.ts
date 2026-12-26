import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addTrail, beatText, beatWait, errorText, IMAGE, isStageScreen, joinTrail, START, TAP, TRAIL_MAX, trailLine } from '../src/lib/trail-lines.ts';

test('動作の記録: 前に開いたときの記録の後ろにつなぎ、多すぎる分は古い行から捨てる', () => {
  assert.equal(trailLine(new Date(2026, 11, 26, 9, 5, 7, 40), 'タップ'), '12/26 09:05:07.040 タップ');
  assert.deepEqual(joinTrail(null, ['b']), ['b']);
  assert.deepEqual(joinTrail('a\nb', ['c']), ['a', 'b', 'c']);
  const many = joinTrail(Array.from({ length: TRAIL_MAX }, (_, i) => `${i}`).join('\n'), ['new']);
  assert.equal(many.length, TRAIL_MAX);
  assert.equal(many[0], '1');
  assert.equal(many.at(-1), 'new');
});

const line = (what: string) => trailLine(new Date(2026, 11, 26), what);
const add = (lines: string[], what: string, n: number) => Array.from({ length: n }).reduce<string[]>((l) => addTrail(l, line(what)), lines);
const count = (lines: string[], what: string) => lines.filter((l) => l === line(what)).length;

test('動作の記録: 3Dを長く開いてタップし続けても、ほかの手がかりと、前に固まったときの記録が残る', () => {
  const beat = beatText('祭壇', 10_020, 238, 84);
  assert.equal(beat, '3D 祭壇 10秒で238コマ・最長0.08秒');
  const frozen = [line(START), line('画面 gacha/altar'), line(beat), line(TAP), line(beat)];
  let lines = joinTrail(frozen.join('\n'), [line(START), line('飾りつけを始めた')]);
  for (let i = 0; i < 40; i++) lines = add(add(lines, beat, 10), TAP, 10);
  assert.deepEqual(lines.slice(0, 5), frozen);
  assert.equal(count(lines, '飾りつけを始めた'), 1);
  assert.equal(count(lines, beat), 2 + 12);
  assert.equal(count(lines, TAP), 1 + 20);
  // いちばん新しい行は必ず残る
  assert.equal(lines.at(-1), line(TAP));
  assert.ok(add(lines, '画面 view', 500).length <= TRAIL_MAX);
});

test('動作の記録: 祭壇・痛バ・マイホーム・眺めるの間だけ、時間がたっても記録を続ける', () => {
  for (const s of ['gacha/altar', 'goods/itabag', '(tabs)/myhome', 'view']) assert.ok(isStageScreen(s), s);
  for (const s of ['', '(tabs)', '(tabs)/settings', 'goods', 'gacha']) assert.ok(!isStageScreen(s), s);
});

test('動作の記録: 祭壇の開き始めは細かく残し、画像の行で前の記録を押し出さず、写真の場所は残さない', () => {
  assert.deepEqual([0, 1, 2, 3, 9].map(beatWait), [1000, 2000, 7000, 10_000, 10_000]);
  const before = [line(START), line('3D 祭壇 描けた')];
  let lines = [...before, line(START)];
  for (let i = 0; i < 400; i++) lines = addTrail(lines, line(`${IMAGE}${i} 渡す 合計1MB`));
  assert.deepEqual(lines.slice(0, 2), before);
  assert.equal(lines.at(-1), line(`${IMAGE}399 渡す 合計1MB`));
  assert.equal(errorText(new Error("can't open 'file:///var/mobile/photos/hikari.jpg'")), "Error: can't open '…'");
  assert.equal(errorText(new Error('no /private/tmp/A.png here')), 'Error: no … here');
});
