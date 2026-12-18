// 推しカードガチャのアイテム一覧（第1弾）。
// 1行足すだけで新しいアイテムになり、提供割合・図鑑も自動で増える。
// 将来はサーバーから同じ形のJSONを配って、iOSビルドなしで追加できるようにする。

/** 0=R 1=SR 2=SSR 3=UR */
export type GachaRarity = 0 | 1 | 2 | 3;

export type GachaType = 'frame' | 'badge' | 'cheki' | 'uchiwa' | 'sticker';

export type GachaItem = {
  id: string;
  type: GachaType;
  rarity: GachaRarity;
  name: string;
  /** トレカ枠の柄 */
  pattern?: 'basic' | 'lace' | 'stars' | 'aurora';
  /** 缶バッジのふち */
  rim?: 'oshi' | 'holo' | 'gold' | 'aurora';
  /** チェキ・うちわの見た目 */
  style?: 'white' | 'dots' | 'foil' | 'sign' | 'basic' | 'double' | 'gold' | 'neon';
  /** チェキの一言 */
  text?: string;
  /** うちわの文字（上段・下段） */
  lines?: [string, string];
  /** シールのセット */
  set?: 'heart' | 'star' | 'crown' | 'holo';
};

export const GACHA_RARITIES: {
  label: 'R' | 'SR' | 'SSR' | 'UR';
  /** 提供割合（%） */
  rate: number;
  /** 枠や文字のメタル色 */
  metal: [string, string, ...string[]];
  /** 演出の光の色 */
  glow: string;
}[] = [
  { label: 'R', rate: 55, metal: ['#E8F4FF', '#8EC9FF', '#4F9BE8', '#BFE3FF'], glow: '#6CC4FF' },
  { label: 'SR', rate: 30, metal: ['#FFFFFF', '#C9D2E0', '#8A96AC', '#EEF2F8'], glow: '#D9E4FF' },
  { label: 'SSR', rate: 12, metal: ['#FFF6C9', '#F2C75C', '#B8841F', '#FFE9A3'], glow: '#FFD36B' },
  { label: 'UR', rate: 3, metal: ['#FF9CC2', '#FFE27A', '#8EF0C4', '#7FB8FF', '#C49CFF'], glow: '#FFFFFF' },
];

export const GACHA_TYPE_LABELS: Record<GachaType, string> = {
  frame: 'トレカ',
  badge: '缶バッジ',
  cheki: 'チェキ',
  uchiwa: 'うちわ',
  sticker: 'デコシール',
};

export const GACHA_BANNER = {
  id: 'vol1',
  title: '推し活グッズ 第1弾',
  sub: 'トレカ・缶バッジ・チェキなど 全20種',
};

export const GACHA_ITEMS: GachaItem[] = [
  { id: 'frame-basic', type: 'frame', rarity: 0, name: '推し色トレカ', pattern: 'basic' },
  { id: 'frame-lace', type: 'frame', rarity: 1, name: 'レーストレカ', pattern: 'lace' },
  { id: 'frame-stars', type: 'frame', rarity: 2, name: '星屑トレカ', pattern: 'stars' },
  { id: 'frame-aurora', type: 'frame', rarity: 3, name: 'オーロラトレカ', pattern: 'aurora' },
  { id: 'badge-gloss', type: 'badge', rarity: 0, name: 'つやつや缶バッジ', rim: 'oshi' },
  { id: 'badge-holo', type: 'badge', rarity: 1, name: 'ホロ缶バッジ', rim: 'holo' },
  { id: 'badge-gold', type: 'badge', rarity: 2, name: '金ふち缶バッジ', rim: 'gold' },
  { id: 'badge-aurora', type: 'badge', rarity: 3, name: 'オーロラ缶バッジ', rim: 'aurora' },
  { id: 'cheki-white', type: 'cheki', rarity: 0, name: 'しろチェキ', style: 'white', text: '今日も推しが尊い' },
  { id: 'cheki-dots', type: 'cheki', rarity: 1, name: 'ドットチェキ', style: 'dots', text: 'ずっと応援してる' },
  { id: 'cheki-foil', type: 'cheki', rarity: 2, name: '箔押しチェキ', style: 'foil', text: '出会えてよかった' },
  { id: 'cheki-sign', type: 'cheki', rarity: 3, name: 'サイン風チェキ', style: 'sign', text: 'いつもありがとう' },
  { id: 'uchiwa-look', type: 'uchiwa', rarity: 0, name: 'こっち見てうちわ', style: 'basic', lines: ['こっち', '見て'] },
  { id: 'uchiwa-peace', type: 'uchiwa', rarity: 1, name: 'ピースしてうちわ', style: 'double', lines: ['ピース', 'して'] },
  { id: 'uchiwa-wink', type: 'uchiwa', rarity: 2, name: 'ウインクしてうちわ', style: 'gold', lines: ['ウインク', 'して'] },
  { id: 'uchiwa-love', type: 'uchiwa', rarity: 3, name: 'だいすきうちわ', style: 'neon', lines: ['だい', 'すき'] },
  { id: 'sticker-heart', type: 'sticker', rarity: 0, name: 'ハートシール', set: 'heart' },
  { id: 'sticker-star', type: 'sticker', rarity: 1, name: 'スターシール', set: 'star' },
  { id: 'sticker-crown', type: 'sticker', rarity: 2, name: 'クラウンシール', set: 'crown' },
  { id: 'sticker-holo', type: 'sticker', rarity: 3, name: 'ホロシール', set: 'holo' },
];

export function gachaItemById(id: string | undefined): GachaItem | undefined {
  return id ? GACHA_ITEMS.find((i) => i.id === id) : undefined;
}
