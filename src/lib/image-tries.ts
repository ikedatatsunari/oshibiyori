// 3Dの画像が読めなかったときの決まり（画面から切り離した計算。node --test で確認）

/** 同じ画像を読み直す回数。これでも読めなければ、代わりの絵にする */
export const REREADS = 1;
/** 同じ中身のカードを写す回数の上限（はじめの1回と、写し直し2回） */
export const SHOT_LIMIT = 3;

/** 画像ごとに、読み直した回数を数える */
export function createRereads() {
  const used = new Map<unknown, number>();
  return {
    /** もう一度読んでよければ、1回と数えて true */
    take(src: unknown) {
      const n = used.get(src) ?? 0;
      if (n >= REREADS) return false;
      used.set(src, n + 1);
      return true;
    },
    forget: (src: unknown) => used.delete(src),
  };
}

/** カードの絵を写したときの覚え。gone: 写したときまでに「読めない」と知らされた回数 */
export type Shot = { key: string; gone: number; shots: number };
/** 写す（写し直す）か。中身が変わったときと、写した絵が読めなかったとき（回数の上限まで） */
export const needsShot = (last: Shot, key: string, gone: number) => last.key !== key || (gone !== last.gone && last.shots < SHOT_LIMIT);
export const nextShot = (last: Shot, key: string, gone: number): Shot => ({ key, gone, shots: last.key === key ? last.shots + 1 : 1 });
