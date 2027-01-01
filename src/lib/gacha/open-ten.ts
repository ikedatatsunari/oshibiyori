// 3Dの10回開封の時間割（画面や three.js を使わない計算だけ。node --test で確認）。
// 開演 → はじける → 10枚が裏向きで飛んできて並ぶ → 1枚ずつめくる（SSR以上は手前に大きく出て、めくれて戻る）
import type { GachaRarity } from './catalog.ts';
import { cuesOf, HUSH, lim, ramp, thump, type Cue, type Gate, type Show } from './open-show.ts';

export type TenPlan = {
  show: Show;
  rarities: GachaRarity[];
  /** 飛び立つ時刻 */
  leave: number[];
  /** 全部が並んだ時刻 */
  dealt: number;
  /** めくり始める時刻 */
  at: number[];
  /** 手前に大きく出して、溜めてからめくる */
  big: boolean[];
  /** 溜めの短い版（2枚目からの大きいカード。同じ溜めをくり返して待たせない） */
  brisk: boolean[];
  /** 「すべてめくる」でまとめてめくる物。音は1枚ずつではなく、流れる音を1回だけ鳴らす */
  swept: boolean[];
};

const FLY = 0.62;
const QUICK = 0.4;
/**
 * 手前に大きく出るカードの流れ（めくり始めの時刻からの秒数）。
 * 出てくる → 鼓動が速くなる → hold で息をのむ → turn でめくれる。
 * URは hold の後にめくれず、裏が金から虹に変わって（rain）、もう1度間があってからめくれる。どちらかは、その瞬間まで見分けがつかない
 */
export type BigFlow = { beats: number[]; hold: number; rain: number | null; turn: number; end: number };
const FLIP = 0.46;
export function bigFlow(r: GachaRarity, brisk: boolean): BigFlow {
  const hold = brisk ? 0.62 : 1;
  const open = hold + 0.34;
  const turn = r === 3 ? open + 0.55 : open;
  return { beats: [...(brisk ? [0.3, 0.52] : [0.34, 0.64, 0.86]), hold + 0.13], hold, rain: r === 3 ? open : null, turn, end: turn + FLIP + (r === 3 ? 1.15 : 0.8) };
}
/** 次のカードへ移るまで */
const GAP = [0.15, 0.2];

export function planTen(rarities: GachaRarity[]): TenPlan {
  const best = Math.max(...rarities) as GachaRarity;
  // 10回はSSR以上が必ず入るので、金までは早めに上がる。溜めるのはその先の「URがいるか」
  const steps = [0.7, 1.4].slice(0, Math.min(best, 2));
  const start = steps.at(-1) ?? 0;
  const hold = start + 1.15;
  const last: Gate = { hold, at: hold + 0.5, beats: [0.3, 0.58, 0.8, 0.96].map((k) => start + 1.15 * k).concat(hold + 0.19) };
  const burst = last.at + (best === 3 ? HUSH : 0);
  const show: Show = { rarity: best, steps, gates: [last], zoom: [12.4, 7.4, 6.4], hush: best === 3 ? last.at : null, burst, face: burst + 1.1, done: burst + 1.1, turns: 0 };
  const from = burst + (best ? 0.62 : 0.2);
  const leave = rarities.map((_, i) => from + i * 0.045);
  const dealt = leave[leave.length - 1] + FLY;
  const big = rarities.map((r) => r >= 2);
  const brisk = big.map((b, i) => b && big.indexOf(true) < i);
  const plan: TenPlan = { show, rarities, leave, dealt, at: rarities.map(() => 0), big, brisk, swept: big.map(() => false) };
  return lineUp(plan, rarities.map((_, i) => i), dealt + 0.18);
}

/** 渡した番号のカードを、t から順にめくる時刻を決める */
function lineUp(p: TenPlan, order: number[], t: number): TenPlan {
  const at = p.at.slice();
  for (const i of order) {
    at[i] = t;
    t += p.big[i] ? flipLength(p, i) + 0.05 : GAP[p.rarities[i]];
  }
  return { ...p, at };
}

