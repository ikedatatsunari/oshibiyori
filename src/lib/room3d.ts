import type { GoodsItem, Oshi, Room3D, SlotItem } from './types.ts';

export type SlotKind = 'shelf' | 'floor' | 'wall' | 'desk';
export type Slot = { id: string; kind: SlotKind; label: string; pos: [number, number, number]; /** 立てたときの高さ */ h: number; /** 壁の向き（壁に貼る物） */ face?: 'left' | 'back' };

const shelfRows = [0.62, 1.32, 2.02];
const shelfCols = [-0.75, 0, 0.75];

export const SLOTS: Slot[] = [
  { id: 'floor-c', kind: 'floor', label: '床・まん中', pos: [0.3, 0.02, 0.5], h: 1.9 },
  { id: 'floor-l', kind: 'floor', label: '床・左', pos: [-1.6, 0.02, -0.4], h: 1.2 },
  { id: 'floor-r', kind: 'floor', label: '床・右', pos: [1.5, 0.02, -1.2], h: 1.2 },
  { id: 'floor-f', kind: 'floor', label: '床・手前', pos: [-0.9, 0.02, 1.8], h: 1.0 },
  ...shelfRows.flatMap((y, r) =>
    shelfCols.map((x, c) => ({ id: `shelf-${r}-${c}`, kind: 'shelf' as const, label: `棚・${['下', '中', '上'][r]}の段の${['左', 'まん中', '右'][c]}`, pos: [x, y + 0.03, -2.62] as [number, number, number], h: 0.5 })),
  ),
  { id: 'wall-l1', kind: 'wall', label: '左の壁・奥', pos: [-2.96, 2.1, -1.4], h: 1.1, face: 'left' },
  { id: 'wall-l2', kind: 'wall', label: '左の壁・手前', pos: [-2.96, 2.0, 0.5], h: 0.9, face: 'left' },
  { id: 'wall-b', kind: 'wall', label: '奥の壁', pos: [-2.0, 2.2, -2.96], h: 0.8, face: 'back' },
  { id: 'desk-1', kind: 'desk', label: '机・奥', pos: [2.15, 0.82, 0.2], h: 0.6 },
  { id: 'desk-2', kind: 'desk', label: '机・手前', pos: [2.15, 0.82, 1.1], h: 0.5 },
];

export const WALLS: { color: string; label: string }[] = [
  { color: '#FFE3EE', label: 'ピンク' },
  { color: '#E8E1FF', label: 'ラベンダー' },
  { color: '#DDF1FF', label: '空色' },
  { color: '#FFF4D6', label: 'クリーム' },
  { color: '#E2F7E8', label: 'ミント' },
  { color: '#2A2F4A', label: '夜' },
  { color: '#10306B', label: '紺' },
];
export const FLOORS: { id: Room3D['floor']; label: string; color: string }[] = [
  { id: 'wood', label: '木目', color: '#C89F74' },
  { id: 'white', label: 'ホワイト', color: '#EFEAE4' },
  { id: 'pink', label: 'ピンク', color: '#F4C6D6' },
  { id: 'night', label: 'ナイト', color: '#2B2D42' },
];

/** お部屋アイテム（lib/items.ts の type: 'room'）の壁と床。壁の飾りと降るものは components/room-theme3d.tsx */
export const ROOM_THEMES: Record<string, Pick<Room3D, 'wall' | 'floor'>> = {
  'room-pink': { wall: '#FFE3EE', floor: 'pink' },
  'room-ryusei': { wall: '#0E1F4D', floor: 'night' },
  'room-night': { wall: '#2C2A4A', floor: 'night' },
  'room-sakura': { wall: '#FFDDE8', floor: 'pink' },
  'room-stage': { wall: '#1A1436', floor: 'night' },
};

/** お部屋アイテムを敷く（飾ってある物は動かさない） */
export function applyRoomTheme(r: Room3D, id: string): Room3D {
  const t = ROOM_THEMES[id];
  return t ? { ...r, ...t, theme: id } : r;
}

/** はじめての部屋：推しを床のまん中と壁に、グッズを棚に並べる */
export function defaultRoom(oshis: Oshi[], goods: GoodsItem[], owned: string[], propIds: string[]): Room3D {
  const slots: Record<string, SlotItem | undefined> = {};
  const main = oshis[0];
  if (main) {
    slots['floor-c'] = main.cutoutUri ? { kind: 'cutout', ref: main.id } : { kind: 'oshi', ref: main.id };
    slots['wall-l1'] = { kind: 'oshi', ref: main.id };
  }
  oshis.slice(1, 3).forEach((o, i) => (slots[i ? 'floor-r' : 'floor-l'] = o.cutoutUri ? { kind: 'cutout', ref: o.id } : { kind: 'oshi', ref: o.id }));
  const shelf = SLOTS.filter((s) => s.kind === 'shelf');
  goods.slice(0, shelf.length).forEach((g, i) => (slots[shelf[i].id] = { kind: 'goods', ref: g.id }));
  const props = propIds.filter((p) => owned.includes(p));
  const empty = shelf.filter((s) => !slots[s.id]);
  props.slice(0, empty.length).forEach((p, i) => (slots[empty[i].id] = { kind: 'item', ref: p }));
  if (props[empty.length]) slots['desk-1'] = { kind: 'item', ref: props[empty.length] };
  return { wall: main?.id === 'ryusei' ? '#10306B' : WALLS[0].color, floor: main?.id === 'ryusei' ? 'night' : 'wood', slots };
}

/** 消えたグッズや推しを指している置き場所を空ける */
export function pruneRoom(r: Room3D, oshis: Oshi[], goods: GoodsItem[]): Room3D {
  const slots: Record<string, SlotItem | undefined> = {};
  for (const [k, v] of Object.entries(r.slots)) {
    if (!v) continue;
    if (v.kind === 'goods' && !goods.some((g) => g.id === v.ref)) continue;
    if ((v.kind === 'oshi' || v.kind === 'cutout') && !oshis.some((o) => o.id === v.ref && (v.kind === 'oshi' || o.cutoutUri))) continue;
    slots[k] = v;
  }
  return { ...r, slots };
}
