// アイテムはすべて端末内で描画（画像ファイル不要）。ランダム排出はしない（ログイン日数で確実にもらえる）
import { diffDays, formatYMD, parseYMD, toLocalDate } from './dates.ts';
import type { LoginState } from './types.ts';

export type ItemType = 'frame' | 'background' | 'effect' | 'sticker' | 'room' | 'prop';

export type Rarity = 'N' | 'R' | 'SR' | 'SSR';

export type Item = {
  id: string;
  type: ItemType;
  name: string;
  rarity: Rarity;
  /** 3D画像（assets/items/<img>.png） */
  img?: string;
  /** ログイン合計 n 日目でもらえる */
  total?: number;
  /** 連続ログイン n 日でもらえる */
  streak?: number;
  /** frame: 枠のメタリック色 / background・room: グラデーション */
  colors?: string[];
  /** frame・background・effect・room に添える3D画像 */
  orn?: string[];
};

export const ITEM_TYPE_LABELS: Record<ItemType, string> = {
  frame: 'フレーム',
  background: '背景',
  effect: 'エフェクト',
  sticker: 'スタンプ',
  room: 'お部屋',
  prop: 'インテリア',
};

export const RARITY: Record<Rarity, { label: string; colors: string[]; glow: string }> = {
  N: { label: 'N', colors: ['#F3F4F6', '#D1D5DB'], glow: '#9CA3AF' },
  R: { label: 'R', colors: ['#DBEAFE', '#60A5FA'], glow: '#3B82F6' },
  SR: { label: 'SR', colors: ['#F5D0FE', '#A855F7'], glow: '#A855F7' },
  SSR: { label: 'SSR', colors: ['#FDE68A', '#F472B6', '#818CF8', '#5EEAD4'], glow: '#F59E0B' },
};

/** 一覧などで代表として見せる3D画像 */
export function itemImage(i: Item): string | undefined {
  return i.img ?? i.orn?.[0];
}

