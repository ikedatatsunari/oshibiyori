// 全画面で眺めるときのカメラの計算（three.js や画面の部品を使わない計算だけを置く）
export type Vec3 = [number, number, number];
/** 見ている点 at のまわりを回るカメラ。pitch は上から見下ろすほど大きい */
export type Look = { yaw: number; pitch: number; r: number; at: Vec3 };
/** 自動で寄って見せる場所。w・h は、そのとき画面に入れる幅と高さ */
export type ViewStop = { at: Vec3; yaw: number; pitch: number; w: number; h: number };
export type ViewScene = {
  fov: number;
  at: Vec3;
  yaw: number;
  pitch: number;
  /** 縦に長い画面で全体を見せるときの pitch（上から見るほど、縦の広さを使える） */
  tallPitch: number;
  /** 全体を見せるとき、画面から切れてはいけない点 */
  must: Vec3[];
  limits: { yaw: [number, number]; pitch: [number, number]; near: number };
  /** 寄ったときに、見る点を動かせる範囲（向かい合う2つの角） */
  box: [Vec3, Vec3];
  stops: ViewStop[];
};
export type Size = { w: number; h: number };

const lim = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tanHalf = (fov: number) => Math.tan((fov * Math.PI) / 360);

/** カメラの向き（見ている点からカメラへ・画面の右・画面の上） */
export function axes(yaw: number, pitch: number): { back: Vec3; right: Vec3; up: Vec3 } {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  return { back: [sy * cp, sp, cy * cp], right: [cy, 0, -sy], up: [-sy * sp, cp, -cy * sp] };
}

export function cameraPos(l: Look): Vec3 {
  const { back } = axes(l.yaw, l.pitch);
  return [l.at[0] + back[0] * l.r, l.at[1] + back[1] * l.r, l.at[2] + back[2] * l.r];
}

/** 点が画面のどこに映るか（-1..1。画面の外は1を超える） */
export function project(p: Vec3, l: Look, fov: number, size: Size): { x: number; y: number } {
  const { back, right, up } = axes(l.yaw, l.pitch);
  const d: Vec3 = [p[0] - l.at[0], p[1] - l.at[1], p[2] - l.at[2]];
  const depth = (l.r - dot(d, back)) * tanHalf(fov);
  return { x: dot(d, right) / (depth * (size.w / size.h)), y: dot(d, up) / depth };
}

const EDGE = { x: 0.95, y: 0.86 };

/** 全部の点が画面の中（EDGE の内側）に入る、いちばん近い距離 */
export function fitDistance(points: Vec3[], at: Vec3, yaw: number, pitch: number, fov: number, size: Size): number {
  const { back, right, up } = axes(yaw, pitch);
  const ty = tanHalf(fov) * EDGE.y;
  const tx = tanHalf(fov) * EDGE.x * (size.w / size.h);
  return Math.max(
    ...points.map((p) => {
      const d: Vec3 = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
      return dot(d, back) + Math.max(Math.abs(dot(d, right)) / tx, Math.abs(dot(d, up)) / ty);
    }),
  );
}

/** 触っていないときのゆれの大きさ（左右・上下） */
export const SWAY = { yaw: 0.1, pitch: 0.02 };

/** 全体が入る見え方。ゆれても端が切れない距離にする */
export function wideLook(s: ViewScene, size: Size): Look {
  const pitch = mix(s.pitch, s.tallPitch, lim((size.h / size.w - 1.2) / 0.9, 0, 1));
  const { right, up } = axes(s.yaw, pitch);
  let look: Look = { yaw: s.yaw, pitch, r: 0, at: s.at };
  // 距離を決めては、映った範囲のまん中が画面のまん中に来るように、見る点をずらす
  for (let i = 0; i < 5; i++) {
    const r = Math.max(s.limits.near, ...[-SWAY.yaw, 0, SWAY.yaw].map((k) => fitDistance(s.must, look.at, s.yaw + k, pitch, s.fov, size)));
    look = { ...look, r };
    if (i === 4) break;
    const seen = s.must.map((p) => project(p, look, s.fov, size));
    const off = (k: 'x' | 'y') => ((Math.max(...seen.map((p) => p[k])) + Math.min(...seen.map((p) => p[k]))) / 2) * tanHalf(s.fov) * r * (k === 'x' ? size.w / size.h : 1);
    const [dx, dy] = [off('x'), off('y')];
    look = { ...look, at: look.at.map((v, j) => v + right[j] * dx + up[j] * dy) as Vec3 };
  }
  return look;
}

export function stopLook(s: ViewScene, p: ViewStop, size: Size): Look {
  const t = tanHalf(s.fov);
  return { yaw: p.yaw, pitch: p.pitch, at: p.at, r: Math.max(s.limits.near, p.h / 2 / t, p.w / 2 / (t * (size.w / size.h))) };
}

/** 動かせる範囲に収める。引くほど見る点は真ん中へ戻り、全体が見える所では必ず真ん中になる */
export function clampLook(l: Look, s: ViewScene, wide: Look): Look {
  const r = lim(l.r, s.limits.near, Math.max(s.limits.near, wide.r * 1.06));
  const free = wide.r > s.limits.near ? lim((wide.r - r) / ((wide.r - s.limits.near) * 0.35), 0, 1) : 0;
  const at = l.at.map((v, i) => mix(wide.at[i], lim(v, s.box[0][i], s.box[1][i]), free)) as Vec3;
  return { yaw: lim(l.yaw, ...s.limits.yaw), pitch: lim(l.pitch, ...s.limits.pitch), r, at };
}

