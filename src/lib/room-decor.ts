// 模様替え（3Dの部屋の飾り付け）の決まりごと。画面を使わない計算だけを置く
import { ALL_ITEMS, type GachaItem } from './gacha/catalog.ts';
import { ownedFor, type GachaState } from './gacha/engine.ts';
import { SLOTS, type SlotKind } from './room3d.ts';
import type { Oshi, Room3D, SlotItem } from './types.ts';

/** 選びはじめる・自動で埋める順（目に入りやすい場所から。床の左と右は、はじめの向きだと推しや机の陰になるので後ろ） */
const ORDER = ['floor-c', 'wall-l1', 'floor-f', 'wall-l2', 'wall-b', 'desk-2', 'desk-1', 'floor-l', 'floor-r', 'shelf-1-1', 'shelf-1-0', 'shelf-1-2', 'shelf-2-1', 'shelf-2-0', 'shelf-2-2', 'shelf-0-1', 'shelf-0-0', 'shelf-0-2'];

export function putAt(room: Room3D, slotId: string, it: SlotItem | undefined): Room3D {
  return { ...room, slots: { ...room.slots, [slotId]: it } };
}

/** 空いている場所（目に入りやすい順） */
export function emptySlots(room: Room3D): string[] {
  return ORDER.filter((id) => !room.slots[id]);
}

/** 前・次の置き場所（はしまで行ったら反対のはしへ） */
export function stepSlot(id: string, dir: 1 | -1): string {
  const i = SLOTS.findIndex((s) => s.id === id);
  return SLOTS[(i + dir + SLOTS.length) % SLOTS.length].id;
}

export function isPlaced(room: Room3D, it: SlotItem): boolean {
  return Object.values(room.slots).some((v) => v?.kind === it.kind && v.ref === it.ref);
}

/** 飾ってある画像を別の画像に差し替える（景品の絵を作り直したとき） */
export function replaceGachaRef(room: Room3D, from: string, to: string): Room3D {
  if (!isPlaced(room, { kind: 'gacha', ref: from })) return room;
  const slots = Object.fromEntries(Object.entries(room.slots).map(([k, v]) => [k, v?.kind === 'gacha' && v.ref === from ? { ...v, ref: to } : v]));
  return { ...room, slots };
}

/* ───────── ガチャ景品 ───────── */

/** 持っている景品（レアなものから） */
export function prizesOf(g: GachaState, oshiId: string): GachaItem[] {
  const owned = ownedFor(g, oshiId);
  return ALL_ITEMS.filter((i) => (owned[i.id] ?? 0) > 0).sort((a, b) => b.rarity - a.rarity);
}

/** 景品を1つでも持っている推し（いま選んでいる推しは、持っていなくても残す） */
export function oshisWithPrizes<O extends { id: string }>(g: GachaState, oshis: O[], current?: string): O[] {
  return oshis.filter((o) => o.id === current || prizesOf(g, o.id).length > 0);
}

/**
 * 立体の絵にする前（PRIZE_ART_VERSION 4 まで）の、部屋に飾る缶バッジの写し方。まだ作り直していない画像を、前と同じ大きさで出すために残す。ratio: 写す範囲の高さ（幅に対する比）、lift: 絵を上へずらす量（幅に対する比）。
 * 缶バッジの影は下へ広がるので、下に余白をとって影のすそが切れないようにする（缶バッジの直径は幅の0.9）
 */
export const BADGE_SHOT = { ratio: 1.02, lift: 0.03 } as const;
/** 余白をとる前（PRIZE_ART_VERSION 2 まで）の缶バッジの写しの高さ */
const BADGE_SHOT_OLD = 0.96;

/**
 * 部屋で景品の画像を立てる大きさと高さ。余白つきの缶バッジの画像は、余白の分だけ板を大きくして下げ、
 * 余白のない前の画像と同じ大きさ・同じ高さに缶バッジが見えるようにする。
 * scale: 板の高さの倍率。drop: 床・棚・机で板の下端を下げる量。center: 壁で板の中心を下げる量（どちらも置き場所の高さに対する比）。
 * 缶バッジかどうかはファイル名で、余白つきかどうかは画像の縦横比で見分ける（前の画像はそのままの大きさで出す）
 */
