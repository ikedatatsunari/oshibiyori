// 3Dの開封演出の時間割（画面や three.js を使わない計算だけを置く。node --test で確認）。
// 流れは「推しのライブの開演」: 客席のペンライトが灯る → 光の色が上がる → （URは暗転）→ はじける → カードが回って目の前へ。
import type { GachaRarity } from './catalog';

/** 時刻はすべて、最初のコマが出てからの秒数 */
export type Show = {
  rarity: GachaRarity;
  /** 光の色が1段上がる時刻。1つ目=銀、2つ目=金。虹ははじけた瞬間だけ。引いたレア度より上の色は入れない */
  steps: number[];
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

const SHOWS: Record<GachaRarity, Omit<Show, 'rarity'>> = {
  0: { steps: [], hush: null, burst: 1.15, face: 1.95, done: 2.25, turns: 0 },
  1: { steps: [0.7], hush: null, burst: 1.45, face: 2.6, done: 2.95, turns: 1 },
  2: { steps: [0.6, 1.2], hush: null, burst: 1.95, face: 3.5, done: 3.95, turns: 1 },
  3: { steps: [0.6, 1.15], hush: 1.75, burst: 2.6, face: 4.5, done: 5, turns: 2 },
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
  /** ためた力（0→1） */
  charge: number;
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

const STEP_SPREAD = 0.42;
/** 演出の終わりのカメラの位置。高いレア度ほど引いて、会場を広く見せる */
export const endZ = (r: GachaRarity) => 8.6 + r * 0.2;

export function momentAt(s: Show, t: number): Moment {
  const since = t - s.burst;
  const passed = s.steps.filter((x) => t >= x).length as 0 | 1 | 2;
  const tier = (since >= 0 ? s.rarity : passed) as GachaRarity;
  const from = since >= 0 ? s.burst : passed ? s.steps[passed - 1] : 0;
  const charge = lim(t / s.burst);
  const dark = s.hush === null ? 0 : ramp(t, s.hush, s.hush + 0.18) * (since >= 0 ? 0 : 1);
  const k = lim(since / (s.face - s.burst));
  // 前半で勢いよく回り、最後の半回転はゆっくり（表が見えてくる所を見せる）
  const turn = since < 0 ? 0 : 1 - (1 - k) ** 2.6;
  // ためている間のゆれは、はじけた瞬間に切らず、回り始める勢いの中へ溶かす
  const sway = since < 0 ? 1 - charge * 0.5 : 0.5 * (1 - ramp(since, 0, 0.4));
  const tremble = since >= 0 ? 0 : ramp(t, s.burst * 0.55, s.burst) * (dark ? 0.35 : 1);
  const inT = lim((since - 0.08) / 0.34);
  const outT = ramp(since, (s.face - s.burst) * 0.52, (s.face - s.burst) * 0.52 + 0.3);
  const push = s.hush === null ? charge * charge : 0.8 * lim(t / s.hush) ** 2 + 0.35 * ramp(t, s.hush, s.burst);
  const back = since < 0 ? 0 : outCubic(since / 0.7);
  const big = s.rarity >= 2;
  return {
    charge,
    tier,
    spread: lim((t - from) / STEP_SPREAD),
    house: mix(ramp(t, 0, 0.45), 0.05, dark),
    since,
    // 1回だけ光って、ゆっくり消える（点滅しない）
    flash: since < 0 ? 0 : (big ? 0.6 : 0.4) * Math.exp(-since * 5.5),
    card: {
      spin: Math.PI + Math.sin(t * 1.7) * 0.16 * sway + turn * Math.PI * (1 + 2 * s.turns),
      tilt: Math.sin(t * 1.3) * 0.06 * (since < 0 ? 1 : 1 - ramp(since, 0, 0.4)) + 0.2 * Math.sin(k * Math.PI) * (big ? 1 : 0.4) * (since < 0 ? 0 : 1),
      near: since < 0 ? 0 : ramp(since, (s.face - s.burst) * 0.12, s.face - s.burst),
      scale: since < 0 ? mix(0.8, 1, outBack(t / 0.6)) : 1,
      shake: tremble,
    },
    print: ramp(t, s.face - 0.34 * (big ? 1.2 : 0.7), s.face + 0.02),
    title: s.rarity === 0 || since < 0 ? 0 : outBack(inT, 1.1) + outT,
    cam: {
      z: mix(mix(12.4, 6.6, push), endZ(s.rarity), back),
      y: mix(1.25, 2, ramp(t, 0, s.burst)),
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

export type Sound = 'step' | 'hush' | 'beat' | 'boom' | 'tape' | 'ur' | 'turn' | 'shine' | 'deal';
/** at は「目で見た山」の時刻。音はいちばん強い所がここに来るように、scripts/gen-gacha-open-sound.py が1本の曲に並べる */
export type Cue = { at: number; sound?: Sound; volume?: number; touch?: 'light' | 'medium' | 'heavy' | 'success' };

/** 音と振動の時刻。音はこの表から先に1本の曲にしてあり、絵の時計がその曲に合わせて進む */
export function cuesOf(s: Show): Cue[] {
  const out: Cue[] = [{ at: 0, touch: 'light' }];
  s.steps.forEach((at, i) => out.push({ at, sound: 'step', volume: 0.45 + i * 0.15, touch: i ? 'medium' : 'light' }));
  if (s.hush !== null) {
    const beat = (k: number) => s.hush! + (s.burst - s.hush!) * k;
    out.push({ at: s.hush, sound: 'hush', volume: 0.5 }, { at: beat(0.36), sound: 'beat', volume: 0.8, touch: 'light' }, { at: beat(0.68), sound: 'beat', volume: 0.6, touch: 'medium' });
  }
  out.push({ at: s.burst, sound: 'boom', volume: 0.55 + s.rarity * 0.12, touch: s.rarity >= 2 ? 'heavy' : 'medium' });
  if (s.rarity >= 2) out.push({ at: s.burst + 0.05, sound: 'tape', volume: 0.7 });
  if (s.rarity === 3) out.push({ at: s.burst + 0.1, sound: 'ur', volume: 0.75 });
  edgesOf(s).forEach((at, i, all) => out.push({ at, sound: 'turn', volume: i === all.length - 1 ? 0.55 : 0.35 }));
  out.push({ at: s.face - 0.1, sound: 'shine', volume: 0.45 + s.rarity * 0.12, touch: s.rarity >= 2 ? 'success' : 'light' });
  return out.sort((a, b) => a.at - b.at);
}

/** ためる音が盛り上がりきる時刻。暗転があれば、静けさの前に引く */
export const swellEnd = (s: Show) => s.hush ?? s.burst;
