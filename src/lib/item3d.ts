// 動く3DのSSR・URアイテム（絵の対応は components/item3d-assets.ts）。
// 絵は scripts/item3d で描いた自作の物。止まった絵（いちばんきれいな瞬間）と、コマを並べた動く絵の2枚で1組

/** 1枚の絵として置ける物（スタンプ・インテリア・お部屋の見本）。id はアイテムの id と同じ */
export const SPRITE3D_IDS = [
  'st-gem', 'st-ryusei', 'st-unicorn', 'st-trophy', 'st-planet', 'st-rocket', 'st-medal',
  'prop-crystal', 'prop-guitar', 'prop-flowers',
  'room-sakura', 'room-ryusei', 'room-stage',
] as const;
export type Sprite3DId = (typeof SPRITE3D_IDS)[number];

const sprites: ReadonlySet<string> = new Set(SPRITE3D_IDS);
export const isSprite3D = (id: string | undefined): id is Sprite3DId => !!id && sprites.has(id);

/** 立体の額（丸と四角の2つの形を持つ） */
export const FRAME3D_IDS = ['frame-gold', 'frame-ryusei', 'frame-flower', 'frame-rainbow', 'frame-crystal'] as const;
export type Frame3DId = (typeof FRAME3D_IDS)[number];
const frames: ReadonlySet<string> = new Set(FRAME3D_IDS);
export const isFrame3D = (id: string | undefined): id is Frame3DId => !!id && frames.has(id);

/** 光の流れる背景 */
export const BACK3D_IDS = ['bg-starry', 'bg-gold', 'bg-satin', 'bg-glitter', 'bg-aurora', 'bg-stained'] as const;
export type Back3DId = (typeof BACK3D_IDS)[number];
const backs: ReadonlySet<string> = new Set(BACK3D_IDS);
export const isBack3D = (id: string | undefined): id is Back3DId => !!id && backs.has(id);

/** 立体のエフェクト */
export const FX3D_IDS = ['fx-hearts', 'fx-confetti', 'fx-fireworks', 'fx-snow', 'fx-leak', 'fx-butterfly', 'fx-swirl', 'fx-live'] as const;
export type Fx3DId = (typeof FX3D_IDS)[number];
const fxs: ReadonlySet<string> = new Set(FX3D_IDS);
export const isFx3D = (id: string | undefined): id is Fx3DId => !!id && fxs.has(id);

/** 立体の額の絵の、写真の枠（size）に対する大きさと、写真の窓の大きさ・角の丸み */
export const FRAME3D_FIT = { art: 1.214, window: 0.872, corner: 0.085 };

export type LoopShape = { frames: number; cols: number; secs: number };

/**
 * コマを並べた絵（w×h）を、横幅 want の点で出すときに読む大きさ（もとの何倍か）。小さく出すだけなら、半分か4分の3で足りる。
 * 1コマの境目が点の境目からずれると、となりのコマがにじむので、そろうときだけ縮める
 */
export function sheetScale(w: number, h: number, { frames, cols }: LoopShape, want: number) {
  const rows = Math.ceil(frames / cols);
  return [0.5, 0.75].find((k) => want <= w * k && ((w * k) / cols) % 1 === 0 && ((h * k) / rows) % 1 === 0) ?? 1;
}

/** となりのコマへ移る時間のうち、絵の濃さを変える割合（scripts/item3d/blend.py で、変わり方がいちばん均等だった値） */
const BLEND = 0.7;

/**
 * コマのあいだをなめらかにつなぐ、2枚重ねの表。コマは1秒に3〜16枚しかないので、段々に替えると止まって見える。
 * 下の層は偶数番目、上の層は奇数番目のコマを出し、交代で濃くしたりうすくしたりする。絵の場所は、その層が見えていない瞬間にだけ替える。
 * ふつうの絵は、どの瞬間もどちらかの層がすき間なく見えるようにして、途中で透けないようにする。
 * glow（花火や光の玉のように、もともと透けている絵）は、同じ速さで入れ替えて、重なった所が光りすぎないようにする。
 * phase だけ進んだコマから始める（止まった絵とつなげるときは 0）。height: 1コマが正方形でないときの高さ。コマ数は偶数
 */
export function blendTable({ frames: n, cols, glow }: LoopShape & { glow?: boolean }, size: number, phase = 0, height = size) {
  const from = Math.round(phase * n) % n;
  const cell = (i: number) => {
    const k = (i + from) % n;
    // 引き算の 0 は -0 になる
    return [-(k % cols) * size || 0, -Math.floor(k / cols) * height || 0] as const;
  };
  return ([0, 1] as const).map((layer) => {
    const at: number[] = [];
    const x: number[] = [];
    const y: number[] = [];
    const put = (t: number, i: number) => {
      at.push(t / n);
      x.push(cell(i)[0]);
      y.push(cell(i)[1]);
    };
    // コマ i は、時刻 i-1 から i+1 まで見える
    for (let i = layer; i <= n; i += 2) {
      put(Math.max(0, i - 1), i);
      put(i + 1 >= n ? n : i + 1 - 1e-3, i);
    }
    const on: number[] = [];
    const opacity: number[] = [];
    const key = (t: number, v: number) => {
      on.push(t / n);
      opacity.push(v);
    };
    for (let i = 0; i < n; i++) {
      key(i, i % 2 === layer ? 1 : 0);
      if (!glow) key(i % 2 ? i + 1 - BLEND : i + BLEND, 1);
    }
    key(n, layer ? 0 : 1);
    return { at, x, y, on, opacity };
  });
}

