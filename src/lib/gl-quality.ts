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
