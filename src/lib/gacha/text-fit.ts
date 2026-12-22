// カードの帯などに、名前を収める文字の大きさと行分け（画面から切り離した計算。node --test で確認）

/**
 * 1文字の幅（全角を1とした目安）。
 * 全角（漢字・かな・全角記号）=1、英大文字=0.7、半角カナ・英小文字・数字・記号=0.6、空白=0.35
 */
export function charUnits(ch: string): number {
  const c = ch.codePointAt(0) ?? 0;
  if (ch === ' ') return 0.35;
  if (c >= 0x41 && c <= 0x5a) return 0.7;
  if (c < 0x2000) return 0.6;
  if (c >= 0xff61 && c <= 0xff9f) return 0.6; // 半角カナ
  return 1;
}

export function textUnits(text: string): number {
  let n = 0;
  for (const ch of text) n += charUnits(ch);
  return n;
}

/** 1行に収める目安の長さ（全角で12文字）。これを超えたら2行に分ける */
export const BDAY_ONE_LINE_MAX = 12;

/** 2行に分けるとき、真ん中に近い区切り（空白・・・（ の前）を優先する。なければ幅が半分になるところ */
export function splitName(name: string): [string, string] {
  const chars = [...name];
  const total = textUnits(name);
  let best = -1;
  let bestScore = Infinity;
  let acc = 0;
  for (let i = 1; i < chars.length; i++) {
    acc += charUnits(chars[i - 1]);
    const prev = chars[i - 1];
    const cur = chars[i];
    const nice = prev === ' ' || prev === '・' || prev === '　' || cur === '（' || cur === '(' || cur === '・';
    // 小さい「ぁ・ッ」や「ー」「）」などは行の頭に置かない（行頭禁則）
    const bad = /[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶーｧ-ｯｰ、。，．）」』】!?！？]/.test(cur) || /[（「『【]/.test(prev);
    if (bad) continue;
    const score = Math.abs(acc - total / 2) - (nice ? total * 0.15 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best < 0) return [name, ''];
  return [chars.slice(0, best).join('').trim(), chars.slice(best).join('').trim()];
}

/**
 * お誕生日カードの帯の名前の行と文字の大きさ。w はカードの幅。
 * 1行で使える幅は w×0.8（2行のときは w×0.86）。短い名前は w×0.075（いつもの大きさ）
 */
export function bdayNameLayout(name: string, w: number): { lines: string[]; size: number } {
  const units = textUnits(name);
  if (units <= BDAY_ONE_LINE_MAX) return { lines: [name], size: Math.min(w * 0.075, (w * 0.8) / Math.max(1, units)) };
  const lines = splitName(name).filter((l) => l.length > 0);
  const widest = Math.max(...lines.map(textUnits));
  return { lines, size: Math.min(w * 0.075, (w * 0.86) / Math.max(1, widest)) };
}

/** 以前の1行版（互換のため）。大きさだけ */
export function bdayNameSize(name: string, w: number): number {
  return bdayNameLayout(name, w).size;
}
