// 推しグッズ（ガチャの景品）に、1つずつ選んだ写真を使うための決まりごと。画面から切り離した純粋な関数（node --test で確認）
import type { GachaState } from './gacha/engine.ts';

/** 取り込める写真の枚数（全部の推しで合わせて）。2つの大きさを合わせて1枚0.2〜0.8MB。50枚で多くても約40MBに収め、バックアップを1つにまとめるときのメモリも足りるようにする */
export const GOODS_PHOTO_MAX = 50;
/** 保存する長い辺（px）。大きく見せる画面用と、一覧・3D用の小さい物 */
export const GOODS_PHOTO_PX = 1080;
export const GOODS_PHOTO_SMALL = 640;
export const ZOOM_MAX = 4;

/** 取り込んだ写真。どの推し・どのグッズでも使い回せる。どちらも必ず JPEG（3Dが読めない形式を入れない） */
export type GoodsPhoto = { id: string; uri: string; small: string; w: number; h: number };
/** 写真の見せ方。x・y は、はみ出した分のどこを見せるか（0=左・上、1=右・下）。zoom は枠いっぱいを1とした大きさ */
export type Crop = { x: number; y: number; zoom: number };
export type PhotoUse = Crop & { id: string };
export type OwnPhoto = { photo: GoodsPhoto; crop: Crop };