export const ITEMS: Item[] = [
  // 公式キャラクター（画像は src/lib/chara.ts で差し替え）
  { id: 'st-ryusei', type: 'sticker', name: '龍青', rarity: 'SSR', img: 'ryusei_sticker', total: 1 },
  { id: 'room-ryusei', type: 'room', name: '蒼夜の部屋', rarity: 'SSR', total: 1, colors: ['#050913', '#0A1633', '#10306B'], orn: ['crescent_moon', 'sparkles'] },
  { id: 'frame-ryusei', type: 'frame', name: '蒼のリング', rarity: 'SSR', total: 1, colors: ['#BFE3FF', '#3FB4FF', '#1E9BFF', '#0A1633'], orn: ['sparkles'] },
  { id: 'frame-simple', type: 'frame', name: 'ホワイト', rarity: 'N', total: 1, colors: ['#FFFFFF', '#E9E4EC'] },
  { id: 'bg-pastel', type: 'background', name: 'パステル', rarity: 'N', total: 1, colors: ['#FFD6E8', '#E3D9FF'] },
  { id: 'st-ribbon', type: 'sticker', name: 'リボン', rarity: 'N', img: 'ribbon', total: 1 },
  { id: 'room-pink', type: 'room', name: 'ピンクのお部屋', rarity: 'N', total: 1, colors: ['#FFE3EF', '#FFF7FB'] },
  { id: 'prop-plant', type: 'prop', name: '観葉植物', rarity: 'N', img: 'potted_plant', total: 1 },
  { id: 'st-pinkheart', type: 'sticker', name: 'ピンクハート', rarity: 'N', img: 'pink_heart', total: 1 },
  { id: 'st-star', type: 'sticker', name: 'スター', rarity: 'N', img: 'glowing_star', total: 2 },
  { id: 'st-balloon', type: 'sticker', name: '風船', rarity: 'N', img: 'balloon', total: 2 },
  { id: 'frame-heart', type: 'frame', name: 'ハート', rarity: 'R', total: 3, colors: ['#FF9CC2', '#FF5C9A'], orn: ['pink_heart', 'pink_heart', 'pink_heart', 'pink_heart'] },
  { id: 'prop-penlight', type: 'prop', name: 'ステッキ', rarity: 'R', img: 'magic_wand', total: 3 },
  { id: 'st-heart', type: 'sticker', name: 'キラキラハート', rarity: 'R', img: 'sparkling_heart', total: 4 },
  { id: 'st-lollipop', type: 'sticker', name: 'キャンディ', rarity: 'N', img: 'lollipop', total: 4 },
  { id: 'st-mic', type: 'sticker', name: 'マイク', rarity: 'R', img: 'microphone', total: 5 },
  { id: 'bg-sky', type: 'background', name: 'そらいろ', rarity: 'N', total: 5, colors: ['#BDE3FF', '#FFFFFF'], orn: ['cloud', 'cloud'] },
  { id: 'st-ticket', type: 'sticker', name: 'チケット', rarity: 'R', img: 'admission_tickets', total: 6 },
  { id: 'prop-bubbletea', type: 'prop', name: 'タピオカ', rarity: 'N', img: 'bubble_tea', total: 6 },
  { id: 'fx-sparkle', type: 'effect', name: 'キラキラ', rarity: 'R', total: 7, orn: ['sparkles', 'sparkles', 'glowing_star'] },
  { id: 'prop-cake', type: 'prop', name: 'バースデーケーキ', rarity: 'R', img: 'birthday_cake', total: 7 },
  { id: 'st-notes', type: 'sticker', name: '音符', rarity: 'N', img: 'musical_notes', total: 8 },
  { id: 'prop-camera', type: 'prop', name: 'カメラ', rarity: 'R', img: 'camera_with_flash', total: 9 },
  { id: 'room-night', type: 'room', name: '夜のお部屋', rarity: 'R', total: 10, colors: ['#2C2A4A', '#4F4A7A'], orn: ['crescent_moon', 'star'] },
  { id: 'st-letter', type: 'sticker', name: 'ラブレター', rarity: 'R', img: 'love_letter', total: 11 },
  { id: 'frame-gold', type: 'frame', name: 'ゴールド', rarity: 'SR', total: 12, colors: ['#FFF1B8', '#F7D774', '#C99A2E', '#FFE89A'], orn: ['star', 'star'] },
  { id: 'st-butterfly', type: 'sticker', name: 'ちょうちょ', rarity: 'R', img: 'butterfly', total: 13 },
  { id: 'st-crown', type: 'sticker', name: '王冠', rarity: 'SR', img: 'crown', total: 14 },
  { id: 'prop-bear', type: 'prop', name: 'くまのぬい', rarity: 'SR', img: 'teddy_bear', total: 15 },
  { id: 'st-cherry', type: 'sticker', name: 'さくらんぼ', rarity: 'N', img: 'cherries', total: 16 },
  { id: 'prop-headphone', type: 'prop', name: 'ヘッドホン', rarity: 'R', img: 'headphone', total: 17 },
  { id: 'bg-starry', type: 'background', name: '星空', rarity: 'SR', total: 18, colors: ['#1E1B4B', '#6D28D9'], orn: ['star', 'shooting_star', 'glowing_star'] },
  { id: 'st-kiss', type: 'sticker', name: 'キスマーク', rarity: 'R', img: 'kiss_mark', total: 19 },
  { id: 'prop-guitar', type: 'prop', name: 'ギター', rarity: 'SR', img: 'guitar', total: 20 },
  { id: 'fx-confetti', type: 'effect', name: '紙吹雪', rarity: 'SR', total: 21, orn: ['confetti_ball', 'party_popper', 'balloon'] },
  { id: 'st-unicorn', type: 'sticker', name: 'ユニコーン', rarity: 'SR', img: 'unicorn', total: 23 },
  { id: 'frame-flower', type: 'frame', name: 'お花', rarity: 'SR', total: 25, colors: ['#FFE0EC', '#FFC1D9', '#FF9CC2'], orn: ['cherry_blossom', 'tulip', 'cherry_blossom', 'hibiscus'] },
  { id: 'st-ring', type: 'sticker', name: '指輪', rarity: 'SR', img: 'ring', total: 27 },
  { id: 'prop-shelf', type: 'prop', name: '額縁', rarity: 'R', img: 'framed_picture', total: 30 },
  { id: 'prop-couch', type: 'prop', name: 'ソファ', rarity: 'SR', img: 'couch_and_lamp', total: 33 },
  { id: 'st-rainbow', type: 'sticker', name: '虹', rarity: 'R', img: 'rainbow', total: 36 },
  { id: 'room-sakura', type: 'room', name: '桜のお部屋', rarity: 'SR', total: 40, colors: ['#FFDDE8', '#FFF0F5'], orn: ['cherry_blossom', 'cherry_blossom'] },
  { id: 'prop-tv', type: 'prop', name: 'テレビ', rarity: 'R', img: 'television', total: 45 },
  { id: 'st-trophy', type: 'sticker', name: 'トロフィー', rarity: 'SR', img: 'trophy', total: 50 },
  { id: 'st-planet', type: 'sticker', name: '惑星', rarity: 'SR', img: 'ringed_planet', total: 55 },
  { id: 'fx-hearts', type: 'effect', name: 'ハートの雨', rarity: 'SR', total: 60, orn: ['two_hearts', 'revolving_hearts', 'growing_heart'] },
  { id: 'prop-crystal', type: 'prop', name: '水晶玉', rarity: 'SSR', img: 'crystal_ball', total: 70 },
  { id: 'frame-rainbow', type: 'frame', name: 'レインボー', rarity: 'SSR', total: 75, colors: ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#B983FF'], orn: ['sparkles', 'sparkles'] },
  { id: 'st-gem', type: 'sticker', name: 'ダイヤ', rarity: 'SSR', img: 'gem_stone', total: 90 },
  { id: 'room-stage', type: 'room', name: 'ステージ', rarity: 'SSR', total: 100, colors: ['#111827', '#7C3AED'], orn: ['microphone', 'sparkles', 'musical_notes'] },
  { id: 'prop-throne', type: 'prop', name: 'チェア', rarity: 'R', img: 'chair', total: 120 },
  { id: 'st-rocket', type: 'sticker', name: 'ロケット', rarity: 'SR', img: 'rocket', total: 150 },
  { id: 'bg-gold', type: 'background', name: '金屏風', rarity: 'SSR', total: 200, colors: ['#F7D774', '#FFF3C4'], orn: ['crown', 'sparkles'] },
  { id: 'st-medal', type: 'sticker', name: '金メダル', rarity: 'SSR', img: '1st_place_medal', total: 250 },
  { id: 'fx-fireworks', type: 'effect', name: '花火', rarity: 'SSR', total: 365, orn: ['fireworks', 'sparkler', 'fireworks'] },
  { id: 'st-clover', type: 'sticker', name: '四つ葉', rarity: 'R', img: 'four_leaf_clover', streak: 3 },
  { id: 'prop-flowers', type: 'prop', name: '花束', rarity: 'SR', img: 'bouquet', streak: 7 },
  { id: 'fx-snow', type: 'effect', name: '雪', rarity: 'SR', streak: 14, orn: ['snowflake', 'snowflake', 'cloud'] },
  { id: 'frame-crystal', type: 'frame', name: 'クリスタル', rarity: 'SSR', streak: 30, colors: ['#E0F7FF', '#A5F3FC', '#C7D2FE', '#F5F3FF'], orn: ['gem_stone', 'gem_stone'] },
  { id: 'st-dove', type: 'sticker', name: 'はと', rarity: 'SR', img: 'dove', streak: 21 },
  { id: 'prop-candle', type: 'prop', name: 'キャンドル', rarity: 'R', img: 'candle', streak: 5 },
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
  // 同じ日、または前にもらった日より前の日付（端末の時計を戻したとき）は数えない
  if (cur.last && t <= cur.last) return { state: cur, gained: [], counted: false };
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
