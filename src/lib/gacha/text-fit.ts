// カードの帯などに、文字を1行で収める大きさ（画面から切り離した計算。node --test で確認）

/** 全角は1文字、半角（英数字・記号）は0.6文字として数えた長さ */
export function textUnits(text: string): number {
  let n = 0;
  for (const ch of text) n += ch.charCodeAt(0) < 0x2000 ? 0.6 : 1;
  return n;
}

/**
 * お誕生日カードの帯に名前を1行で収める文字の大きさ。帯の使える幅はカード幅 w の約0.8。
 * 短い名前は w×0.075（いつもの大きさ）、長い名前（30文字まで）は小さくする
 */
export function bdayNameSize(name: string, w: number): number {
  return Math.max(w * 0.024, Math.min(w * 0.075, (w * 0.8) / Math.max(1, textUnits(name))));
}
