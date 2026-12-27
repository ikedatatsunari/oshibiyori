// 画面を開いたとき3Dから始めるかの判断（画面から切り離した計算。node --test で確認）

/**
 * misses: 3Dの途中で終わった回数（続けて）。build: それを数えた版。at: 最後に途中で終わった時の3Dを開いた時刻。
 * open: いま3Dを見せているなら、見せ始めた時刻。ふつうに離れると null に戻すので、起動したときに残っていれば、途中で終わったと分かる
 */
export type GlStart = { build: string; misses: number; at: number; open: number | null };

/** 続けてこの回数だけ途中で終わったら、しばらく3Dを自動で開かない */
export const MISS_LIMIT = 2;
/** 自動で開かないでいる長さ。過ぎたら、また3Dから始める */
export const REST_MS = 24 * 60 * 60 * 1000;
/** 最初のコマを描いてからこれだけ見せて、ふつうに離れたら「うまく動いた」とみなす（写した画像が後から3Dに入るのを待つ） */
export const CALM_MS = 8000;

export const freshStart = (build: string): GlStart => ({ build, misses: 0, at: 0, open: null });

/** 起動して最初に読む。前の起動が3Dの途中で終わっていれば、1回と数える */
export function parseStart(raw: string | null, build: string): GlStart {
  try {
    const v = JSON.parse(raw ?? 'null') as GlStart | null;
    // 版が替わったら数え直す（直した版で、いつまでも平面のままにしない）
    if (!v || v.build !== build || !Number.isFinite(v.misses) || !Number.isFinite(v.at)) return freshStart(build);
    return typeof v.open === 'number' ? missed(v, v.open) : { ...v, open: null };
  } catch {
    return freshStart(build);
  }
}

export const opensIn3D = (s: GlStart, now: number) => s.misses < MISS_LIMIT || now - s.at >= REST_MS || now < s.at;

/** 3Dを見せ始めた */
export const shown = (s: GlStart, now: number): GlStart => ({ ...s, open: now });
/** 3Dの途中で終わった・描けなかった */
export const missed = (s: GlStart, at: number): GlStart => ({ ...s, misses: s.misses + 1, at, open: null });
/** ふつうに離れた。十分に見せていたら 0 に戻し、すぐ離れたときは前の回数のまま */
export const hidden = (s: GlStart, drawnMs: number, calmMs = CALM_MS): GlStart => (drawnMs >= calmMs ? freshStart(s.build) : { ...s, open: null });