/**
 * 動きの表の、線の折れ目をなめらかにする。どの点でも、ゆっくり止まってからゆっくり動き出す（振り子・明滅のように行って戻る動き用）。
 * 折れ線のままだと、向きが変わる瞬間にカクッと見える
 */
export function smooth(keys: readonly (readonly [number, number])[], n = 6): [number, number][] {
  const out: [number, number][] = [[keys[0][0], keys[0][1]]];
  for (let i = 1; i < keys.length; i++) {
    const [a, va] = keys[i - 1];
    const [b, vb] = keys[i];
    if (va === vb) out.push([b, vb]);
    else for (let k = 1; k <= n; k++) out.push([a + ((b - a) * k) / n, k === n ? vb : va + ((vb - va) * (1 - Math.cos((Math.PI * k) / n))) / 2]);
  }
  return out;
}

/**
 * くり返す動きの表（0〜1の時刻 → 値）。keys は1回分の動き（進みぐあい 0〜1 → 値）。
 * phase だけ進んだ所から始め、1周のあいだに laps 回くり返して、同じ所にもどる
 */
export function phaseTable(phase: number, keys: readonly (readonly [number, number])[], laps = 1) {
  const p = ((phase % 1) + 1) % 1;
  const f = (u: number) => {
    const k = keys.findIndex(([x]) => x >= u);
    if (k <= 0) return keys[0][1];
    const [a, va] = keys[k - 1];
    const [b, vb] = keys[k];
    return va + ((vb - va) * (u - a)) / (b - a || 1);
  };
  const pts: [number, number][] = [[0, f(p)]];
  for (let n = 0; n <= laps; n++)
    for (const [u, v] of keys) {
      const t = (n + u - p) / laps;
      if (t > 0 && t < 1) pts.push([t, v]);
    }
  pts.push([1, p ? f(p) : keys[keys.length - 1][1]]);
  // 1回の終わりと次の始まりは同じ時刻なので、ほんの少しだけずらす
  for (let i = 1; i < pts.length; i++) if (pts[i][0] <= pts[i - 1][0]) pts[i][0] = pts[i - 1][0] + 1e-5;
  const end = pts[pts.length - 1][0];
  return { at: pts.map(([t]) => t / end), out: pts.map(([, v]) => v) };
}

/**
 * n 枚の絵を順に重ねかえるときの、i 枚目の濃さの表。
 * solid（すき間のない絵）は、下の絵を見せたまま上の絵を濃くするので、途中で暗くならない
 */
export function fadeTable(i: number, n: number, solid: boolean) {
  if (solid && i === 0) return { at: [0, 1], out: [1, 1] };
  if (i === 0) return { at: [0, 1 / n, 1 - 1 / n, 1], out: [1, 0, 0, 1] };
  const a = (i - 1) / n;
  const b = i / n;
  const c = (i + 1) / n;
  const at = [0, ...(a > 0 ? [a] : []), b, c, ...(c < 1 ? [solid ? c + 1e-4 : c + 1e-6, 1] : [])];
  const v = (t: number) => (t <= a ? 0 : t <= b ? (t - a) * n : t <= c ? (solid && i < n - 1 ? 1 : 1 - (t - b) * n) : 0);
  return { at, out: at.map((t) => Math.min(1, Math.max(0, v(t)))) };
}

/** 1つの画面で動かす絵の種類の上限。絵1種類で iPhone のメモリを 14〜18MB 使うため */
export const MAX_MOVING = 5;

/** 飾りの並びのうち、動かしてよい絵の名前。手前（あとに置いた物）から MAX_MOVING 種類まで。同じ絵は何個あっても1種類 */
export function movingArts(layers: readonly { kind: string; ref: string; frame?: string }[], max = MAX_MOVING): Set<string> {
  const out = new Set<string>();
  for (let i = layers.length - 1; i >= 0 && out.size < max; i--) {
    const id = layers[i].kind === 'item' ? layers[i].ref : layers[i].kind === 'oshi' ? layers[i].frame : undefined;
    if (isSprite3D(id) || isFrame3D(id)) out.add(id);
  }
  return out;
}

/**
 * 写し取る前に、中の止まった絵が読み終わるのを待つための数え役（開封の3Dのカードの表に貼る絵）。
 * begin() で1枚ふやし、返された関数で1枚へらす（2回呼んでも1回だけ）。wait() は全部読み終わるか、ms たったら終わる
 */
export type StillLoads = { begin(): () => void; wait(ms: number): Promise<void>; readonly pending: number };
export function makeStillLoads(): StillLoads {
  let pending = 0;
  let waiters: (() => void)[] = [];
  const flush = () => {
    const w = waiters;
    waiters = [];
    w.forEach((f) => f());
  };
  return {
    get pending() {
      return pending;
    },
    begin() {
      pending++;
      let done = false;
      return () => {
        if (done) return;
        done = true;
        pending--;
        if (pending === 0) flush();
      };
    },
    wait(ms) {
      if (pending === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const t = setTimeout(resolve, ms);
        waiters.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
}