/** 選んだばかりの見せ方。たて長の写真は上をそろえる（推しの写真と同じ。顔が切れないように） */
export const FIRST_CROP: Crop = { x: 0.5, y: 0, zoom: 1 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 枠に見えている範囲（写真全体を1とした、左・上・幅・高さ）。aspect: 写真の幅÷高さ、plane: 枠の幅÷高さ */
export function cropRect(aspect: number, plane: number, c: Crop): { left: number; top: number; w: number; h: number } {
  const w = Math.min(1, plane / aspect) / c.zoom;
  const h = Math.min(1, aspect / plane) / c.zoom;
  return { left: (1 - w) * c.x, top: (1 - h) * c.y, w, h };
}

const fromRect = (left: number, top: number, w: number, h: number, zoom: number, old: Crop): Crop => ({
  x: w < 0.9999 ? clamp(left / (1 - w), 0, 1) : old.x,
  y: h < 0.9999 ? clamp(top / (1 - h), 0, 1) : old.y,
  zoom,
});

/** 写真を指で動かす。dx・dy は枠の幅・高さを1とした動き（右・下が正） */
export function moveCrop(aspect: number, plane: number, c: Crop, dx: number, dy: number): Crop {
  const r = cropRect(aspect, plane, c);
  return fromRect(r.left - dx * r.w, r.top - dy * r.h, r.w, r.h, c.zoom, c);
}

/** まん中に見えている所を変えずに、大きさを変える */
export function zoomCrop(aspect: number, plane: number, c: Crop, zoom: number): Crop {
  const z = clamp(zoom, 1, ZOOM_MAX);
  const a = cropRect(aspect, plane, c);
  const b = cropRect(aspect, plane, { ...c, zoom: z });
  return fromRect(a.left + (a.w - b.w) / 2, a.top + (a.h - b.h) / 2, b.w, b.h, z, c);
}

/** 写真を長い辺 px に収めた大きさ（小さい写真は大きくしない） */
export function fitLong(w: number, h: number, px: number): { width: number; height: number } {
  const k = Math.min(1, px / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

type Photos = Pick<GachaState, 'photos' | 'photoUse'>;

/** そのグッズに選んだ写真。選んでいなければ undefined（推しの写真を使う） */
export function ownPhoto(g: Photos | undefined, oshiId: string | undefined, itemId: string): OwnPhoto | undefined {
  const use = oshiId ? g?.photoUse?.[oshiId]?.[itemId] : undefined;
  const photo = use && g?.photos?.find((p) => p.id === use.id);
  return photo ? { photo, crop: use } : undefined;
}

/** その推しのグッズに選んだ写真を全部（アイテムID → 写真）。3Dにまとめて渡す */
export function ownPhotos(g: Photos, oshiId: string): Record<string, OwnPhoto> {
  return Object.fromEntries(Object.keys(g.photoUse?.[oshiId] ?? {}).flatMap((id) => {
    const own = ownPhoto(g, oshiId, id);
    return own ? [[id, own]] : [];
  }));
}

/** 選んだ写真の目印。写した絵（祭壇の3D・マイホーム）を作り直すかどうかを決める。何も選んでいなければ空 */
export function photoMark(g: Photos | undefined, oshiId: string | undefined, itemIds: (string | null)[]): string {
  return [...new Set(itemIds)]
    .flatMap((id) => {
      const own = id ? ownPhoto(g, oshiId, id) : undefined;
      return own ? [`${id}=${own.photo.id},${own.crop.x.toFixed(3)},${own.crop.y.toFixed(3)},${own.crop.zoom.toFixed(3)}`] : [];
    })
    .sort()
    .join('|');
}

/** 写真 → 使っているグッズの数。oshiIds を渡すと、いまいる推しの分だけ数える */
export function photoCounts(g: Photos | undefined, oshiIds?: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [oshi, items] of Object.entries(g?.photoUse ?? {}))
    if (!oshiIds || oshiIds.includes(oshi)) for (const u of Object.values(items)) out[u.id] = (out[u.id] ?? 0) + 1;
  return out;
}

/** どのグッズにも使っていない写真（消した推しのグッズだけが使っている物も入る） */
export function unusedPhotos(g: Photos | undefined, oshiIds: string[]): GoodsPhoto[] {
  const n = photoCounts(g, oshiIds);
  return (g?.photos ?? []).filter((p) => !n[p.id]);
}

/** あと何枚取り込めるか */
export const photoRoom = (g: Photos | undefined) => Math.max(0, GOODS_PHOTO_MAX - (g?.photos?.length ?? 0));

/** 取り込んだ写真を足す（新しい順）。上限を超える分は入れず、rest で返す（呼ぶ側がファイルを消す） */
export function addPhotos<G extends Photos>(g: G, list: GoodsPhoto[]): { gacha: G; rest: GoodsPhoto[] } {
  const n = photoRoom(g);
  return { gacha: { ...g, photos: [...list.slice(0, n).reverse(), ...(g.photos ?? [])] }, rest: list.slice(n) };
}

/** 保存データを読むときに、形のおかしい行を外す（1行壊れていても、ほかの写真は残す） */
export function cleanPhotos(s: Photos): Photos {
  const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or);
  const photos = (Array.isArray(s.photos) ? s.photos : []).filter((p) => p && typeof p.id === 'string' && typeof p.uri === 'string' && typeof p.small === 'string' && p.w > 0 && p.h > 0);
  const ids = new Set(photos.map((p) => p.id));
  const photoUse: NonNullable<Photos['photoUse']> = {};
  for (const [oshi, items] of Object.entries(s.photoUse && typeof s.photoUse === 'object' ? s.photoUse : {})) {
    const m = Object.entries(items && typeof items === 'object' ? items : {}).flatMap(([id, u]) =>
      u && ids.has(u.id) ? [[id, { id: u.id, x: num(u.x, 0, 1, 0.5), y: num(u.y, 0, 1, 0), zoom: num(u.zoom, 1, ZOOM_MAX, 1) }] as const] : [],
    );
    if (m.length) photoUse[oshi] = Object.fromEntries(m);
  }
  return { ...(photos.length ? { photos } : {}), ...(Object.keys(photoUse).length ? { photoUse } : {}) };
}

/**
 * バックアップを復元するときの合わせ方。どちらの写真も残し、同じグッズに両方で選んであればバックアップの物にする。
 * 同じ写真（同じ id）は、いま書き戻したバックアップのファイルを使う
 */
export function joinPhotos(device: Photos, backup: Photos): Photos {
  const have = new Set(backup.photos?.map((p) => p.id));
  const photoUse = { ...(device.photoUse ?? {}) };
  for (const [oshi, items] of Object.entries(backup.photoUse ?? {})) photoUse[oshi] = { ...photoUse[oshi], ...items };
  return cleanPhotos({ photos: [...(backup.photos ?? []), ...(device.photos ?? []).filter((p) => !have.has(p.id))], photoUse });
}
