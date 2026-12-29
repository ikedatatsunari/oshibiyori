// 画像の種類を、拡張子ではなく先頭のバイトで見分ける（画面から切り離した計算。node --test で確認）
//
// expo-image（中の SDWebImage）は AVIF を中身で見分けて、必ず libavif に渡す。アプリに入っている libavif は古く、
// 読むときのメモリの不具合が直っていない（1.0.2・1.0.3 で直った分）。そのため、外から来る画像が AVIF なら
// expo-image に渡す前に、iOS 標準の読み込み（ImageIO）で JPEG にしておく。

/**
 * 先頭から読むバイト数の上限。ftyp の箱はふつう100バイトもないが、互換ブランドを並べて大きくできるので、
 * 箱の終わりまで読む。箱がこれより大きいときは中身を見ずに AVIF として扱う（JPEG にする側に倒す）。
 */
export const READ_LIMIT = 4096;

const AVIF_BRANDS = new Set(['avif', 'avis']);

const ascii = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

/**
 * 先頭の ftyp の箱の主ブランドか互換ブランドに avif / avis があれば AVIF。
 * 見る範囲は、アプリに入っている読み手のどちらよりも狭くしない（ビルド36の中身を逆アセンブルして確かめた）:
 * - SDImageAVIFCoder（expo-image が使う）: 4〜11バイト目が ftypavif か ftypavis（主ブランドだけ）
 * - libavif の avifPeekCompatibleFileType: ftyp の箱の中の主ブランドか互換ブランドに avif か avis
 * head は先頭から最大 READ_LIMIT バイト、fileSize はファイル全体の大きさ。
 * 箱の終わりが head の外にある（読み切れない・上限より大きい・壊れている）ときも AVIF として扱う。
 */
export function isAvif(head: Uint8Array, fileSize = head.length): boolean {
  if (head.length < 8 || ascii(head, 4) !== 'ftyp') return false;
  let end = u32(head, 0);
  let start = 8;
  if (end === 1) {
    // 64ビットの大きさ
    if (head.length < 16) return true;
    if (u32(head, 8) !== 0) return true; // 4GB を超える箱
    end = u32(head, 12);
    start = 16;
  } else if (end === 0) {
    end = fileSize; // ファイルの最後まで
  }
  if (end < start + 8) return false; // 主ブランドと版も入らない箱は、どの読み手も ftyp として読まない
  if (end > head.length) return true; // 箱を読み切れない
  if (AVIF_BRANDS.has(ascii(head, start))) return true;
  // 主ブランド(4) と版(4) のあとが互換ブランドの並び
  for (let at = start + 8; at + 4 <= end; at += 4) if (AVIF_BRANDS.has(ascii(head, at))) return true;
  return false;
}
