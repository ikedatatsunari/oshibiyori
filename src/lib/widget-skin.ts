// ウィジェットの着せ替えアイテム（ガチャの景品。items.ts の type: 'widget'）。
// 絵は scripts/item3d/widgets.py で描いた自作の立体で、推しの写真の所だけ穴があいた1枚の絵。写真の上に重ね、文字は看板の上に置く。
// ここは画面を使わない計算だけを置く（ウィジェットと、アプリの中の見本の両方で使う）

export type WidgetFam = 's' | 'm';
type Box = { x: number; y: number; w: number; h: number };
/** r: 角の丸み（なければ丸） / rot: 時計まわりのかたむき（度） */
type PhotoBox = Box & { r?: number; rot?: number };
export type SkinPlan = Record<WidgetFam, { photo: PhotoBox; text: Box }>;

/** 絵を描いたときの画面の大きさ。下の表の数はこの画面での位置 */
export const SKIN_CANVAS: Record<WidgetFam, { w: number; h: number }> = { s: { w: 158, h: 158 }, m: { w: 338, h: 158 } };

// 写真の窓と、文字をのせる看板の場所。scripts/item3d/widgets.py もこの表を読む（JSON の形のまま書く）
const PLANS = /* plans */ {
  "wg-cafe": {
    "s": {"photo": {"x": 12, "y": 7, "w": 80, "h": 80}, "text": {"x": 16, "y": 96, "w": 126, "h": 52}},
    "m": {"photo": {"x": 17, "y": 19, "w": 120, "h": 120}, "text": {"x": 162, "y": 36, "w": 142, "h": 88}}
  },
  "wg-letter": {
    "s": {"photo": {"x": 18, "y": 12, "w": 62, "h": 60, "r": 2, "rot": -5}, "text": {"x": 18, "y": 99, "w": 122, "h": 48}},
    "m": {"photo": {"x": 24, "y": 20, "w": 98, "h": 98, "r": 3, "rot": -4}, "text": {"x": 166, "y": 34, "w": 144, "h": 88}}
  },
  "wg-cloud": {
    "s": {"photo": {"x": 49, "y": 8, "w": 60, "h": 60}, "text": {"x": 20, "y": 103, "w": 118, "h": 45}},
    "m": {"photo": {"x": 40, "y": 14, "w": 88, "h": 88}, "text": {"x": 176, "y": 46, "w": 136, "h": 82}}
  },
  "wg-tv": {
    "s": {"photo": {"x": 33, "y": 23, "w": 76, "h": 62, "r": 11}, "text": {"x": 17, "y": 101, "w": 124, "h": 47}},
    "m": {"photo": {"x": 32, "y": 26, "w": 106, "h": 90, "r": 15}, "text": {"x": 191, "y": 56, "w": 126, "h": 76}}
  },
  "wg-aqua": {
    "s": {"photo": {"x": 16, "y": 13, "w": 74, "h": 74}, "text": {"x": 19, "y": 101, "w": 120, "h": 46}},
    "m": {"photo": {"x": 26, "y": 22, "w": 108, "h": 108}, "text": {"x": 178, "y": 36, "w": 132, "h": 86}}
  },
  "wg-crane": {
    "s": {"photo": {"x": 44, "y": 20, "w": 70, "h": 70}, "text": {"x": 21, "y": 104, "w": 116, "h": 44}},
    "m": {"photo": {"x": 38, "y": 30, "w": 98, "h": 98}, "text": {"x": 190, "y": 42, "w": 122, "h": 82}}
  },
  "wg-globe": {
    "s": {"photo": {"x": 39, "y": 6, "w": 80, "h": 80}, "text": {"x": 24, "y": 105, "w": 110, "h": 44}},
    "m": {"photo": {"x": 34, "y": 10, "w": 106, "h": 106}, "text": {"x": 184, "y": 42, "w": 126, "h": 84}}
  },
  "wg-live": {
    "s": {"photo": {"x": 25, "y": 16, "w": 108, "h": 61, "r": 3}, "text": {"x": 22, "y": 93, "w": 114, "h": 44}},
    "m": {"photo": {"x": 22, "y": 24, "w": 140, "h": 88, "r": 3}, "text": {"x": 198, "y": 32, "w": 118, "h": 80}}
  },
  "wg-jewel": {
    "s": {"photo": {"x": 46, "y": 21, "w": 66, "h": 66}, "text": {"x": 21, "y": 104, "w": 116, "h": 44}},
    "m": {"photo": {"x": 32, "y": 26, "w": 106, "h": 106}, "text": {"x": 190, "y": 40, "w": 122, "h": 80}}
  },
  "wg-wheel": {
    "s": {"photo": {"x": 43, "y": 17, "w": 72, "h": 72}, "text": {"x": 20, "y": 103, "w": 118, "h": 45}},
    "m": {"photo": {"x": 42, "y": 28, "w": 102, "h": 102}, "text": {"x": 194, "y": 40, "w": 124, "h": 84}}
  }
} /* end */ satisfies Record<string, SkinPlan>;

export type WidgetSkinId = keyof typeof PLANS;
export const WIDGET_SKIN_IDS = Object.keys(PLANS) as WidgetSkinId[];
export const isWidgetSkin = (id: string | undefined): id is WidgetSkinId => !!id && Object.hasOwn(PLANS, id);
export const skinPlan = (id: WidgetSkinId): SkinPlan => PLANS[id];

