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
  return { show, rarities, leave, dealt, at, big };
}

export const flipLength = (p: TenPlan, i: number) => (p.big[i] ? BIG[p.rarities[i]] : QUICK);
/** めくり終わって、元の場所に収まった */
export const settled = (p: TenPlan, i: number, now: number) => now >= p.at[i] + flipLength(p, i);
export const allSettledAt = (p: TenPlan) => Math.max(...p.at.map((a, i) => a + flipLength(p, i)));

/** 自分でめくった。その場ですぐめくる */
export function tapTen(p: TenPlan, i: number, now: number): TenPlan {
  if (now < p.dealt || now >= p.at[i]) return p;
  return { ...p, at: p.at.with(i, now), big: p.big.with(i, false) };
}

/** すべてめくる。もう手前に出ているカードは、そのまま続ける */
export function openTen(p: TenPlan, now: number): TenPlan {
  const from = Math.max(now, p.dealt);
  let k = 0;
  const wait = p.at.map((a) => (now < a ? from + k++ * 0.035 : a));
  return { ...p, at: wait, big: p.big.map((b, i) => b && now >= p.at[i]) };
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
  // 後半で少し行き過ぎて戻る
  const flip = k + Math.sin(k * Math.PI) * 0.09 * (k > 0.5 ? 1 : -0.3);
  const mid = (a + b) / 2;
  return {
    deal,
    flip: k === 1 ? 1 : flip,
    lift: t >= long ? 0 : p.big[i] ? ramp(t, 0, 0.3) * (1 - ramp(t, long - 0.32, long)) : 0.12 * Math.sin(lim(t / QUICK) * Math.PI),
    print: p.big[i] ? ramp(t, mid + 0.06, mid + 0.42) : ramp(t, mid - 0.02, QUICK),
    since: t - mid,
  };
}

/** はじけるまでの音と振動。めくる音は、めくった時に cueOfFlip で鳴らす */
export const tenCues = (p: TenPlan): Cue[] => [...cuesOf(p.show).filter((c) => c.at < p.show.face - 0.3), { at: p.leave[0], sound: 'turn' as const, volume: 0.6, touch: 'light' as const }].sort((a, b) => a.at - b.at);
export function cueOfFlip(r: GachaRarity, big: boolean): Omit<Cue, 'at'> {
  if (r < 2) return { sound: 'turn', volume: 0.28 + r * 0.12, ...(r ? { touch: 'light' as const } : {}) };
  return { sound: 'shine', volume: big ? 0.6 + (r - 2) * 0.2 : 0.45, touch: big ? 'success' : r === 3 ? 'heavy' : 'medium' };
}
