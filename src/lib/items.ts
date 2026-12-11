// アイテムはすべて端末内で描画（画像ファイル不要）。ランダム排出はしない（ログイン日数で確実にもらえる）
import { diffDays, formatYMD, parseYMD, toLocalDate } from './dates.ts';
import type { LoginState } from './types.ts';

export type ItemType = 'frame' | 'background' | 'effect' | 'sticker' | 'room' | 'prop';

export type Item = {
  id: string;
  type: ItemType;
  name: string;
  /** 一覧で見せるアイコン */
  icon: string;
  /** ログイン合計 n 日目でもらえる */
  total?: number;
  /** 連続ログイン n 日でもらえる */
  streak?: number;
  /** frame: 枠の色 / background・room: グラデーション */
  colors?: string[];
  /** frame・background・effect の飾り文字 */
  ornaments?: string[];
};

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  frame: 'フレーム',
  background: '背景',
  effect: 'エフェクト',
  sticker: 'スタンプ',
  room: 'お部屋',
  prop: 'インテリア',
};

export const ITEMS: Item[] = [
  // 初日からもらえる基本セット
  { id: 'frame-simple', type: 'frame', name: 'シンプル', icon: '⭕', total: 1, colors: ['#FFFFFF'] },
  { id: 'bg-pastel', type: 'background', name: 'パステル', icon: '🩷', total: 1, colors: ['#FFD6E8', '#E3D9FF'] },
  { id: 'st-ribbon', type: 'sticker', name: 'リボン', icon: '🎀', total: 1 },
  { id: 'room-pink', type: 'room', name: 'ピンクのお部屋', icon: '🏠', total: 1, colors: ['#FFE3EF', '#FFF7FB'] },
  { id: 'prop-plant', type: 'prop', name: '観葉植物', icon: '🪴', total: 1 },
  // 合計ログイン日数
  { id: 'st-star', type: 'sticker', name: 'スター', icon: '⭐', total: 2 },
  { id: 'frame-heart', type: 'frame', name: 'ハート', icon: '💗', total: 3, colors: ['#FF8FB8'], ornaments: ['💗', '💗', '💗', '💗'] },
  { id: 'prop-penlight', type: 'prop', name: 'ペンライト', icon: '🪄', total: 4 },
  { id: 'st-heart', type: 'sticker', name: 'ハート', icon: '💖', total: 5 },
  { id: 'bg-sky', type: 'background', name: 'そらいろ', icon: '☁️', total: 6, colors: ['#BDE3FF', '#FFFFFF'], ornaments: ['☁️', '☁️'] },
  { id: 'fx-sparkle', type: 'effect', name: 'キラキラ', icon: '✨', total: 7, ornaments: ['✨', '✦', '✨', '✦', '✨'] },
  { id: 'prop-cake', type: 'prop', name: 'ケーキ', icon: '🎂', total: 8 },
  { id: 'room-night', type: 'room', name: '夜のお部屋', icon: '🌙', total: 10, colors: ['#2C2A4A', '#4F4A7A'] },
  { id: 'frame-gold', type: 'frame', name: 'ゴールド', icon: '🥇', total: 12, colors: ['#F7D774', '#C99A2E'] },
  { id: 'st-crown', type: 'sticker', name: '王冠', icon: '👑', total: 14 },
  { id: 'prop-bear', type: 'prop', name: 'くまのぬい', icon: '🧸', total: 16 },
  { id: 'bg-starry', type: 'background', name: '星空', icon: '🌌', total: 18, colors: ['#1E1B4B', '#6D28D9'], ornaments: ['⭐', '✦', '⭐', '✦'] },
  { id: 'fx-confetti', type: 'effect', name: '紙吹雪', icon: '🎊', total: 21, ornaments: ['🎊', '🎉', '🎊', '🎉'] },
  { id: 'frame-flower', type: 'frame', name: 'お花', icon: '🌸', total: 25, colors: ['#FFC1D9'], ornaments: ['🌸', '🌷', '🌸', '🌷'] },
  { id: 'prop-shelf', type: 'prop', name: 'グッズ棚', icon: '🗄️', total: 30 },
  { id: 'room-sakura', type: 'room', name: '桜のお部屋', icon: '🌸', total: 40, colors: ['#FFDDE8', '#FFF0F5'] },
  { id: 'st-trophy', type: 'sticker', name: 'トロフィー', icon: '🏆', total: 50 },
  { id: 'fx-hearts', type: 'effect', name: 'ハートの雨', icon: '💕', total: 60, ornaments: ['💕', '💗', '💕', '💗', '💕'] },
  { id: 'frame-rainbow', type: 'frame', name: 'レインボー', icon: '🌈', total: 75, colors: ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#B983FF'] },
  { id: 'room-stage', type: 'room', name: 'ステージ', icon: '🎤', total: 100, colors: ['#111827', '#7C3AED'] },
  { id: 'prop-throne', type: 'prop', name: '玉座', icon: '🪑', total: 150 },
  { id: 'bg-gold', type: 'background', name: '金屏風', icon: '🟨', total: 200, colors: ['#F7D774', '#FFF3C4'] },
  { id: 'fx-fireworks', type: 'effect', name: '花火', icon: '🎆', total: 365, ornaments: ['🎆', '🎇', '🎆', '🎇'] },
  // 連続ログイン
  { id: 'st-clover', type: 'sticker', name: '四つ葉', icon: '🍀', streak: 3 },
  { id: 'prop-flowers', type: 'prop', name: '花束', icon: '💐', streak: 7 },
  { id: 'fx-snow', type: 'effect', name: '雪', icon: '❄️', streak: 14, ornaments: ['❄️', '❅', '❄️', '❅'] },
  { id: 'frame-crystal', type: 'frame', name: 'クリスタル', icon: '💎', streak: 30, colors: ['#A5F3FC', '#E0E7FF'], ornaments: ['💎', '💎'] },
];

export const itemById = (id?: string) => ITEMS.find((i) => i.id === id);

export const EMPTY_LOGIN: LoginState = { total: 0, streak: 0, owned: [] };

function earned(total: number, streak: number, owned: Set<string>): Item[] {
  return ITEMS.filter((i) => !owned.has(i.id) && ((i.total !== undefined && total >= i.total) || (i.streak !== undefined && streak >= i.streak)));
}

/** 今日のログインを記録し、新しくもらえたアイテムを返す。同じ日は何も起きない */
export function recordLogin(state: LoginState | undefined, today: Date): { state: LoginState; gained: Item[]; counted: boolean } {
  const cur = state ?? EMPTY_LOGIN;
  const t = formatYMD(today);
  if (cur.last === t) return { state: cur, gained: [], counted: false };
  const gap = cur.last ? diffDays(toLocalDate(parseYMD(cur.last)), today) : 0;
  const total = cur.total + 1;
  const streak = gap === 1 ? cur.streak + 1 : 1;
  const gained = earned(total, streak, new Set(cur.owned));
  return { state: { total, streak, last: t, owned: [...cur.owned, ...gained.map((i) => i.id)] }, gained, counted: true };
}

/** 次にもらえるアイテム（合計日数ベース） */
export function nextReward(state: LoginState | undefined): { item: Item; inDays: number } | null {
  const total = state?.total ?? 0;
  const owned = new Set(state?.owned ?? []);
  const next = ITEMS.filter((i) => i.total !== undefined && i.total > total && !owned.has(i.id)).sort((a, b) => a.total! - b.total!)[0];
  return next ? { item: next, inDays: next.total! - total } : null;
}