/** 看板の上の文字の色。count=「あと何日」 */
export type SkinInk = { text: string; count: string };
const INKS: Record<WidgetSkinId, SkinInk> = {
  'wg-cafe': { text: '#5A3622', count: '#A32A28' },
  'wg-letter': { text: '#4A3350', count: '#B01E50' },
  'wg-cloud': { text: '#4B4478', count: '#A81F63' },
  'wg-tv': { text: '#4A3326', count: '#A83226' },
  'wg-aqua': { text: '#17466B', count: '#083F66' },
  'wg-crane': { text: '#FFE3F2', count: '#FFFFFF' },
  'wg-globe': { text: '#4A2B1C', count: '#A3222E' },
  'wg-live': { text: '#CDEBFF', count: '#FFFFFF' },
  'wg-jewel': { text: '#5B3A1E', count: '#7F530E' },
  'wg-wheel': { text: '#FFE9B8', count: '#FFFFFF' },
};

/** 数字はどれもウィジェットのまん中からの位置（SwiftUI の offset と同じ。ポイント） */
export type SkinArt = {
  uri: string;
  w: number;
  h: number;
  photo: { x: number; y: number; w: number; h: number; r: number; rot: number };
  text: { x: number; y: number; w: number; h: number };
  font: { name: number; count: number; title: number; next: number };
  /** 行のあいだ */
  gap: number;
  ink: SkinInk;
};
/** 写真を窓より少し大きく敷く（ウィジェットの大きさが少しちがっても、すき間が出ないように） */
const BLEED = 2;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** 大きさ size のウィジェットに、着せ替えの絵・写真・文字を置く場所 */
export function skinArt(id: WidgetSkinId, fam: WidgetFam, size: { w: number; h: number }, uri = ''): SkinArt {
  const { photo: p, text: t } = PLANS[id][fam] as SkinPlan[WidgetFam];
  const c = SKIN_CANVAS[fam];
  // 絵は、縦横の比を変えずに画面をおおう大きさにする
  const k = Math.max(size.w / c.w, size.h / c.h);
  const at = (b: Box) => ({ x: (b.x + b.w / 2 - c.w / 2) * k, y: (b.y + b.h / 2 - c.h / 2) * k, w: b.w * k, h: b.h * k });
  const b = BLEED * k;
  const ph = at(p);
  const f = (fam === 's' ? clamp(t.h / 44, 0.95, 1.15) : clamp(t.h / 78, 0.97, 1.12)) * k;
  const [name, count, title, next] = fam === 's' ? [11, 19, 10, 0] : [13, 30, 11.5, 10];
  // 「あと12日」がそのまま入る大きさ（文字4.4個ぶんの幅）。3けたの日数は、出すときに自動で少し縮む
  const wide = (t.w / 4.4) * k;
  return {
    uri,
    w: c.w * k,
    h: c.h * k,
    photo: { x: ph.x, y: ph.y, w: ph.w + b * 2, h: ph.h + b * 2, r: p.r === undefined ? (ph.w + b * 2) / 2 : p.r * k + b, rot: p.rot ?? 0 },
    text: at(t),
    font: { name: name * f, count: Math.min(count * f, wide), title: title * f, next: next * f },
    gap: fam === 's' ? -2 * k : 0,
    ink: INKS[id],
  };
}

/** iPhone の画面（たて向き）ごとの、ウィジェットの大きさ。Apple の Human Interface Guidelines の表 */
const SIZES: [w: number, h: number, small: number, medium: [number, number]][] = [
  [430, 932, 170, [364, 170]],
  [428, 926, 170, [364, 170]],
  [414, 896, 169, [360, 169]],
  [414, 736, 159, [348, 157]],
  [393, 852, 158, [338, 158]],
  [390, 844, 158, [338, 158]],
  [375, 812, 155, [329, 155]],
  [375, 667, 148, [321, 148]],
  [360, 780, 155, [329, 155]],
  [320, 568, 141, [292, 141]],
];

/**
 * この画面でのウィジェットの大きさ。表にない新しい機種は、近い機種から見積もって少し大きめにする
 * （絵がはみ出すのは見えないが、足りないとふちに地の色が出るため）
 */
export function widgetSizes(w: number, h: number): Record<WidgetFam, { w: number; h: number }> {
  const [sw, sh] = w < h ? [w, h] : [h, w];
  const hit = SIZES.find((x) => x[0] === Math.round(sw) && x[1] === Math.round(sh));
  if (hit) return { s: { w: hit[2], h: hit[2] }, m: { w: hit[3][0], h: hit[3][1] } };
  const near = SIZES.reduce((a, x) => (Math.hypot(x[0] - sw, x[1] - sh) < Math.hypot(a[0] - sw, a[1] - sh) ? x : a));
  const k = Math.max(1, sw / near[0]) * 1.02;
  return { s: { w: near[2] * k, h: near[2] * k }, m: { w: near[3][0] * k, h: near[3][1] * k } };
}

/** ウィジェットが読む、絵のファイルの名前。絵を描き直したら VERSION を上げる（同じ名前だと古い絵のままになる） */
const VERSION = 1;
export const skinFileName = (id: WidgetSkinId, fam: WidgetFam) => `skin-${id}-${fam}-v${VERSION}.webp`;
