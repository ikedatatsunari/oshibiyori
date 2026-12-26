// 動作の記録の1行ずつの形（画面から切り離した計算。node --test で確認）

/** 残す行数。古い行から捨てる */
export const TRAIL_MAX = 300;

const p = (n: number, w = 2) => String(n).padStart(w, '0');

/** 例: 12/26 12:30:05.120 タブ画面 */
export function trailLine(at: Date, what: string): string {
  return `${at.getMonth() + 1}/${at.getDate()} ${p(at.getHours())}:${p(at.getMinutes())}:${p(at.getSeconds())}.${p(at.getMilliseconds(), 3)} ${what}`;
}

export const START = '── 起動';
export const TAP = 'タップ';
/** 3Dを開いている間、10秒ごとに残す1行。例: 3D 祭壇 10秒で240コマ・最長0.08秒 */
export const beatText = (label: string, ms: number, frames: number, longestMs: number) =>
  `3D ${label} ${Math.round(ms / 1000)}秒で${frames}コマ・最長${(longestMs / 1000).toFixed(2)}秒`;

/** 3Dの画像1枚ずつの行の書き出し */
export const IMAGE = '画像';
/** 3Dを開いてから、様子を残すまでの時間。落ちやすい開き始めは細かく、あとは10秒ごと */
export const beatWait = (n: number) => [1000, 2000, 7000][n] ?? 10_000;
/** 例外の文から、ファイルの場所（写真の名前など）を除いて短くする */
export const errorText = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).replace(/(?:[a-z]+:)?\/[^\s'")]+/gi, '…').slice(0, 160);

/** くり返し残る行は、開いてから今までの分を、それぞれ新しい順にこの数だけ残す（ほかの手がかりを押し出さないため） */
const REPEATS = [
  { is: (what: string) => what === TAP, keep: 20 },
  { is: (what: string) => /秒で\d+コマ・/.test(what), keep: 12 },
  { is: (what: string) => what.startsWith(IMAGE), keep: 90 },
];
const whatOf = (line: string) => line.split(' ').slice(2).join(' ');

/** 1行足す。前に開いたときの行は、行数の上限を超えるまで減らさない（固まったときの記録を守る） */
export function addTrail(lines: string[], line: string): string[] {
  const next = joinTrail(null, [...lines, line]);
  const rule = REPEATS.find((r) => r.is(whatOf(line)));
  if (!rule) return next;
  const from = next.findLastIndex((l) => whatOf(l) === START) + 1;
  const same = next.flatMap((l, i) => (i >= from && rule.is(whatOf(l)) ? [i] : []));
  const drop = new Set(same.slice(0, -rule.keep));
  return next.filter((_, i) => !drop.has(i));
}

/** 3Dのある画面（祭壇と痛バ・グッズの痛バ配置・マイホーム・眺める）。ここにいる間は、起動から時間がたっても記録を続ける */
export const isStageScreen = (screen: string) => ['gacha/altar', 'goods/itabag', '(tabs)/myhome', 'view'].includes(screen);

/** 前に開いたときの記録の後ろに、今回の記録をつなぐ */
export function joinTrail(before: string | null, now: string[]): string[] {
  return [...(before ? before.split('\n') : []), ...now].slice(-TRAIL_MAX);
}
