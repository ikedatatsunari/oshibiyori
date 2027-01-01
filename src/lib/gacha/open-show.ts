// 3Dの開封演出の時間割（画面や three.js を使わない計算だけを置く。node --test で確認）。
// 流れは「推しのライブの開演」: 客席のペンライトが灯る → 力がたまり、息をのむ間 → はじけるか、光の色が上がってもう1度たまる → （URは暗転）→ はじける → カードが回って目の前へ。
// どのレア度も、はじけるか色が上がるかの瞬間までは、まったく同じに見えて同じに聞こえる（「もしかして」と思える時間を、結果と違う約束なしで作る）。
import type { GachaRarity } from './catalog';

/** ためる1区切り。満ちて、息をのむ間があって、at で色が上がるか、はじけるか、暗転する */
export type Gate = {
  /** 満ちきって、会場が息をのむ時刻 */
  hold: number;
  at: number;
  /** 心臓の音。だんだん速くなり、最後の1つは静けさの中で鳴る */
  beats: number[];
};

/** 時刻はすべて、最初のコマが出てからの秒数 */
export type Show = {
  rarity: GachaRarity;
  /** 光の色が1段上がる時刻。1つ目=銀、2つ目=金。虹ははじけた瞬間だけ。引いたレア度より上の色は入れない */
  steps: number[];
  gates: Gate[];
  /** 区切りごとに近づくカメラの位置。[0] は始まり */
  zoom: number[];
  /** 会場の明かりが落ちて静かになる時刻（URだけ） */
  hush: number | null;
  /** はじける時刻 */
  burst: number;
  /** カードの表がこちらを向く時刻 */
  face: number;
  /** 名前と装備の欄が出て、演出が終わる時刻 */
  done: number;
  /** はじけてから表を向くまでに、余分に回る数 */
  turns: number;
};

const gate = (from: number, hold: number, at: number, beats: number[]): Gate => ({ hold, at, beats: [...beats.map((k) => from + (hold - from) * k), hold + (at - hold) * 0.38] });
/** 1つ目は会場の明かりが灯りきってから。区切りが進むほど、鼓動が増えて間が長くなる */
const GATES = [gate(0.75, 1.65, 2.05, [0.3, 0.78]), gate(2.05, 2.95, 3.4, [0.42, 0.7, 0.94]), gate(3.4, 4.3, 4.85, [0.4, 0.62, 0.8, 0.95])];
const ZOOM = [12.4, 9.2, 8, 7.1, 6.3];
/** 暗転してから、結晶ができてはじけるまで（UR） */
export const HUSH = 1.25;

const made = (gates: Gate[], hush: boolean, face: number, rest: number, turns: number): Omit<Show, 'rarity'> => {
  const last = gates[gates.length - 1].at;
  const burst = last + (hush ? HUSH : 0);
  return { steps: gates.slice(0, -1).map((g) => g.at), gates, zoom: ZOOM, hush: hush ? last : null, burst, face: burst + face, done: burst + face + rest, turns };
};
const SHOWS: Record<GachaRarity, Omit<Show, 'rarity'>> = {
  0: made(GATES.slice(0, 1), false, 0.8, 0.3, 0),
  1: made(GATES.slice(0, 2), false, 1.15, 0.35, 1),
  2: made(GATES, false, 1.55, 0.45, 1),
  3: made(GATES, true, 1.9, 0.5, 2),
};

export const showOf = (rarity: GachaRarity): Show => ({ rarity, ...SHOWS[rarity] });

