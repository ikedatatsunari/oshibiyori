// 動作の記録の1行ずつの形（画面から切り離した計算。node --test で確認）

/** 残す行数。古い行から捨てる */
export const TRAIL_MAX = 200;

const p = (n: number, w = 2) => String(n).padStart(w, '0');

/** 例: 12/26 12:30:05.120 タブ画面 */
export function trailLine(at: Date, what: string): string {
  return `${at.getMonth() + 1}/${at.getDate()} ${p(at.getHours())}:${p(at.getMinutes())}:${p(at.getSeconds())}.${p(at.getMilliseconds(), 3)} ${what}`;
}

/** 前に開いたときの記録の後ろに、今回の記録をつなぐ */
export function joinTrail(before: string | null, now: string[]): string[] {
  return [...(before ? before.split('\n') : []), ...now].slice(-TRAIL_MAX);
}
