// 着せ替え・模様替えのアイテム（フレーム・背景・エフェクト・スタンプ・お部屋・インテリア）。すべて端末内で描画する。
// はじめから持っている物（basic）のほかは、ガチャ「きせかえコレクション」の景品（lib/gacha/catalog.ts の DECO_ITEMS）。
// 推しごとではなく、すべての推しで共通に使う

export type ItemType = 'frame' | 'background' | 'effect' | 'sticker' | 'room' | 'prop';

/** ガチャと同じレア度 */
export type Rarity = 'R' | 'SR' | 'SSR' | 'UR';

export type Item = {
  id: string;
  type: ItemType;
  name: string;
  rarity: Rarity;
  /** 3D画像（assets/items/<img>.png） */
  img?: string;
  /** はじめから全員が持っている（ガチャには出ない） */
  basic?: true;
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

/** 種類ごとの使う場所（アイテム画面・ガチャ・交換所に出す）。使える画面を増やしたら、ここも直す */
export const ITEM_USES: Record<ItemType, string> = {
  frame: '画像を作る',
  background: 'ホームの背景・画像を作る',
  effect: '画像を作る',
  sticker: '画像を作る・グッズ・マイホーム',
  room: 'マイホームの壁と床',
  prop: '画像を作る・マイホーム',
};

export const RARITY: Record<Rarity, { label: string; colors: string[]; glow: string }> = {
  R: { label: 'R', colors: ['#DBEAFE', '#60A5FA'], glow: '#3B82F6' },
  SR: { label: 'SR', colors: ['#F5D0FE', '#A855F7'], glow: '#A855F7' },
  SSR: { label: 'SSR', colors: ['#FFF6C9', '#F2C75C'], glow: '#F59E0B' },
  UR: { label: 'UR', colors: ['#FDE68A', '#F472B6', '#818CF8', '#5EEAD4'], glow: '#F472B6' },
};

/** 一覧などで代表として見せる3D画像 */
export function itemImage(i: Item): string | undefined {
  return i.img ?? i.orn?.[0];
}

export const ITEMS: Item[] = [
  // 公式キャラクター（画像は src/lib/chara.ts で差し替え）
  { id: 'st-ryusei', type: 'sticker', name: '龍青', rarity: 'UR', basic: true, img: 'ryusei_sticker' },
  { id: 'room-ryusei', type: 'room', name: '蒼夜の部屋', rarity: 'UR', basic: true, colors: ['#050913', '#0A1633', '#10306B'], orn: ['crescent_moon', 'sparkles'] },
  { id: 'frame-ryusei', type: 'frame', name: '蒼のリング', rarity: 'UR', basic: true, colors: ['#BFE3FF', '#3FB4FF', '#1E9BFF', '#0A1633'], orn: ['sparkles'] },
  { id: 'frame-simple', type: 'frame', name: 'ホワイト', rarity: 'R', basic: true, colors: ['#FFFFFF', '#E9E4EC'] },
  { id: 'bg-pastel', type: 'background', name: 'パステル', rarity: 'R', basic: true, colors: ['#FFD6E8', '#E3D9FF'] },
  { id: 'st-ribbon', type: 'sticker', name: 'リボン', rarity: 'R', basic: true, img: 'ribbon' },
  { id: 'room-pink', type: 'room', name: 'ピンクのお部屋', rarity: 'R', basic: true, colors: ['#FFE3EF', '#FFF7FB'] },
  { id: 'prop-plant', type: 'prop', name: '観葉植物', rarity: 'R', basic: true, img: 'potted_plant' },
  { id: 'st-pinkheart', type: 'sticker', name: 'ピンクハート', rarity: 'R', basic: true, img: 'pink_heart' },
  { id: 'st-star', type: 'sticker', name: 'スター', rarity: 'R', img: 'glowing_star' },
  { id: 'st-balloon', type: 'sticker', name: '風船', rarity: 'R', img: 'balloon' },
  { id: 'frame-heart', type: 'frame', name: 'ハート', rarity: 'SR', colors: ['#FF9CC2', '#FF5C9A'], orn: ['pink_heart', 'pink_heart', 'pink_heart', 'pink_heart'] },
  { id: 'prop-penlight', type: 'prop', name: 'ステッキ', rarity: 'R', img: 'magic_wand' },
  { id: 'st-heart', type: 'sticker', name: 'キラキラハート', rarity: 'R', img: 'sparkling_heart' },
  { id: 'st-lollipop', type: 'sticker', name: 'キャンディ', rarity: 'R', img: 'lollipop' },
  { id: 'st-mic', type: 'sticker', name: 'マイク', rarity: 'R', img: 'microphone' },
  { id: 'bg-sky', type: 'background', name: 'そらいろ', rarity: 'R', colors: ['#BDE3FF', '#FFFFFF'], orn: ['cloud', 'cloud'] },
  { id: 'st-ticket', type: 'sticker', name: 'チケット', rarity: 'R', img: 'admission_tickets' },
  { id: 'prop-bubbletea', type: 'prop', name: 'タピオカ', rarity: 'R', img: 'bubble_tea' },
  { id: 'fx-sparkle', type: 'effect', name: 'キラキラ', rarity: 'SR', orn: ['sparkles', 'sparkles', 'glowing_star'] },
  { id: 'prop-cake', type: 'prop', name: 'バースデーケーキ', rarity: 'R', img: 'birthday_cake' },
  { id: 'st-notes', type: 'sticker', name: '音符', rarity: 'R', img: 'musical_notes' },
  { id: 'prop-camera', type: 'prop', name: 'カメラ', rarity: 'SR', img: 'camera_with_flash' },
  { id: 'room-night', type: 'room', name: '夜のお部屋', rarity: 'SR', colors: ['#2C2A4A', '#4F4A7A'], orn: ['crescent_moon', 'star'] },
  { id: 'st-letter', type: 'sticker', name: 'ラブレター', rarity: 'R', img: 'love_letter' },
  { id: 'frame-gold', type: 'frame', name: 'ゴールド', rarity: 'SSR', colors: ['#FFF1B8', '#F7D774', '#C99A2E', '#FFE89A'], orn: ['star', 'star'] },
  { id: 'st-butterfly', type: 'sticker', name: 'ちょうちょ', rarity: 'SR', img: 'butterfly' },
  { id: 'st-crown', type: 'sticker', name: '王冠', rarity: 'SR', img: 'crown' },
  { id: 'prop-bear', type: 'prop', name: 'くまのぬい', rarity: 'SR', img: 'teddy_bear' },
  { id: 'st-cherry', type: 'sticker', name: 'さくらんぼ', rarity: 'R', img: 'cherries' },
  { id: 'prop-headphone', type: 'prop', name: 'ヘッドホン', rarity: 'SR', img: 'headphone' },
  { id: 'bg-starry', type: 'background', name: '星空', rarity: 'SSR', colors: ['#1E1B4B', '#6D28D9'], orn: ['star', 'shooting_star', 'glowing_star'] },
  { id: 'st-kiss', type: 'sticker', name: 'キスマーク', rarity: 'SR', img: 'kiss_mark' },
  { id: 'prop-guitar', type: 'prop', name: 'ギター', rarity: 'SSR', img: 'guitar' },
  { id: 'fx-confetti', type: 'effect', name: '紙吹雪', rarity: 'SSR', orn: ['confetti_ball', 'party_popper', 'balloon'] },
  { id: 'st-unicorn', type: 'sticker', name: 'ユニコーン', rarity: 'SSR', img: 'unicorn' },
  { id: 'frame-flower', type: 'frame', name: 'お花', rarity: 'SSR', colors: ['#FFE0EC', '#FFC1D9', '#FF9CC2'], orn: ['cherry_blossom', 'tulip', 'cherry_blossom', 'hibiscus'] },
  { id: 'st-ring', type: 'sticker', name: '指輪', rarity: 'SR', img: 'ring' },
  { id: 'prop-shelf', type: 'prop', name: '額縁', rarity: 'R', img: 'framed_picture' },
  { id: 'prop-couch', type: 'prop', name: 'ソファ', rarity: 'SR', img: 'couch_and_lamp' },
  { id: 'st-rainbow', type: 'sticker', name: '虹', rarity: 'SR', img: 'rainbow' },
  { id: 'room-sakura', type: 'room', name: '桜のお部屋', rarity: 'SSR', colors: ['#FFDDE8', '#FFF0F5'], orn: ['cherry_blossom', 'cherry_blossom'] },
  { id: 'prop-tv', type: 'prop', name: 'テレビ', rarity: 'R', img: 'television' },
  { id: 'st-trophy', type: 'sticker', name: 'トロフィー', rarity: 'SSR', img: 'trophy' },
  { id: 'st-planet', type: 'sticker', name: '惑星', rarity: 'SSR', img: 'ringed_planet' },
  { id: 'fx-hearts', type: 'effect', name: 'ハートの雨', rarity: 'SSR', orn: ['two_hearts', 'revolving_hearts', 'growing_heart'] },
  { id: 'prop-crystal', type: 'prop', name: '水晶玉', rarity: 'UR', img: 'crystal_ball' },
  { id: 'frame-rainbow', type: 'frame', name: 'レインボー', rarity: 'UR', colors: ['#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#B983FF'], orn: ['sparkles', 'sparkles'] },
  { id: 'st-gem', type: 'sticker', name: '宝石', rarity: 'UR', img: 'gem_stone' },
  { id: 'room-stage', type: 'room', name: 'ステージ', rarity: 'UR', colors: ['#111827', '#7C3AED'], orn: ['microphone', 'sparkles', 'musical_notes'] },
  { id: 'prop-throne', type: 'prop', name: 'チェア', rarity: 'R', img: 'chair' },
  { id: 'st-rocket', type: 'sticker', name: 'ロケット', rarity: 'SSR', img: 'rocket' },
  { id: 'bg-gold', type: 'background', name: '金屏風', rarity: 'UR', colors: ['#F7D774', '#FFF3C4'], orn: ['crown', 'sparkles'] },
  { id: 'st-medal', type: 'sticker', name: '金メダル', rarity: 'UR', img: '1st_place_medal' },
  { id: 'fx-fireworks', type: 'effect', name: '花火', rarity: 'UR', orn: ['fireworks', 'sparkler', 'fireworks'] },
  { id: 'st-clover', type: 'sticker', name: '四つ葉', rarity: 'SR', img: 'four_leaf_clover' },
  { id: 'prop-flowers', type: 'prop', name: '花束', rarity: 'SSR', img: 'bouquet' },
  { id: 'fx-snow', type: 'effect', name: '雪', rarity: 'SSR', orn: ['snowflake', 'snowflake', 'cloud'] },
  { id: 'frame-crystal', type: 'frame', name: 'クリスタル', rarity: 'UR', colors: ['#E0F7FF', '#A5F3FC', '#C7D2FE', '#F5F3FF'], orn: ['gem_stone', 'gem_stone'] },
  { id: 'st-dove', type: 'sticker', name: 'はと', rarity: 'SR', img: 'dove' },
  { id: 'prop-candle', type: 'prop', name: 'キャンドル', rarity: 'R', img: 'candle' },
];

export const itemById = (id?: string) => ITEMS.find((i) => i.id === id);

/** はじめから全員が持っているアイテム */
export const BASIC_ITEM_IDS: string[] = ITEMS.filter((i) => i.basic).map((i) => i.id);

/**
 * 使えるアイテム：はじめからの物 ＋ ガチャで当てた物 ＋ 前の版のログインボーナスでもらった物。
 * 画面では持ち物をここだけで調べる
 */
export function ownedItemIds(d: { login?: { owned?: string[] }; gacha?: { owned?: Record<string, number> } }): string[] {
  const won = d.gacha?.owned ?? {};
  const old = new Set(d.login?.owned ?? []);
  return ITEMS.filter((i) => i.basic || (won[i.id] ?? 0) > 0 || old.has(i.id)).map((i) => i.id);
}