export function prizeArtFit(uri: unknown, aspect: number): { scale: number; drop: number; center: number } {
  const padded = typeof uri === 'string' && /\/goods-gacha-badge-[^/]*$/.test(uri) && Math.abs(aspect - 1 / BADGE_SHOT.ratio) < 0.01;
  if (!padded) return { scale: 1, drop: 0, center: 0 };
  const { ratio, lift } = BADGE_SHOT;
  return { scale: ratio / BADGE_SHOT_OLD, drop: ((ratio - BADGE_SHOT_OLD) / 2 + lift) / BADGE_SHOT_OLD, center: lift / BADGE_SHOT_OLD };
}

/** 景品の絵の描き方が変わったら上げる。部屋に飾った画像が、次に模様替えを開いたとき新しい絵になる */
export const PRIZE_ART_VERSION = 5;

type ArtOshi = Pick<Oshi, 'id' | 'name' | 'colors' | 'photoUri' | 'cutoutUri'>;
const fileName = (uri?: string) => uri?.split('/').pop() ?? '';

/** 短い目印（同じ中身なら同じ文字） */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const artBase = (itemId: string, oshiId: string) => `${itemId}:${oshiId}`;

/**
 * 景品の画像を覚えておく名前。推しの写真・名前・色や、記念日カードの文字、絵の描き方が変わると別の名前になり、作り直す。
 * 写真はファイル名だけを見る（アプリの更新でフォルダ名が変わっても作り直さない）
 */
export function prizeArtKey(itemId: string, oshi: ArtOshi | undefined, label = ''): string {
  const look = JSON.stringify([PRIZE_ART_VERSION, oshi?.name ?? '', oshi?.colors ?? [], fileName(oshi?.photoUri), fileName(oshi?.cutoutUri), label]);
  return `${artBase(itemId, oshi?.id ?? 'ryusei')}:${hash(look)}`;
}

/** 新しい画像を覚える。同じ景品・同じ推しの古い画像は忘れ、その画像の場所を返す（呼ぶ側が部屋を差し替えてから消す） */
export function rememberArt(art: Record<string, string> | undefined, key: string, uri: string): { art: Record<string, string>; old: string[] } {
  const base = key.split(':').slice(0, 2).join(':');
  const next: Record<string, string> = {};
  const old: string[] = [];
  for (const [k, v] of Object.entries(art ?? {})) {
    if (k === base || k.startsWith(`${base}:`)) {
      if (v !== uri) old.push(v);
    } else next[k] = v;
  }
  next[key] = uri;
  return { art: next, old };
}

/** 入れ替えた推しの絵に、まだ作り直していない画像の印。うしろに、これまでに試した回数が付く（redraw → redraw1 → …） */
const REDRAW = 'redraw';
/** 作り直しを試す回数。これだけ試してもだめなら、やめて前の絵を出す（アプリを開き直しても試さない） */
export const REDRAW_MAX = 3;
/** 作り直しを試した回数。作り直す画像でなければ undefined */
export function redrawTries(key: string): number | undefined {
  const m = /:redraw(\d*)$/.exec(key);
  return m ? Number(m[1] || 0) : undefined;
}

/** 作り直しを1回試すことを数える。始める前に数えるので、途中でアプリが落ちた分も入る */
export function countRedraw(art: Record<string, string> | undefined, uri: string): Record<string, string> | undefined {
  const hit = prizeOfArt(art, uri);
  const n = hit && redrawTries(hit.key);
  if (!art || !hit || n === undefined) return art;
  const { [hit.key]: _, ...rest } = art;
  return { ...rest, [`${artBase(hit.itemId, hit.oshiId)}:${REDRAW}${n + 1}`]: uri };
}

/**
 * from の推しで写した景品の画像を、to の推しのものにする。部屋に飾ってある物（shown）は、次に部屋を開いたとき
 * to の絵に作り直す（needsRedraw）。飾っていない物は忘れて、その場所を old で返す
 */
export function moveArt(art: Record<string, string> | undefined, from: string, to: string, shown: ReadonlySet<string>): { art?: Record<string, string>; old: string[] } {
  if (!art) return { old: [] };
  const next: Record<string, string> = {};
  const old: string[] = [];
  for (const [k, v] of Object.entries(art)) {
    const [itemId, oshiId] = k.split(':');
    if (oshiId !== from) next[k] = v;
    else if (shown.has(v)) next[`${artBase(itemId, to)}:${REDRAW}`] = v;
    else old.push(v);
  }
  return { art: next, old };
}