const flowOf = (p: TenPlan, i: number) => bigFlow(p.rarities[i], p.brisk[i]);
export const flipLength = (p: TenPlan, i: number) => (p.big[i] ? flowOf(p, i).end : QUICK);
/** めくり終わって、元の場所に収まった */
export const settled = (p: TenPlan, i: number, now: number) => now >= p.at[i] + flipLength(p, i);
export const allSettledAt = (p: TenPlan) => Math.max(...p.at.map((a, i) => a + flipLength(p, i)));

/** 自分でめくった。その場でめくる。SSR以上は手前に出て溜めてからめくれ、残りはその後に続く */
export function tapTen(p: TenPlan, i: number, now: number): TenPlan {
  if (now < p.dealt || now >= p.at[i]) return p;
  const wait = p.at.map((_, k) => k).filter((k) => k !== i && p.at[k] > now).sort((a, b) => p.at[a] - p.at[b]);
  // ほかのカードが手前に出ている間や、まとめてめくっている間は、溜めずにめくる
  const busy = p.swept.some(Boolean) || p.at.some((a, k) => p.big[k] && a <= now && !settled(p, k, now));
  const next = { ...p, at: p.at.with(i, now), big: p.big.with(i, p.big[i] && !busy), swept: p.swept.with(i, false) };
  return next.big[i] ? lineUp(next, wait, now + flipLength(next, i) + 0.05) : next;
}

/** すべてめくる。もう手前に出ているカードは、そのまま続ける */
export function openTen(p: TenPlan, now: number): TenPlan {
  const from = Math.max(now, p.dealt);
  let k = 0;
  const wait = p.at.map((a) => (now < a ? from + k++ * 0.035 : a));
  return { ...p, at: wait, big: p.big.map((b, i) => b && now >= p.at[i]), swept: p.at.map((a) => now < a) };
}

export type TenPose = {
  /** 台から自分の場所までの進み */
  deal: number;
  /** 0=裏 1=表。少し行き過ぎて戻る */
  flip: number;
  /** 手前に大きく出ている割合 */
  lift: number;
  print: number;
  /** URの裏と光が、金から虹に変わった割合 */
  rain: number;
  /** 溜めの強さ（ふるえと光）。息をのむ間は0 */
  strain: number;
  /** 鼓動のふくらみ */
  beat: number;
  /** めくれてからの秒数（まだなら負） */
  since: number;
};

export function poseTen(p: TenPlan, i: number, now: number): TenPose {
  const deal = ramp(now, p.leave[i], p.leave[i] + FLY);
  const t = now - p.at[i];
  const long = flipLength(p, i);
  const f = p.big[i] ? flowOf(p, i) : null;
  const [a, b] = f ? [f.turn, f.turn + FLIP] : [0, QUICK * 0.8];
  const k = lim((t - a) / (b - a));
  // はじめに少しためて、後半で少し行き過ぎて戻る。途中で向きが飛ばないよう、ためから行き過ぎへはなめらかに移る
  const flip = k + Math.sin(k * Math.PI) * 0.09 * (1.3 * ramp(k, 0.15, 0.85) - 0.3);
  const mid = (a + b) / 2;
  return {
    deal,
    flip: k === 1 ? 1 : flip,
    lift: t >= long ? 0 : f ? ramp(t, 0, 0.34) * (1 - ramp(t, long - 0.32, long)) : 0.12 * Math.sin(lim(t / QUICK) * Math.PI),
    rain: p.rarities[i] < 3 ? 0 : f ? ramp(t, f.rain!, f.rain! + 0.14) : ramp(t, a, mid),
    strain: f ? ramp(t, 0.2, f.hold) * (1 - ramp(t, f.hold, f.hold + 0.1)) + (f.rain === null ? 0 : ramp(t, f.rain, f.rain + 0.1) * (1 - ramp(t, f.turn - 0.25, f.turn - 0.1))) : 0,
    beat: f ? f.beats.reduce((n, x) => n + thump(t - x), 0) : 0,
    print: p.big[i] ? ramp(t, mid + 0.06, mid + 0.42) : ramp(t, mid - 0.02, QUICK),
    since: t - mid,
  };
}

