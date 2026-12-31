// 3Dの10回開封の時間割（画面や three.js を使わない計算だけ。node --test で確認）。
// 開演 → はじける → 10枚が裏向きで飛んできて並ぶ → 1枚ずつめくる（SSR以上は手前に大きく出て、めくれて戻る）
import type { GachaRarity } from './catalog.ts';
import { cuesOf, lim, ramp, type Cue, type Show } from './open-show.ts';

export type TenPlan = {
  show: Show;
  rarities: GachaRarity[];
  /** 飛び立つ時刻 */
  leave: number[];
  /** 全部が並んだ時刻 */
  dealt: number;
  /** めくり始める時刻 */
  at: number[];
  /** 手前に大きく出してめくる */
  big: boolean[];
  /** 「すべてめくる」でまとめてめくる物。音は1枚ずつではなく、流れる音を1回だけ鳴らす */
  swept: boolean[];
};

const FLY = 0.62;
const QUICK = 0.4;
const BIG: Record<number, number> = { 2: 1.3, 3: 1.75 };
/** 次のカードへ移るまで */
const GAP = [0.15, 0.2];

export function planTen(rarities: GachaRarity[]): TenPlan {
  const best = Math.max(...rarities) as GachaRarity;
  const burst = [0.95, 1.2, 1.55, 2.2][best];
  const show: Show = { rarity: best, steps: [0.5, 0.95].slice(0, Math.min(best, 2)), hush: best === 3 ? 1.45 : null, burst, face: burst + 1.1, done: burst + 1.1, turns: 0 };
  const from = burst + (best ? 0.62 : 0.2);
  const leave = rarities.map((_, i) => from + i * 0.045);
  const dealt = leave[leave.length - 1] + FLY;
  let t = dealt + 0.18;
  const big = rarities.map((r) => r >= 2);
  const at = rarities.map((r, i) => {
    const mine = t;
    t += big[i] ? BIG[r] + 0.05 : GAP[r];
    return mine;
  });
  return { show, rarities, leave, dealt, at, big, swept: big.map(() => false) };
}

export const flipLength = (p: TenPlan, i: number) => (p.big[i] ? BIG[p.rarities[i]] : QUICK);
/** めくり終わって、元の場所に収まった */
export const settled = (p: TenPlan, i: number, now: number) => now >= p.at[i] + flipLength(p, i);
export const allSettledAt = (p: TenPlan) => Math.max(...p.at.map((a, i) => a + flipLength(p, i)));

/** 自分でめくった。その場ですぐめくる */
export function tapTen(p: TenPlan, i: number, now: number): TenPlan {
  if (now < p.dealt || now >= p.at[i]) return p;
  return { ...p, at: p.at.with(i, now), big: p.big.with(i, false), swept: p.swept.with(i, false) };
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
  /** めくれてからの秒数（まだなら負） */
  since: number;
};

export function poseTen(p: TenPlan, i: number, now: number): TenPose {
  const deal = ramp(now, p.leave[i], p.leave[i] + FLY);
  const t = now - p.at[i];
  const long = flipLength(p, i);
  const [a, b] = p.big[i] ? [0.24, 0.72] : [0, QUICK * 0.8];
  const k = lim((t - a) / (b - a));
  // はじめに少しためて、後半で少し行き過ぎて戻る。途中で向きが飛ばないよう、ためから行き過ぎへはなめらかに移る
  const flip = k + Math.sin(k * Math.PI) * 0.09 * (1.3 * ramp(k, 0.15, 0.85) - 0.3);
  const mid = (a + b) / 2;
  return {
    deal,
    flip: k === 1 ? 1 : flip,
    lift: t >= long ? 0 : p.big[i] ? ramp(t, 0, 0.3) * (1 - ramp(t, long - 0.32, long)) : 0.12 * Math.sin(lim(t / QUICK) * Math.PI),
    print: p.big[i] ? ramp(t, mid + 0.06, mid + 0.42) : ramp(t, mid - 0.02, QUICK),
    since: t - mid,
  };
}

/** めくれて真横を向く所までの長さ。めくる音の山を、ここに合わせる */
export const flipMid = (p: TenPlan, i: number) => (p.big[i] ? 0.48 : QUICK * 0.4);

/** 並ぶまでの音と振動。1回の開封と同じく、先に1本の曲にしてある。めくる音は、めくった時に鳴らす */
export const tenCues = (p: TenPlan): Cue[] =>
  [
    ...cuesOf(p.show).filter((c) => c.at < p.leave[0] && c.sound !== 'turn' && c.sound !== 'shine'),
    { at: p.leave[0] + 0.12, sound: 'turn' as const, volume: 0.5, touch: 'light' as const },
    // 1枚ずつ、自分の場所に収まる
    ...p.leave.map((at) => ({ at: at + FLY * 0.8, sound: 'deal' as const, volume: 0.3 })),
  ].sort((a, b) => a.at - b.at);

/** めくった時に鳴らす音と振動 */
export type Hit = { at: number; sound?: 'turn' | 'shine' | 'sweep'; volume?: number; touch?: Cue['touch'] };
/** めくる音（turn・sweep）の、鳴らし始めから山までの長さ */
const TURN_TOP = 0.08;

/** i 枚目をめくる音と振動。めくる音の山は真横を向く所、きらめきは表が見えてくる所に合わせる */
export function hitsOf(p: TenPlan, i: number): Hit[] {
  const r = p.rarities[i];
  const mid = p.at[i] + flipMid(p, i);
  const turn: Hit = { at: mid - TURN_TOP, sound: 'turn', volume: p.big[i] ? 0.6 : 0.34 + r * 0.06 };
  if (p.big[i]) return [turn, { at: mid + 0.06, sound: 'shine', volume: 0.6 + (r - 2) * 0.2, touch: 'success' }];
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
