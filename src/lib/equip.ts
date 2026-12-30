// 当たったアイテムを、その場で使う（ガチャの結果・図鑑のタップ）。画面を使わない計算だけを置く。
// 変更は Change（前と後）で表す。戻すときは前と後を入れ替えて当てるだけなので、
// 装備してから戻すまでの間に増えたダイヤや、ほかの飾りは消えない。
import { ALL_ITEMS, gachaItemById, type GachaItem } from './gacha/catalog.ts';
import { altarFor, newGachaState, ownedFor, setAltarFor } from './gacha/engine.ts';
import { itemById, ownedItemIds } from './items.ts';
import { autoPlan } from './room-decor.ts';
import { applyRoomTheme, pruneRoom, SLOTS, WALLS } from './room3d.ts';
import { currentRoom, currentTheme } from './starter.ts';
import { FONTS } from './studio.ts';
import type { AppData, Decor, HomeState, HomeTheme, Oshi, Room3D, SlotItem } from './types.ts';

/** 公式キャラの推しID（lib/chara.ts の CHARA.id。chara.ts は画像を読み込むので、計算だけのここでは使わない） */
const CHARA_ID = 'ryusei';

/* ───────── いまの状態（まだ何も選んでいない人の、はじめの状態も含む） ───────── */

export function homeOshiOf(d: AppData): Oshi | undefined {
  return d.oshis.find((o) => o.id === d.homeOshiId) ?? d.oshis[0];
}

/** いまのホームの着せ替え。初回の人は見本（lib/starter.ts）が土台なので、装備しても見本の飾りは残る */
export function homeThemeOf(d: AppData): HomeTheme {
  return currentTheme(d, homeOshiOf(d), CHARA_ID);
}

const DEFAULT_HOME: HomeState = { room: 'room-pink', oshiIds: [], props: [] };

/** マイホームに出す部屋（消えたグッズや推しは除く。初回の人は見本の部屋が土台） */
export function roomOf(d: AppData): Room3D {
  return pruneRoom(currentRoom(d, ownedItemIds(d), CHARA_ID), d.oshis, d.goods ?? []);
}

/* ───────── どこに装備するか ───────── */

/**
 * altar=引いた推しの祭壇 / room=マイホームの置き場所 / theme=マイホームの壁と床 / bg=ホームの背景 / font=ホームの文字 /
 * stage=ホームの推しの後ろのステージ /
 * frame=ホームの推しの写真のフレーム / effect=ホームの背景エフェクトと、ホームの推しの画面（1回で両方が変わる） / template=「画像を作る」を開いたときのテンプレート /
 * widget=iPhoneのホーム画面に置くウィジェット
 */
export type EquipArea = 'altar' | 'room' | 'theme' | 'bg' | 'stage' | 'font' | 'frame' | 'effect' | 'template' | 'widget';

export function equipArea(item: GachaItem): EquipArea {
  switch (item.deco) {
    case undefined:
      return 'altar';
    case 'sticker':
    case 'prop':
      return 'room';
    case 'room':
      return 'theme';
    case 'background':
      return 'bg';
    default:
      return item.deco;
  }
}

const ROWS = ['上の段', '中の段', '下の段'];
const COLS = ['左', 'まん中', '右'];

/** 装備する場所の名前 */
export function areaLabel(d: AppData, area: EquipArea, oshiId: string): string {
  switch (area) {
    case 'altar':
      return `${d.oshis.find((o) => o.id === oshiId)?.name ?? '推し'}の祭壇`;
    case 'room':
      return 'マイホーム';
    case 'theme':
      return 'マイホームの壁と床';
    case 'bg':
      return 'ホームの背景';
    case 'stage':
      return '推しの後ろのステージ';
    case 'font':
      return 'ホームの文字';
    case 'frame':
      return '推しの写真のフレーム';
    case 'effect':
      return 'ホームの背景エフェクト';
    case 'template':
      return 'はじめのテンプレート';
    case 'widget':
      return 'ウィジェット';
  }
}

