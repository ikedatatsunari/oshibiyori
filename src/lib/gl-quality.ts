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
 * 画面の書きかえのたびに時刻（ミリ秒）を渡すと、描く番なら true を返す。fps は1秒に描きたい回数。
 * 処理の都合で時刻は前後にゆれるので、1回ごとの時刻では決めず、書きかえの間隔をならして「何回に1回描くか」を決める
 */
export function framePacer() {
  let beat = 1000 / 60;
  let last = -Infinity;
  let drawn = -Infinity;
  let count = 0;
  return (now: number, fps: number): boolean => {
    const gap = now - last;
    last = now;
    count++;
    // 画面を離れていたときの長い空きは、間隔に入れない
    if (gap < 100) beat += (gap - beat) * 0.05;
    const step = 1000 / fps;
    if (count < Math.max(1, Math.round(step / beat)) && now - drawn < step * 1.5) return false;
    count = 0;
    drawn = now;
    return true;
  };
}

/** 60回/秒のとき1コマで k だけ近づく動きを、コマの間隔 dt（秒）に合わせた割合にする。描く回数が変わっても、同じ速さで近づく */
export const easeBy = (k: number, dt: number) => 1 - (1 - k) ** (Math.min(dt, 0.1) * 60);
