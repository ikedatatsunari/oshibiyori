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

/**
 * 見た目の1文字（書記素）ごとに分ける。絵文字の途中では分けない：
 * つなぎ U+200D の前後、U+FE0E/FE0F、肌の色 U+1F3FB〜1F3FF、キーキャップ U+20E3、
 * 結合文字（濁点 U+3099/309A、U+0300〜036F）、タグ U+E0020〜E007F は前の文字につける。
 * 国旗（地域指示子 U+1F1E6〜1F1FF）は2つで1文字。
 * Intl.Segmenter があればそれを使う（端末によってはないので、なくても同じ結果になるようにしている）
 */
export function graphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (t: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) return [...new Seg('ja', { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
  return graphemesFallback(text);
}

const isRI = (c: number) => c >= 0x1f1e6 && c <= 0x1f1ff;

export function graphemesFallback(text: string): string[] {
  const out: string[] = [];
  let joinNext = false;
  let riOpen = false;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    const extend =
      c === 0x200d ||
      c === 0xfe0e ||
      c === 0xfe0f ||
      (c >= 0x1f3fb && c <= 0x1f3ff) ||
      c === 0x20e3 ||
      c === 0x3099 ||
      c === 0x309a ||
      (c >= 0x0300 && c <= 0x036f) ||
      (c >= 0xe0020 && c <= 0xe007f);
    if (out.length && (extend || joinNext || (isRI(c) && riOpen))) {
      out[out.length - 1] += ch;
      riOpen = false;
    } else {
      out.push(ch);
      riOpen = isRI(c);
    }
    joinNext = c === 0x200d;
  }
  return out;
}

/** 1文字（書記素）の幅。絵文字は全角と同じ1 */
function clusterUnits(g: string): number {
  return [...g].length > 1 ? 1 : charUnits(g);
}

export function textUnits(text: string): number {
  let n = 0;
  for (const g of graphemes(text)) n += clusterUnits(g);
  return n;
}

/** 1行に収める目安の長さ（全角で12文字）。これを超えたら2行に分ける */
export const BDAY_ONE_LINE_MAX = 12;

/** 2行に分けるとき、真ん中に近い区切り（空白・・・（ の前）を優先する。なければ幅が半分になるところ */
export function splitName(name: string): [string, string] {
  const chars = graphemes(name);
  const total = textUnits(name);
  let best = -1;
  let bestScore = Infinity;
  let acc = 0;
  for (let i = 1; i < chars.length; i++) {
    acc += clusterUnits(chars[i - 1]);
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
