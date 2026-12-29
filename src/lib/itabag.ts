import type { GoodsItem, Itabag } from './types.ts';

export type Pt = { x: number; y: number };

/** ハートの内側か（-1..1 の座標、上が y=-1） */
function inHeart(x: number, y: number) {
  const X = x * 1.3;
  const Y = -y * 1.3 + 0.2;
  const a = X * X + Y * Y - 1;
  return a * a * a - X * X * Y * Y * Y <= 0;
}

/** 窓の形と大きさから、缶バッジの中心（0..1）を並べる */
export function slotPoints(shape: Itabag['shape'], size: number): Pt[] {
  const pts: Pt[] = [];
  if (shape === 'square') {
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) pts.push({ x: (c + 0.5) / size, y: (r + 0.5) / size });
    return pts;
  }
  // 円・ハートは細かい格子から内側の点を拾う（段ごとに半分ずらして詰める）
  const n = size + 2;
  for (let r = 0; r < n; r++) {
    const off = r % 2 ? 0.5 : 0;
    for (let c = 0; c < n; c++) {
      const x = (c + 0.5 + off) / (n + 0.5);
      const y = (r + 0.5) / n;
      const u = x * 2 - 1;
      const v = y * 2 - 1;
      const ok = shape === 'round' ? u * u + v * v <= 0.92 : inHeart(u, v);
      if (ok) pts.push({ x, y });
    }
  }
  return pts;
}

/** 持っている数だけグッズを並べる（多い順＝同じ缶バッジでまとまる） */
export function autoFill(goods: GoodsItem[], n: number, pick?: string[]): (string | null)[] {
  const src = (pick ? goods.filter((g) => pick.includes(g.id)) : goods).slice().sort((a, b) => b.count - a.count);
  const out: (string | null)[] = [];
  for (const g of src) for (let i = 0; i < g.count && out.length < n; i++) out.push(g.id);
  while (out.length < n) out.push(null);
  return out;
}

export function filledCount(slots: (string | null)[]) {
  return slots.filter(Boolean).length;
}

/** 同じグッズを何個使っているか */
export function usage(slots: (string | null)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of slots) if (s) m.set(s, (m.get(s) ?? 0) + 1);
  return m;
}

export const DEFAULT_ITABAG: Itabag = { color: '#FFFFFF', shape: 'heart', size: 4, slots: [] };

/** 今の痛バ。置き場所の数を形に合わせ、消したグッズが置かれたままなら空きにする */
export function liveItabag(bag: Itabag | undefined, goods: GoodsItem[]): Itabag {
  const b = bag ?? DEFAULT_ITABAG;
  const slots = slotPoints(b.shape, b.size).map((_, i) => {
    const id = b.slots[i];
    return id && goods.some((g) => g.id === id) ? id : null;
  });
  return { ...b, slots };
}