/** 装備したあとの一言 */
export function equippedNote(d: AppData, s: EquipState): string {
  const spot = spotLabel(s.at);
  if (spot) return `${spot}に飾っています`;
  if (s.area === 'template') return '「画像を作る」がこれで始まります';
  if (s.area === 'widget') return 'ウィジェットに使っています';
  const name = homeOshiOf(d)?.name ?? '推し';
  if (s.area === 'frame') return `${name}に使っています`;
  if (s.area === 'effect') return `ホームと、${name}の画面に使っています`;
  return 'いま使っています';
}

/** 置いた場所の名前（祭壇・マイホームだけ） */
export function spotLabel(at: number | string | undefined): string | undefined {
  if (typeof at === 'number') return `${ROWS[Math.floor(at / 3)]}の${COLS[at % 3]}`;
  return SLOTS.find((s) => s.id === at)?.label;
}

/* ───────── 変更 ───────── */

type Look = Pick<Room3D, 'wall' | 'floor' | 'theme'>;
/** 1つの値を選ぶだけの場所。before・after はアイテムID（なければ、はじめの状態） */
type ValueArea = 'bg' | 'stage' | 'font' | 'frame' | 'template' | 'widget';
/** エフェクトを使う2か所（ホームの背景と、推しの画面）の、いまのアイテムID */
type FxPair = { home?: string; oshi?: string };

export type Change =
  | { area: 'altar'; oshiId: string; cells: { at: number; before: string | null; after: string | null }[] }
  | { area: 'room'; cells: { at: string; before?: SlotItem; after?: SlotItem }[] }
  | { area: 'theme'; before: Look; after: Look }
  | { area: 'effect'; oshiId: string; before: FxPair; after: FxPair }
  | { area: ValueArea; oshiId?: string; before?: string; after?: string };

/** いま選んでいるアイテムのID */
function valueOf(d: AppData, area: ValueArea, oshiId?: string): string | undefined {
  if (area === 'template') return d.studioTemplate;
  if (area === 'widget') return d.widgetItem;
  if (area === 'bg') return homeThemeOf(d).bgItem;
  if (area === 'stage') return homeThemeOf(d).stageItem;
  if (area === 'font') {
    const id = homeThemeOf(d).font;
    return FONTS.find((f) => f.id === id)?.item ?? id;
  }
  return d.oshis.find((o) => o.id === oshiId)?.decor?.[area];
}

function setValue(d: AppData, area: ValueArea, id: string | undefined, oshiId?: string): AppData {
  if (area === 'template') return { ...d, studioTemplate: id };
  if (area === 'widget') return { ...d, widgetItem: id };
  if (area === 'bg') return { ...d, homeTheme: { ...homeThemeOf(d), bgItem: id } };
  if (area === 'stage') return { ...d, homeTheme: { ...homeThemeOf(d), stageItem: id } };
  if (area === 'font') return { ...d, homeTheme: { ...homeThemeOf(d), font: (id && FONTS.find((f) => f.item === id)?.id) || id } };
  const decor = (o: Oshi): Decor => ({ ...o.decor, [area]: id });
  return { ...d, oshis: d.oshis.map((o) => (o.id === oshiId ? { ...o, decor: decor(o) } : o)) };
}

const fxOf = (d: AppData, oshiId: string): FxPair => ({ home: homeThemeOf(d).fxItem, oshi: d.oshis.find((o) => o.id === oshiId)?.decor?.effect });

const withFx = (d: AppData, oshiId: string, fx: FxPair): AppData => ({
  ...d,
  homeTheme: { ...homeThemeOf(d), fxItem: fx.home },
  oshis: d.oshis.map((o) => (o.id === oshiId ? { ...o, decor: { ...o.decor, effect: fx.oshi } } : o)),
});

const withRoom = (d: AppData, room3d: Room3D): AppData => ({ ...d, home: { ...(d.home ?? DEFAULT_HOME), room3d } });
const sameSpot = (a?: SlotItem, b?: SlotItem) => a?.kind === b?.kind && a?.ref === b?.ref;
const lookOf = (r: Room3D): Look => ({ wall: r.wall, floor: r.floor, theme: r.theme });
const sameLook = (a: Look, b: Look) => a.wall === b.wall && a.floor === b.floor && a.theme === b.theme;

