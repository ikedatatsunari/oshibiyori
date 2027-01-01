import assert from 'node:assert/strict';
import { test } from 'node:test';

import { openClock } from '../src/lib/gacha/open-clock.ts';

/** コマの間隔（秒）を順に渡し、音は lag だけ遅れて進むとして、絵の時刻を返す */
function run(gaps: number[], lag = 0, sound = true) {
  const c = openClock();
  let real = 0;
  return gaps.map((dt, i) => {
    real += dt;
    const heard = sound && i % 6 === 0 && real > lag ? real - lag : null;
    return { real, now: c.tick(dt, heard) };
  });
}
const steady = (n: number) => Array.from({ length: n }, () => 1 / 60);

test('開封の時計: コマが一定なら、絵は音と同じ時刻を進む', () => {
  for (const f of run(steady(300))) assert.ok(Math.abs(f.now - f.real) < 0.004);
});

test('開封の時計: 0.3秒止まっても、絵は飛ばずに、1秒以内に音へ追いつく', () => {
  const out = run([...steady(60), 0.3, ...steady(120)]);
  for (let i = 1; i < out.length; i++) {
    const step = out[i].now - out[i - 1].now;
    assert.ok(step > 0 && step < 0.045, `${i} ${step}`);
  }
  assert.ok(Math.abs(out[120].now - out[120].real) < 0.02);
});

test('開封の時計: コマの間隔がばらついても、動きのばらつきは半分より小さい', () => {
  const gaps = Array.from({ length: 300 }, (_, i) => 1 / 60 + (i % 2 ? 0.005 : -0.005));
  const steps = run(gaps).slice(60).map((f, i, a) => (i ? f.now - a[i - 1].now : 1 / 60));
  assert.ok(Math.max(...steps) - Math.min(...steps) < 0.005);
});

test('開封の時計: 音が遅れて鳴っていれば、絵も音に合わせる。戻ることはない', () => {
  const out = run(steady(300), 0.12);
  assert.ok(Math.abs(out[299].now - (out[299].real - 0.12)) < 0.01);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].now > out[i - 1].now);
});

test('開封の時計: 音が出なくても進み、画面を離れていた間は進まない', () => {
  const out = run(steady(60), 0, false);
  assert.ok(Math.abs(out[59].now - 1) < 0.01);
  const c = openClock();
  assert.equal(c.tick(30, null), 0);
});