/** めくれて真横を向く所までの長さ。めくる音の山を、ここに合わせる */
export const flipMid = (p: TenPlan, i: number) => (p.big[i] ? flowOf(p, i).turn + FLIP / 2 : QUICK * 0.4);

/** 並ぶまでの音と振動。1回の開封と同じく、先に1本の曲にしてある。めくる音は、めくった時に鳴らす */
export const tenCues = (p: TenPlan): Cue[] =>
  [
    ...cuesOf(p.show).filter((c) => c.at < p.leave[0] && c.sound !== 'turn' && c.sound !== 'shine'),
    { at: p.leave[0] + 0.12, sound: 'turn' as const, volume: 0.5, touch: 'light' as const },
    // 1枚ずつ、自分の場所に収まる
    ...p.leave.map((at) => ({ at: at + FLY * 0.8, sound: 'deal' as const, volume: 0.3 })),
  ].sort((a, b) => a.at - b.at);

/** めくった時に鳴らす音と振動 */
export type Hit = { at: number; sound?: 'turn' | 'shine' | 'sweep' | 'tease' | 'brisk' | 'rise'; volume?: number; touch?: Cue['touch'] };
/** めくる音（turn・sweep）の、鳴らし始めから山までの長さ */
const TURN_TOP = 0.08;

/** i 枚目をめくる音と振動。めくる音の山は真横を向く所、きらめきは表が見えてくる所に合わせる */
export function hitsOf(p: TenPlan, i: number): Hit[] {
  const r = p.rarities[i];
  const mid = p.at[i] + flipMid(p, i);
  const turn: Hit = { at: mid - TURN_TOP, sound: 'turn', volume: p.big[i] ? 0.6 : 0.34 + r * 0.06 };
  const f = p.big[i] ? flowOf(p, i) : null;
  if (f)
    return [
      // 溜めの音（鼓動と、息をのむ前に引く風）は、出てくる時から1本で流す
      { at: p.at[i], sound: p.brisk[i] ? 'brisk' : 'tease', volume: 0.75 },
      ...f.beats.map((b, k): Hit => ({ at: p.at[i] + b, touch: k === f.beats.length - 1 ? 'medium' : 'light' })),
      ...(f.rain === null ? [] : [{ at: p.at[i] + f.rain, sound: 'rise' as const, volume: 0.7, touch: 'heavy' as const }]),
      turn,
      { at: mid + 0.06, sound: 'shine', volume: 0.6 + (r - 2) * 0.2, touch: 'success' },
    ];
  const quick = r >= 2 ? { touch: r === 3 ? ('heavy' as const) : ('medium' as const) } : {};
  // まとめてめくるときは、めくる音は流れる音（sweepOf）に任せ、きらめきは最初のSSR以上で1回だけ
  if (p.swept[i]) return r < 2 ? [] : [{ at: mid, ...quick, ...(p.swept.findIndex((s, k) => s && p.rarities[k] >= 2) === i ? { sound: 'shine', volume: 0.5 } : {}) }];
  return r >= 2 ? [turn, { at: mid, sound: 'shine', volume: 0.45, ...quick }] : [r ? { ...turn, touch: 'light' } : turn];
}

/** 「すべてめくる」の流れる音 */
export function sweepOf(p: TenPlan): Hit | null {
  const i = p.swept.indexOf(true);
  return i < 0 ? null : { at: p.at[i] + QUICK * 0.4 - TURN_TOP, sound: 'sweep', volume: 0.7 };
}