/** 変更を当てる。いまの状態が「前」と違う（ほかで変えられた）ときは、何もせず元のデータを返す */
export function applyChange(d: AppData, c: Change): AppData {
  if (c.area === 'altar') {
    const g = d.gacha ?? newGachaState();
    const altar = [...altarFor(g, c.oshiId)];
    if (!c.cells.length || c.cells.some((x) => (altar[x.at] ?? null) !== x.before)) return d;
    for (const x of c.cells) altar[x.at] = x.after;
    return { ...d, gacha: setAltarFor(g, c.oshiId, altar) };
  }
  if (c.area === 'room') {
    const room = roomOf(d);
    if (!c.cells.length || c.cells.some((x) => !sameSpot(room.slots[x.at], x.before))) return d;
    return withRoom(d, { ...room, slots: { ...room.slots, ...Object.fromEntries(c.cells.map((x) => [x.at, x.after])) } });
  }
  if (c.area === 'theme') {
    const room = roomOf(d);
    return sameLook(lookOf(room), c.before) ? withRoom(d, { ...room, ...c.after }) : d;
  }
  if ((c.area === 'frame' || c.area === 'effect') && !d.oshis.some((o) => o.id === c.oshiId)) return d;
  if (c.area === 'effect') {
    const now = fxOf(d, c.oshiId);
    return now.home === c.before.home && now.oshi === c.before.oshi ? withFx(d, c.oshiId, c.after) : d;
  }
  return valueOf(d, c.area, c.oshiId) === c.before ? setValue(d, c.area, c.after, c.oshiId) : d;
}

