// 画像の種類を、拡張子ではなく先頭のバイトで見分ける（画面から切り離した計算。node --test で確認）
//
// expo-image（中の SDWebImage）は AVIF を中身で見分けて、必ず libavif に渡す。アプリに入っている libavif は古く、
// 読むときのメモリの不具合が直っていない（1.0.2・1.0.3 で直った分）。そのため、外から来る画像が AVIF なら
// expo-image に渡す前に、iOS 標準の読み込み（ImageIO）で JPEG にしておく。

/** 先頭から読むバイト数。ftyp の箱は互換ブランドが多くてもこれで足りる */
export const HEAD_BYTES = 64;

const AVIF_BRANDS = new Set(['avif', 'avis']);

const ascii = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

/**
 * 先頭の ftyp の箱の主ブランドか互換ブランドに avif / avis があれば AVIF。
 * libavif は互換ブランドだけに avif を持つファイルも読むので、両方を見る。
 */
export function isAvif(head: Uint8Array): boolean {
  if (head.length < 12 || ascii(head, 4) !== 'ftyp') return false;
  let size = u32(head, 0);
  let start = 8;
  if (size === 1) {
    // 64ビットの大きさ（上の32ビットが0でない大きさは画像では考えにくいので、手元にある分だけ見る）
    if (head.length < 16) return false;
    size = u32(head, 12) || head.length;
    start = 16;
  } else if (size === 0) {
    size = head.length; // ファイルの最後まで
  }
  const end = Math.min(size, head.length);
  if (end < start + 4) return false;
  if (AVIF_BRANDS.has(ascii(head, start))) return true;
  // 主ブランド(4) と版(4) のあとが互換ブランドの並び
  for (let at = start + 8; at + 4 <= end; at += 4) if (AVIF_BRANDS.has(ascii(head, at))) return true;
  return false;
}
