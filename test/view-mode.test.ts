import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { awakeKeeper, clampFlat, clampLook, doubleTapLook, project, renderScale, stopLook, SWAY, TOUR, tourLook, wideLook, zoomFlat, zoomLook, type Vec3, type ViewScene } from '../src/lib/view-mode.ts';

const scene: ViewScene = {
  fov: 40,
  at: [0, 1.7, -0.7],
  yaw: 0,
  pitch: 0.27,
  tallPitch: 0.4,
  must: [[-1.8, 0, 0.36], [1.8, 0, 0.36], [-0.6, 3.4, -1.86], [0.6, 3.4, -1.86]],
  limits: { yaw: [-0.6, 0.6], pitch: [0, 0.6], near: 2 },
  box: [[-1.6, 0.4, -1.9], [1.6, 3, 0.2]],
  stops: [{ at: [1, 1, 0], yaw: 0.2, pitch: 0.1, w: 1.2, h: 1.3 }],
};
// iPhone SE・標準・Pro Max・横長
const SIZES = [{ w: 375, h: 667 }, { w: 393, h: 852 }, { w: 440, h: 956 }, { w: 852, h: 393 }];
const close = (a: number, b: number, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} と ${b}`);

test('眺める: どの大きさの画面でも、ゆれている間も、飾った物の端が切れない', () => {
  for (const size of SIZES) {
    const wide = wideLook(scene, size);
    for (const k of [-SWAY.yaw, 0, SWAY.yaw])
      for (const p of scene.must) {
        const s = project(p, { ...wide, yaw: wide.yaw + k }, scene.fov, size);
        assert.ok(Math.abs(s.x) <= 0.96 && Math.abs(s.y) <= 0.87, JSON.stringify({ size, p, s }));
      }
    // 引きすぎて小さくならない（どれかの点は端の近くにある）
    const max = Math.max(...scene.must.map((p) => { const s = project(p, wide, scene.fov, size); return Math.max(Math.abs(s.x) / 0.95, Math.abs(s.y) / 0.86); }));
    assert.ok(max > 0.85);
  }
});

test('眺める: 2本指で寄ると、指の下の物が指の下に残る', () => {
  const size = SIZES[1];
  const wide = wideLook(scene, size);
  const a = { x: 300, y: 250 };
  const b = { x: 250, y: 320 };
  const ndc = (p: { x: number; y: number }) => ({ x: (p.x / size.w) * 2 - 1, y: 1 - (p.y / size.h) * 2 });
  // a の下にある、見ている面の上の点
  const at = zoomLook(wide, wide.r, a, { x: size.w / 2, y: size.h / 2 }, scene.fov, size).at as Vec3;
  close(project(at, wide, scene.fov, size).x, ndc(a).x);
  const s = project(at, zoomLook(wide, wide.r / 2, a, b, scene.fov, size), scene.fov, size);
  close(s.x, ndc(b).x);
  close(s.y, ndc(b).y);
});

test('眺める: 引くと必ず全体の真ん中へ戻り、寄りすぎ・回しすぎは止まる', () => {
  const wide = wideLook(scene, SIZES[1]);
  const out = clampLook({ yaw: 9, pitch: -9, r: 99, at: [9, 9, 9] }, scene, wide);
  assert.deepEqual(out.at, wide.at);
  assert.equal(out.yaw, 0.6);
  assert.equal(out.pitch, 0);
  close(out.r, wide.r * 1.06);
  const near = clampLook({ yaw: 0, pitch: 0, r: 0.1, at: [9, 9, 9] }, scene, wide);
  assert.equal(near.r, 2);
  [1.6, 3, 0.2].forEach((v, i) => close(near.at[i], v));
});

test('眺める: 2回タップで近づき、もう1回で全体に戻る', () => {
  const size = SIZES[0];
  const wide = wideLook(scene, size);
  const near = doubleTapLook(wide, { x: 100, y: 300 }, scene, wide, size);
  assert.ok(near.r < wide.r * 0.5);
  assert.ok(near.at[0] < 0);
  assert.equal(doubleTapLook(near, { x: 100, y: 300 }, scene, wide, size), wide);
});

test('眺める: 自動で見せる動きは、全体から始まり、飾った物で止まり、とぎれずにくり返す', () => {
  const size = SIZES[1];
  const wide = wideLook(scene, size);
  const stops = scene.stops.map((p) => stopLook(scene, p, size));
  assert.equal(tourLook(wide, stops, 0), wide);
  assert.equal(tourLook(wide, stops, TOUR.wide + TOUR.move + 1), stops[0]);
  const total = TOUR.wide + TOUR.hold + TOUR.move * 2;
  let last = tourLook(wide, stops, 0);
  for (let t = 0; t < total * 2; t += 1 / 30) {
    const l = tourLook(wide, stops, t);
    assert.ok(Math.abs(l.r - last.r) < 0.2);
    last = l;
  }
  assert.equal(tourLook(wide, [], 40), wide);
});

test('眺める: 描く点の数は上限を超えない（iPhone 11・SE はそのまま、3倍の画面は少し小さく）', () => {
  assert.equal(renderScale({ w: 375, h: 667 }, 2, 'high'), 1);
  assert.equal(renderScale({ w: 414, h: 896 }, 2, 'high'), 1);
  const k = renderScale({ w: 440, h: 956 }, 3, 'high');
  assert.ok(k > 0.6 && k < 0.7);
  assert.ok(renderScale({ w: 414, h: 896 }, 2, 'low') < 0.8);
});

test('眺める（平面）: 拡大した分だけ動かせて、画面の外へ逃げない', () => {
  const size = SIZES[1];
  const content = { w: 393, h: 500 };
  assert.deepEqual(clampFlat({ scale: 0.5, x: 80, y: 80 }, content, size), { scale: 1, x: 0, y: 0 });
  const f = zoomFlat({ scale: 1, x: 0, y: 0 }, 9, { x: 393, y: 426 }, { x: 393, y: 426 }, content, size);
  assert.equal(f.scale, 4);
  close(f.x, -(393 * 3) / 2);
});

test('眺める: 画面を消さない設定は、離れたら必ず外れ、離れたあとに付くこともない', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let on = false;
  let rests = 0;
  const k = awakeKeeper({ on: () => (on = true), off: () => (on = false), onRest: () => rests++, restMs: 1000 });
  // 入る前に離れ、あとから幕の終わりや指の動きが届いた
  k.close();
  k.touch();
  assert.equal(on, false);
  // 眺めている途中で離れた
  k.open();
  assert.equal(on, true);
  k.close();
  assert.equal(on, false);
  k.touch();
  t.mock.timers.tick(5000);
  assert.equal(on, false);
  assert.equal(rests, 0);
  // 触らないと外れ、触るとまた付き、触っている間は続く
  k.open();
  t.mock.timers.tick(900);
  k.touch();
  t.mock.timers.tick(900);
  assert.equal(on, true);
  t.mock.timers.tick(100);
  assert.equal(on, false);
  assert.equal(rests, 1);
  k.touch();
  assert.equal(on, true);
  k.close();
  assert.equal(on, false);
});

test('動いている3Dの大きさを途中で変えない（iPhoneで絵が止まる・固まるおそれがあるため）', () => {
  const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
  // 3Dは必ず、大きさを固定する入れ物の中に置く
  for (const p of ['components/gacha3d/kit.tsx', 'components/gacha3d/viewer.tsx', 'components/room3d.tsx']) assert.match(read(p), /<FixedGL [^\n]*>\s*<Canvas/, p);
  // 飾りつけ・模様替えで変わるのは、見せる高さだけ
  assert.match(read('app/gacha/altar.tsx'), /fullHeight=\{W \* 1\.15\} height=\{stageH\}/);
  assert.match(read('app/(tabs)/myhome.tsx'), /fullHeight=\{w \* 1\.2\}\s*height=\{roomH\}/);
});