function flip(c: Change): Change {
  if (c.area === 'altar') return { ...c, cells: c.cells.map((x) => ({ at: x.at, before: x.after, after: x.before })) };
  if (c.area === 'room') return { ...c, cells: c.cells.map((x) => ({ at: x.at, before: x.after, after: x.before })) };
  if (c.area === 'theme' || c.area === 'effect') return { ...c, before: c.after, after: c.before } as Change;
  return { ...c, before: c.after, after: c.before };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 変更を戻す。戻せないとき（その場所をほかの物に替えたあと）は、元のデータをそのまま返す */
export function revertChange(d: AppData, c: Change): AppData {
  const next = applyChange(d, flip(c));
  if (next === d) return d;
  // まだ何も選んでいなかった人は、選んでいない状態に戻す（あとでホームの推しやグッズが変わったとき、はじめの見た目もついて変わるように）
  if (c.area === 'bg' || c.area === 'stage' || c.area === 'font' || c.area === 'effect') {
    const none = { ...next, homeTheme: undefined };
    return same(next.homeTheme, homeThemeOf(none)) ? none : next;
  }
  if ((c.area === 'room' || c.area === 'theme') && next.home) {
    const none = { ...next, home: { ...next.home, room3d: undefined } };
    return same(next.home.room3d, roomOf(none)) ? none : next;
  }
  return next;
}

/* ───────── 装備の状態と計画 ───────── */

export type EquipState = {
  area: EquipArea;
  /** いま使っている */
  on: boolean;
  /** 置いてある場所（祭壇は0〜8、マイホームは置き場所ID） */
  at?: number | string;
  /** 押したときの変更（使っているとき・使えないときは null） */
  plan: Change | null;
  /** 押すと外れるアイテム */
  replaces?: string;
  /** 使えないわけ。not-owned=持っていない / no-oshi=推しがいない / full=空きも、入れかえてよい物もない */
  blocked?: 'not-owned' | 'no-oshi' | 'full';
};

/** 持っているか（推しのグッズは、その推しで） */
function has(d: AppData, item: GachaItem, oshiId: string): boolean {
  return item.deco ? ownedItemIds(d).includes(item.id) : (ownedFor(d.gacha ?? newGachaState(), oshiId)[item.id] ?? 0) > 0;
}

/** 入れかえる場所：いちばんレア度の低い物（同じなら後ろ）。keep（いま装備したばかりの場所）はなるべく残す */
function weakest<K>(list: { at: K; rarity: number }[], keep: readonly unknown[]): K | undefined {
  const free = list.filter((x) => !keep.includes(x.at));
  return (free.length ? free : list).reduce<{ at: K; rarity: number } | undefined>((a, x) => (!a || x.rarity <= a.rarity ? x : a), undefined)?.at;
}

/** はじめから持っているアイテム（ガチャに出ない物）も含めたレア度 */
const itemRank = (id: string | undefined) => ['R', 'SR', 'SSR', 'UR'].indexOf(itemById(id)?.rarity ?? 'R');
const rarityOf = (id: string | null | undefined) => gachaItemById(id ?? undefined)?.rarity ?? -1;

/** oshiId: 推しのグッズを引いた推し。keep: いま装備したばかりの場所。to: 祭壇で置きたい枠 */
export function equipState(d: AppData, item: GachaItem, oshiId: string, keep: readonly (number | string)[] = [], to?: number): EquipState {
  const area = equipArea(item);
  const blocked = (why: EquipState['blocked']): EquipState => ({ area, on: false, plan: null, blocked: why });
  if (!has(d, item, oshiId)) return blocked('not-owned');

  if (area === 'altar') {
    const altar = altarFor(d.gacha ?? newGachaState(), oshiId);
    const cells = Array.from({ length: 9 }, (_, i) => altar[i] ?? null);
    const now = cells.indexOf(item.id);
    if (now >= 0) {
      const move = to !== undefined && cells[to] !== item.id;
      return { area, on: true, at: now, plan: move ? { area, oshiId, cells: [{ at: now, before: item.id, after: cells[to] }, { at: to, before: cells[to], after: item.id }] } : null };
    }
    const empty = cells.findIndex((id) => !ALL_ITEMS.some((x) => x.id === id));
    const at = to ?? (empty >= 0 ? empty : weakest(cells.map((id, i) => ({ at: i, rarity: rarityOf(id) })), keep)!);
    return { area, on: false, plan: { area, oshiId, cells: [{ at, before: cells[at], after: item.id }] }, replaces: gachaItemById(cells[at] ?? undefined)?.name };
  }

  if (area === 'room') {
    const room = roomOf(d);
    const me: SlotItem = { kind: 'item', ref: item.id };
    const now = SLOTS.find((s) => sameSpot(room.slots[s.id], me))?.id;
    if (now) return { area, on: true, at: now, plan: null };
    // 空きがなければ、アイテムどうしで入れかえる（推しの写真・自分のグッズ・景品には触らない）
    const items = SLOTS.filter((s) => room.slots[s.id]?.kind === 'item').map((s) => ({ at: s.id, rarity: itemRank(room.slots[s.id]?.ref) }));
    const at = autoPlan(room, [item], 1)[0]?.slotId ?? weakest(items, keep);
    if (!at) return blocked('full');
    const before = room.slots[at];
    return { area, on: false, plan: { area, cells: [{ at, before, after: me }] }, replaces: before && itemById(before.ref)?.name };
  }

  if (area === 'theme') {
    const room = roomOf(d);
    if (room.theme === item.id) return { area, on: true, plan: null };
    return { area, on: false, plan: { area, before: lookOf(room), after: lookOf(applyRoomTheme(room, item.id)) }, replaces: itemById(room.theme)?.name };
  }

  const who = area === 'frame' || area === 'effect' ? homeOshiOf(d)?.id : undefined;
  if ((area === 'frame' || area === 'effect') && !who) return blocked('no-oshi');
  if (area === 'effect') {
    // どちらか片方だけで使っているとき（前の版で推しの画面に付けた人など）も、押せば両方で使える
    const before = fxOf(d, who!);
    if (before.home === item.id && before.oshi === item.id) return { area, on: true, plan: null };
    const old = [before.home, before.oshi].find((id) => id && id !== item.id);
    return { area, on: false, plan: { area, oshiId: who!, before, after: { home: item.id, oshi: item.id } }, replaces: itemById(old)?.name };
  }
  const before = valueOf(d, area, who);
  if (before === item.id) return { area, on: true, plan: null };
  return { area, on: false, plan: { area, ...(who ? { oshiId: who } : {}), before, after: item.id }, replaces: itemById(before)?.name };
}

/** 使っている物を外す変更（はじめの状態に戻す） */
export function takeOff(d: AppData, item: GachaItem, oshiId: string): Change | null {
  const s = equipState(d, item, oshiId);
  if (!s.on) return null;
  if (s.area === 'altar') return { area: 'altar', oshiId, cells: [{ at: s.at as number, before: item.id, after: null }] };
  if (s.area === 'room') return { area: 'room', cells: [{ at: s.at as string, before: { kind: 'item', ref: item.id } }] };
  if (s.area === 'theme') return { area: 'theme', before: lookOf(roomOf(d)), after: { wall: WALLS[0].color, floor: 'wood', theme: undefined } };
  const who = s.area === 'frame' || s.area === 'effect' ? homeOshiOf(d)?.id : undefined;
  if (s.area === 'effect') return { area: 'effect', oshiId: who!, before: { home: item.id, oshi: item.id }, after: {} };
  return { area: s.area, ...(who ? { oshiId: who } : {}), before: item.id };
}

/* ───────── 1回の操作（画面から呼ぶ） ───────── */

/** この画面で装備した記録（アイテムごとに、最後の変更） */
export type EquipLog = Record<string, Change>;
export const logKey = (item: GachaItem, oshiId: string) => `${oshiId}:${item.id}`;

/** この画面で装備したばかりの場所（いっぱいのとき、入れかえでなるべく外さない） */
export function freshSpots(log: EquipLog, area: EquipArea, oshiId: string): (number | string)[] {
  return Object.values(log).flatMap((c): (number | string)[] =>
    c.area === 'altar' && area === 'altar' && c.oshiId === oshiId ? c.cells.filter((x) => x.after).map((x) => x.at) : c.area === 'room' && area === 'room' ? c.cells.filter((x) => x.after).map((x) => x.at) : [],
  );
}

type Step = { data: AppData; log: EquipLog };

const without = (log: EquipLog, key: string): EquipLog => Object.fromEntries(Object.entries(log).filter(([k]) => k !== key));

/** 装備する。to を渡すと祭壇のその枠へ（もう飾ってあれば、置きかえた物を元に戻してから動かす） */
export function equip(d: AppData, log: EquipLog, item: GachaItem, oshiId: string, to?: number): Step {
  const key = logKey(item, oshiId);
  const rec = log[key];
  const now = equipState(d, item, oshiId);
  let base = d;
  let rest = log;
  if (rec && (to !== undefined || !now.on)) {
    const back = revertChange(d, rec);
    // さっき外した物は、外す前の場所にそのまま戻す
    if (back !== d && !now.on && to === undefined && equipState(back, item, oshiId).on) return { data: back, log: without(log, key) };
    if (back !== d && now.on) {
      base = back;
      rest = without(log, key);
    }
  }
  const plan = equipState(base, item, oshiId, freshSpots(without(log, key), equipArea(item), oshiId), to).plan;
  if (!plan) return base === d ? { data: d, log } : { data: base, log: rest };
  const data = applyChange(base, plan);
  return data === base ? { data: d, log } : { data, log: { ...rest, [key]: plan } };
}

/** この画面で装備したものを元に戻せるか */
export function canUndo(d: AppData, log: EquipLog, item: GachaItem, oshiId: string): boolean {
  const rec = log[logKey(item, oshiId)];
  return !!rec && revertChange(d, rec) !== d;
}

/** 元に戻す。この画面で装備した物でなければ外す */
export function unequip(d: AppData, log: EquipLog, item: GachaItem, oshiId: string): Step {
  const key = logKey(item, oshiId);
  if (canUndo(d, log, item, oshiId)) return { data: revertChange(d, log[key]), log: without(log, key) };
  const off = takeOff(d, item, oshiId);
  return off ? { data: applyChange(d, off), log: { ...log, [key]: off } } : { data: d, log };
}
