// 3Dの描き方を軽くするかの判断（画面を使わない計算だけを置く）
export type GlQuality = 'high' | 'low';

/** iPhone の機種番号（iPhone11,8 など）から、はじめの描き方を決める。iPhone XR/XS（A12）より前は、はじめから軽くする */
export function startQuality(modelId: string | null | undefined): GlQuality {
  const m = /^iPhone(\d+),/.exec(modelId ?? '');
  return m && Number(m[1]) <= 11 ? 'low' : 'high';
}

/** 毎フレーム描いているときの間隔がこれより長いコマを「遅い」と数える（1秒28コマより遅い） */
export const SLOW_MS = 36;
/** 直前の WINDOW コマのうち SLOW_SHARE 以上が遅ければ、軽くする */
export const WINDOW = 45;
const SLOW_SHARE = 0.6;

/** コマの間隔を1つずつ渡すと、軽くするべきになったときに true を返す */
export function slowWatch() {
  const last: boolean[] = [];
  return (ms: number): boolean => {
    // 画面を離れていたときの長い空きは数えない
    if (ms > 1000) {
      last.length = 0;
      return false;
    }
    last.push(ms > SLOW_MS);
    if (last.length > WINDOW) last.shift();
    return last.length === WINDOW && last.filter(Boolean).length >= WINDOW * SLOW_SHARE;
  };
}

/** 触っていないときに描く回数。60回/秒の画面で、いつも同じ間隔（2回に1回・3回に1回）になる数にする */
export const IDLE_FPS: Record<GlQuality, number> = { high: 30, low: 20 };

/**
 * 画面の書きかえのたびに時刻を渡すと、描く番なら true を返す。fps は1秒に描きたい回数。
 * 決まった間隔の目盛りに合わせるので、少し早い・遅い書きかえがあっても、間隔がそろう
 */
export function framePacer() {
  let next = -Infinity;
  return (now: number, fps: number): boolean => {
    const step = 1000 / fps;
    // 描く回数が増えたときは、前の長い間隔を待たない
    if (next - now > step) next = now;
    if (now < next - 4) return false;
    next = now - next > step ? now + step : next + step;
    return true;
  };
}

/** 60回/秒のとき1コマで k だけ近づく動きを、コマの間隔 dt（秒）に合わせた割合にする。描く回数が変わっても、同じ速さで近づく */
export const easeBy = (k: number, dt: number) => 1 - (1 - k) ** (Math.min(dt, 0.1) * 60);