/** 写真を替えたグッズの画像。部屋に飾ってある物（shown）は次に部屋を開いたとき作り直し、飾っていない物は忘れて old で返す */
export function staleArt(art: Record<string, string> | undefined, changed: { oshiId: string; itemId: string }[], shown: ReadonlySet<string>): { art?: Record<string, string>; old: string[] } {
  if (!art) return { old: [] };
  const bases = new Set(changed.map((c) => artBase(c.itemId, c.oshiId)));
  const next: Record<string, string> = {};
  const old: string[] = [];
  for (const [k, v] of Object.entries(art)) {
    const base = k.split(':').slice(0, 2).join(':');
    if (!bases.has(base)) next[k] = v;
    else if (shown.has(v)) next[`${base}:${REDRAW}`] = v;
    else old.push(v);
  }
  return { art: next, old };
}

/** 部屋に飾ってある画像のうち、入れ替えた推しの絵に作り直す物 */
export function needsRedraw(art: Record<string, string> | undefined, room: Room3D): { uri: string; itemId: string; oshiId: string }[] {
  const uris = new Set(Object.values(room.slots).flatMap((v) => (v?.kind === 'gacha' ? [v.ref] : [])));
  return [...uris].flatMap((uri) => {
    const hit = prizeOfArt(art, uri);
    return hit && (redrawTries(hit.key) ?? REDRAW_MAX) < REDRAW_MAX ? [{ uri, itemId: hit.itemId, oshiId: hit.oshiId }] : [];
  });
}

/** 部屋に飾った画像が、どの景品・どの推しのものか */
export function prizeOfArt(art: Record<string, string> | undefined, uri: string): { itemId: string; oshiId: string; key: string } | undefined {
  const hit = Object.entries(art ?? {}).find(([, v]) => v === uri);
  if (!hit) return undefined;
  const [itemId, oshiId] = hit[0].split(':');
  return { itemId, oshiId, key: hit[0] };
}

/** その種類の景品が映える場所 */
const FITS: Record<GachaItem['type'], SlotKind[]> = {
  deco: ['shelf', 'desk', 'floor', 'wall'],
  frame: ['wall', 'desk', 'shelf', 'floor'],
  bday: ['wall', 'desk', 'shelf', 'floor'],
  cheki: ['wall', 'desk', 'shelf', 'floor'],
  sticker: ['wall', 'shelf', 'desk', 'floor'],
  badge: ['shelf', 'desk', 'wall', 'floor'],
  uchiwa: ['floor', 'wall', 'desk', 'shelf'],
};

/** おまかせで飾る：まだ飾っていない景品を、レアなものから、空いている場所へ（いまある物は動かさない） */
export function autoPlan(room: Room3D, prizes: GachaItem[], max: number): { slotId: string; item: GachaItem }[] {
  const free = emptySlots(room);
  const kindOf = (id: string) => SLOTS.find((s) => s.id === id)!.kind;
  const out: { slotId: string; item: GachaItem }[] = [];
  for (const item of prizes) {
    if (out.length >= max || !free.length) break;
    const want = FITS[item.type].find((k) => free.some((id) => kindOf(id) === k))!;
    const slotId = free.find((id) => kindOf(id) === want)!;
    free.splice(free.indexOf(slotId), 1);
    out.push({ slotId, item });
  }
  return out;
}

/* ───────── 部屋をタップして選ぶ ───────── */

/** 画面に映った置き場所。base は足もと、top は物の上、half は物の幅の半分、depth はカメラからの遠さ */
export type SlotOnScreen = { id: string; filled: boolean; base: { x: number; y: number }; top: { x: number; y: number }; half: number; depth: number };

/**
 * タップした場所にある置き場所。物の上を押せばその物（重なっていれば手前。もう一度押すと、その後ろ）、
 * 物のない所なら、いちばん近い○（離れすぎていれば選ばない）
 */
export function pickSlot(slots: SlotOnScreen[], x: number, y: number, selected?: string, reach = 34): string | undefined {
  const hit = slots.filter((s) => s.filled && Math.abs(x - s.base.x) <= s.half && y <= s.base.y + 6 && y >= s.top.y - 6).sort((a, b) => a.depth - b.depth);
  if (hit.length) return hit[(hit.findIndex((s) => s.id === selected) + 1) % hit.length].id;
  const near = slots.map((s) => ({ id: s.id, d: Math.hypot(x - s.base.x, y - s.base.y) })).sort((a, b) => a.d - b.d)[0];
  return near && near.d <= reach ? near.id : undefined;
}