export const lim = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** a から b までの間に 0→1（なめらかに始まり、なめらかに終わる） */
export const ramp = (t: number, a: number, b: number) => {
  const k = lim((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const outCubic = (k: number) => 1 - (1 - lim(k)) ** 3;
/** 少し行き過ぎてから戻る */
const outBack = (k: number, s = 1.4) => 1 + (s + 1) * (lim(k) - 1) ** 3 + s * (lim(k) - 1) ** 2;

/** ある時刻の舞台の様子 */
export type Moment = {
  /** ためた力（区切りごとに満ち、色が上がると少し戻ってまた満ちる） */
  charge: number;
  /** 吸いこまれる光の筋の進み（息をのむ間はゆっくりになる） */
  flow: number;
  /** いまの光の色（0=推し色 1=銀 2=金 3=虹） */
  tier: GachaRarity;
  /** その色が客席の奥まで広がった割合 */
  spread: number;
  /** 会場の明るさ（暗転で0に近づく） */
  house: number;
  /** はじけてからの秒数（まだなら負） */
  since: number;
  /** 画面全体の光（0..1） */
  flash: number;
  card: {
    /** 縦の軸まわりの向き。π で裏、2π の倍数で表がこちらを向く */
    spin: number;
    tilt: number;
    /** 舞台の上（0）から目の前（1）まで */
    near: number;
    scale: number;
    /** 小さなふるえ */
    shake: number;
  };
  /** 表の絵が光の中から見えてくる割合 */
  print: number;
  /** レア度の大きな文字：0=まだ、1=止まって見える、2=手前へ抜けた */
  title: number;
  cam: { z: number; y: number; roll: number; shake: number };
  /** カードの置き場所を、結果の画面のカードの位置に合わせる割合 */
  frame: number;
};

/** 鼓動1つ分のふくらみ（0→1→0） */
export const thump = (x: number) => (x <= 0 ? 0 : (x / 0.055) * Math.exp(1 - x / 0.055));
/** 色が上がった後に残る力 */
const KEEP = 0.35;

/** ためている間の様子。暗転の後の結晶の間も、1区切りと同じに満ちていく */
function tension(s: Show, t: number) {
  const ends = [...s.gates.map((g) => ({ hold: g.hold, at: g.at })), ...(s.hush === null ? [] : [{ hold: s.burst - 0.12, at: s.burst }])];
  let prev = 0;
  let charge = 0;
  let z = s.zoom[0];
  let breath = 0;
  let tremble = 0;
  let flow = t * 0.95;
  ends.forEach((e, i) => {
    const gateway = i < s.gates.length;
    if (t >= prev || i === 0) {
      const fill = lim((t - prev) / (e.hold - prev)) ** 1.4;
      charge = i ? Math.max(1 - ramp(t, prev, prev + 0.35), KEEP + (1 - KEEP) * fill) : fill;
    }
    z += (s.zoom[i + 1] - s.zoom[i]) * ramp(t, prev, e.hold);
    if (gateway) {
      breath += ramp(t, e.hold, e.hold + 0.16) * (1 - ramp(t, e.at, e.at + 0.14));
      // 満ちるほどふるえ、息をのむ間はぴたりと止まる
      tremble += (0.65 + 0.25 * i) * ramp(t, e.hold - 0.6, e.hold) * (1 - ramp(t, e.hold, e.hold + 0.1));
    } else tremble += 0.35 * ramp(t, prev + 0.4, e.at);
    flow += 0.55 * ramp(t, prev, e.hold) - (gateway ? 0.55 * (e.at - e.hold) * ramp(t, e.hold, e.at) : 0);
    prev = e.at;
  });
  return { charge, z, breath, tremble, flow };
}

const STEP_SPREAD = 0.42;
/** 演出の終わりのカメラの位置。高いレア度ほど引いて、会場を広く見せる */
export const endZ = (r: GachaRarity) => 8.6 + r * 0.2;

export function momentAt(s: Show, t: number): Moment {
  const since = t - s.burst;
  const passed = s.steps.filter((x) => t >= x).length as 0 | 1 | 2;
  const tier = (since >= 0 ? s.rarity : passed) as GachaRarity;
  const from = since >= 0 ? s.burst : passed ? s.steps[passed - 1] : 0;
  const ten = tension(s, t);
  const { charge, breath } = ten;
  const dark = s.hush === null ? 0 : ramp(t, s.hush, s.hush + 0.18) * (since >= 0 ? 0 : 1);
  const k = lim(since / (s.face - s.burst));
  // 前半で勢いよく回り、最後の半回転はゆっくり（表が見えてくる所を見せる）
  const turn = since < 0 ? 0 : 1 - (1 - k) ** 2.6;
  // ためている間のゆれは、はじけた瞬間に切らず、回り始める勢いの中へ溶かす
  const sway = since < 0 ? 1 - charge * 0.5 : 0.5 * (1 - ramp(since, 0, 0.4));
  const tremble = since >= 0 ? 0 : ten.tremble;
  const beat = beatsOf(s).reduce((a, b) => a + thump(t - b), 0);
  const inT = lim((since - 0.08) / 0.34);
  const outT = ramp(since, (s.face - s.burst) * 0.52, (s.face - s.burst) * 0.52 + 0.3);
  const back = since < 0 ? 0 : outCubic(since / 0.7);
  const big = s.rarity >= 2;
  return {
    charge,
    flow: ten.flow,
    tier,
    spread: lim((t - from) / STEP_SPREAD),
    house: mix(ramp(t, 0, 0.45) * (1 - 0.62 * breath), 0.05, dark),
    since,
    // 色が上がる時は小さく、はじける時は大きく、1回だけ光ってゆっくり消える（点滅しない）
    flash: since < 0 ? (passed ? 0.16 * ramp(t, from, from + 0.05) * Math.exp(-(t - from) * 5) : 0) : (big ? 0.6 : 0.4) * Math.exp(-since * 5.5),
    card: {
      spin: Math.PI + Math.sin(t * 1.7) * 0.16 * sway + turn * Math.PI * (1 + 2 * s.turns),
      tilt: Math.sin(t * 1.3) * 0.06 * (since < 0 ? 1 : 1 - ramp(since, 0, 0.4)) + 0.2 * Math.sin(k * Math.PI) * (big ? 1 : 0.4) * (since < 0 ? 0 : 1),
      near: since < 0 ? 0 : ramp(since, (s.face - s.burst) * 0.12, s.face - s.burst),
      // 鼓動のたびにふくらみ、息をのむ間は少し縮む
      scale: mix(0.8, 1, outBack(t / 0.6)) * (1 + 0.045 * beat) * (1 - 0.07 * breath),
      shake: tremble,
    },
    print: ramp(t, s.face - 0.34 * (big ? 1.2 : 0.7), s.face + 0.02),
    title: s.rarity === 0 || since < 0 ? 0 : outBack(inT, 1.1) + outT,
    cam: {
      z: mix(ten.z, endZ(s.rarity), back),
      y: mix(1.25, 2, ramp(t, 0, s.gates[0].at)),
      roll: since < 0 ? 0 : (big ? 0.035 : 0.012) * Math.sin(k * Math.PI),
      shake: since < 0 ? tremble * 0.25 : Math.exp(-since * 4.2) * (0.35 + 0.25 * s.rarity),
    },
    frame: since < 0 ? 0 : ramp(since, 0, s.face - s.burst),
  };
}

/** 回ってきたカードの表が、最後に見え始める時刻（カードが真横を向く時）。回る数が多いときは、その1周前も返す */
export function edgesOf(s: Show): number[] {
  const all = Math.PI * (1 + 2 * s.turns);
  // momentAt の「1 - (1 - k) ** 2.6」が、残り left になる所を逆に解く
  const at = (left: number) => s.burst + (s.face - s.burst) * (1 - (left / all) ** (1 / 2.6));
  return [Math.PI * 2.5, Math.PI / 2].filter((left) => left < all).map(at).filter((t) => t > s.burst + 0.3 || s.turns === 0);
}

/** 心臓の音の時刻。URは暗転の中でも2つ */
export const beatsOf = (s: Show): number[] => [...s.gates.flatMap((g) => g.beats), ...(s.hush === null ? [] : [0.42, 0.74].map((k) => s.hush! + (s.burst - s.hush!) * k))];

export type Sound = 'step' | 'hush' | 'inhale' | 'beat' | 'boom' | 'tape' | 'ur' | 'turn' | 'shine' | 'deal';
/** at は「目で見た山」の時刻。音はいちばん強い所がここに来るように、scripts/gen-gacha-open-sound.py が1本の曲に並べる */
export type Cue = { at: number; sound?: Sound; volume?: number; touch?: 'light' | 'medium' | 'heavy' | 'success' };

/** 音と振動の時刻。音はこの表から先に1本の曲にしてあり、絵の時計がその曲に合わせて進む */
export function cuesOf(s: Show): Cue[] {
  const out: Cue[] = [{ at: 0, touch: 'light' }];
  s.steps.forEach((at, i) => out.push({ at, sound: 'step', volume: 0.45 + i * 0.15, touch: i ? 'medium' : 'light' }));
  s.gates.forEach((g, i) => {
    g.beats.forEach((at, k) => {
      const still = k === g.beats.length - 1;
      out.push({ at, sound: 'beat', volume: still ? 0.85 : 0.5 + 0.06 * (i + k), touch: still ? 'medium' : 'light' });
    });
    // 息を吸う音が、区切りの瞬間へ向かって小さくふくらむ
    out.push({ at: g.at, sound: 'inhale', volume: 0.22 + 0.06 * i });
  });
  if (s.hush !== null) {
    out.push({ at: s.hush, sound: 'hush', volume: 0.5 });
    beatsOf(s).slice(-2).forEach((at, i) => out.push({ at, sound: 'beat', volume: 0.9, touch: i ? 'medium' : 'light' }));
  }
  out.push({ at: s.burst, sound: 'boom', volume: 0.55 + s.rarity * 0.12, touch: s.rarity >= 2 ? 'heavy' : 'medium' });
  if (s.rarity >= 2) out.push({ at: s.burst + 0.05, sound: 'tape', volume: 0.7 });
  if (s.rarity === 3) out.push({ at: s.burst + 0.1, sound: 'ur', volume: 0.75 });
  edgesOf(s).forEach((at, i, all) => out.push({ at, sound: 'turn', volume: i === all.length - 1 ? 0.55 : 0.35 }));
  out.push({ at: s.face - 0.1, sound: 'shine', volume: 0.45 + s.rarity * 0.12, touch: s.rarity >= 2 ? 'success' : 'light' });
  return out.sort((a, b) => a.at - b.at);
}

/** ためる音の、盛り上がり始めと盛り上がりきり。息をのむ間の手前で引く */
export const swellsOf = (s: Show) => s.gates.map((g, i) => ({ from: i ? s.gates[i - 1].at : 0, to: g.hold }));
