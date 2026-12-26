// 画面を開いたとき3Dから始めるかの判断（画面から切り離した計算。node --test で確認）

/** misses: 3Dを開いてから落ち着く前に終わった回数（続けて）。build: それを数えた版。at: 最後に開いた時刻 */
export type GlStart = { build: string; misses: number; at: number };

/** 続けてこの回数だけ途中で終わったら、しばらく3Dを自動で開かない */
export const MISS_LIMIT = 2;
/** 自動で開かないでいる長さ。過ぎたら、また3Dから始める */
export const REST_MS = 24 * 60 * 60 * 1000;

export function parseStart(raw: string | null, build: string): GlStart {
  const fresh = { build, misses: 0, at: 0 };
  try {
    const v = JSON.parse(raw ?? 'null') as GlStart | null;
    // 版が替わったら数え直す（直した版で、いつまでも平面のままにしない）
    return v && v.build === build && Number.isFinite(v.misses) && Number.isFinite(v.at) ? v : fresh;
  } catch {
    return fresh;
  }
}

export const opensIn3D = (s: GlStart, now: number) => s.misses < MISS_LIMIT || now - s.at >= REST_MS || now < s.at;