/** 画面の点 a の下にあった物が点 b の下に来るように、距離を r に変える（点は画面の左上から） */
export function zoomLook(from: Look, r: number, a: { x: number; y: number }, b: { x: number; y: number }, fov: number, size: Size): Look {
  const { right, up } = axes(from.yaw, from.pitch);
  const per = (2 * tanHalf(fov)) / size.h;
  const dx = (a.x - size.w / 2) * per * from.r - (b.x - size.w / 2) * per * r;
  const dy = (size.h / 2 - a.y) * per * from.r - (size.h / 2 - b.y) * per * r;
  return { ...from, r, at: from.at.map((v, i) => v + right[i] * dx + up[i] * dy) as Vec3 };
}

/** 2回タップ：引いて見ているときはその場所へ寄り、寄っているときは全体へ戻る */
export function doubleTapLook(from: Look, p: { x: number; y: number }, s: ViewScene, wide: Look, size: Size): Look {
  if (from.r < wide.r * 0.75) return wide;
  return clampLook(zoomLook(from, Math.max(s.limits.near, wide.r * 0.42), p, { x: size.w / 2, y: size.h / 2 }, s.fov, size), s, wide);
}

const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
const lookMix = (a: Look, b: Look, k: number): Look => ({
  yaw: mix(a.yaw, b.yaw, k),
  pitch: mix(a.pitch, b.pitch, k),
  r: mix(a.r, b.r, k),
  at: a.at.map((v, i) => mix(v, b.at[i], k)) as Vec3,
});

export const TOUR = { wide: 7, hold: 4, move: 4.5 };

/** 自動で見せる順番：全体 → 飾った物を1つずつ → 全体。t は始めてからの秒数 */
export function tourLook(wide: Look, stops: Look[], t: number): Look {
  if (!stops.length) return wide;
  const total = TOUR.wide + TOUR.move + stops.length * (TOUR.hold + TOUR.move);
  let k = t % total;
  const shots = [wide, ...stops];
  for (let i = 0; i < shots.length; i++) {
    const hold = i ? TOUR.hold : TOUR.wide;
    if (k < hold) return shots[i];
    k -= hold;
    if (k < TOUR.move) return lookMix(shots[i], shots[(i + 1) % shots.length], ease(k / TOUR.move));
    k -= TOUR.move;
  }
  return wide;
}

/** いまの見え方を、目標へなめらかに近づける（1秒のコマ数が変わっても速さは同じ） */
export function follow(cur: Look, goal: Look, speed: number, dt: number): Look {
  return lookMix(cur, goal, 1 - Math.exp(-speed * dt));
}

/** 全画面で描く点の数の上限。超える分は少し小さく描いて引きのばす（熱と電池のため） */
export const PIXEL_BUDGET = { high: 1_600_000, low: 850_000 };
export function renderScale(size: Size, dpr: number, quality: 'high' | 'low'): number {
  const px = size.w * size.h * dpr * dpr;
  return Math.max(0.5, Math.min(1, Math.sqrt(PIXEL_BUDGET[quality] / Math.max(1, px))));
}

/** 平面の絵の拡大と位置（画面の真ん中からのずれ） */
export type Flat = { scale: number; x: number; y: number };
export const FLAT_MAX = 4;
/** 拡大した分だけ動かせる。もとの大きさでは真ん中に戻る。content は scale 1 のときの絵の大きさ */
export function clampFlat(f: Flat, content: Size, size: Size): Flat {
  const scale = lim(f.scale, 1, FLAT_MAX);
  const mx = Math.max(0, (content.w * scale - size.w) / 2);
  const my = Math.max(0, (content.h * scale - size.h) / 2);
  return { scale, x: lim(f.x, -mx, mx), y: lim(f.y, -my, my) };
}
/** 画面の点 a の下の絵が点 b の下に来るように拡大する */
export function zoomFlat(from: Flat, scale: number, a: { x: number; y: number }, b: { x: number; y: number }, content: Size, size: Size): Flat {
  const s = lim(scale, 1, FLAT_MAX);
  const k = s / from.scale;
  const [cx, cy] = [size.w / 2, size.h / 2];
  return clampFlat({ scale: s, x: b.x - cx - (a.x - cx - from.x) * k, y: b.y - cy - (a.y - cy - from.y) * k }, content, size);
}

/**
 * 眺めている間だけ、画面が自動で消えないようにする。
 * open してから close するまでの間しか on にしない。幕の途中で画面を離れ、あとから touch が届いても on にはならない。
 */
export function awakeKeeper(o: { on: () => void; off: () => void; /** 長く触っていないとき */ onRest: () => void; restMs: number }) {
  let live = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const touch = () => {
    if (!live) return;
    clearTimeout(timer);
    o.on();
    timer = setTimeout(() => {
      o.off();
      o.onRest();
    }, o.restMs);
  };
  return {
    open() {
      live = true;
      touch();
    },
    touch,
    close() {
      clearTimeout(timer);
      if (live) o.off();
      live = false;
    },
  };
}
