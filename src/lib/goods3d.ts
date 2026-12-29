// 推しのグッズ（トレカ・缶バッジ・チェキ・うちわ・デコシール・お祝いカード）の立体の絵の決まりごと。
// 絵は scripts/item3d/goods.py で描いた自作の物（ファイルの対応は components/goods3d-assets.ts）。
// 長さは、カードの幅を1とした大きさ。原点は絵のまん中、上が正
import type { GachaItem } from './gacha/catalog';

/** 絵1枚に入る範囲の幅と高さ */
export const GOODS_VIEW = { w: 1.28, h: 1.72 } as const;

type Tier = 0 | 1 | 2 | 3;
type Shop = 'pearl' | 'rose' | 'mint' | 'lavender' | 'noir';
export type GoodsArtId = `${'card' | 'badge' | 'cheki' | 'uchiwa' | 'sticker' | 'bday'}-${Tier}` | 'anniv' | `shop-${Shop}`;

const PATTERN = { basic: 0, lace: 1, stars: 2, aurora: 3 } as const;
const RIM = { oshi: 0, holo: 1, gold: 2, aurora: 3 } as const;
const CHEKI = { white: 0, dots: 1, foil: 2, sign: 3 } as Record<string, Tier>;
const UCHIWA = { basic: 0, double: 1, gold: 2, neon: 3 } as Record<string, Tier>;
const STICKER = { heart: 0, star: 1, crown: 2, holo: 3 } as const;
const SHOPS: Record<string, Shop> = { 'shop-frame-pearl': 'pearl', 'shop-frame-rose': 'rose', 'shop-frame-mint': 'mint', 'shop-frame-lavender': 'lavender', 'shop-frame-noir': 'noir' };

/** 景品の絵。まだ絵のない種類（今後足すもの）は、レア度の同じトレカの形で出す */
export function goodsArtId(item: Pick<GachaItem, 'id' | 'type' | 'rarity' | 'pattern' | 'rim' | 'style' | 'set' | 'text'>): GoodsArtId {
  switch (item.type) {
    case 'badge':
      return `badge-${RIM[item.rim ?? 'oshi']}`;
    case 'cheki':
      return `cheki-${CHEKI[item.style ?? 'white'] ?? 0}`;
    case 'uchiwa':
      return `uchiwa-${UCHIWA[item.style ?? 'basic'] ?? 0}`;
    case 'sticker':
      return `sticker-${STICKER[item.set ?? 'heart']}`;
    case 'bday':
      return item.text === 'anniversary' ? 'anniv' : `bday-${item.rarity}`;
    default:
      return SHOPS[item.id] ? `shop-${SHOPS[item.id]}` : `card-${item.pattern ? PATTERN[item.pattern] : item.rarity}`;
  }
}

/** 写真の入る所。円（r）か、傾いた四角（w・h・rot 度。正が左回り） */
export type Slot = { x: number; y: number; r: number } | { x: number; y: number; w: number; h: number; rot: number };

export const CARD_WINDOW = { x: 0, y: 0, w: 0.9, h: 1.28, rot: 0 } as const;
const CHEKI_SLOT = { x: 0.006, y: 0.107, w: 0.68, h: 0.917, rot: -3 } as const;

export type GoodsShape = {
  slot: Slot;
  /** 切り抜きのない推しの、丸い写真（お祝いカード。顔がケーキにかくれないように） */
  round?: { x: number; y: number; r: number };
  /** 切り抜きを置く所。窓の高さに対する、下のすき間と高さ */
  cut?: { bottom: number; height: number };
  /** 推しの形に抜いたシール */
  die?: { x: number; y: number; w: number; h: number };
  /** 名前の札のまん中の高さと、札の高さ（お祝いカード） */
  plate?: { y: number; h: number };
  /** 缶バッジの本体の半径（痛バに並べるときは、リボンなどの飾りを外して丸だけにする） */
  coin?: number;
  /** 写真の後ろの絵を借りる相手（ショップの色違い） */
  backOf?: GoodsArtId;
  /** 動く絵が1周する秒数 */
  secs: number;
};

export function goodsShape(id: GoodsArtId): GoodsShape {
  const [kind, n] = id.split('-') as [string, string | undefined];
  switch (kind) {
    case 'badge':
      return { slot: { x: 0, y: 0, r: 0.43 }, coin: [0.47, 0.555, 0.575, 0.627][Number(n)], secs: 5 };
    case 'cheki':
      return { slot: CHEKI_SLOT, secs: 5 };
    case 'uchiwa':
      return { slot: { x: 0, y: 0.215, r: 0.162 }, secs: 4.8 };
    case 'sticker':
      return { slot: { x: 0, y: 0.06, r: 0.27 }, die: { x: 0, y: 0.06, w: 0.6, h: 0.62 }, secs: 5 };
    case 'bday':
      return { slot: CARD_WINDOW, round: n === '0' ? { x: 0, y: 0.09, r: 0.34 } : { x: 0, y: 0.23, r: 0.27 }, cut: Number(n) < 2 ? { bottom: 0.17, height: 0.83 } : { bottom: 0.22, height: 0.78 }, plate: { y: -0.572, h: 0.235 }, secs: 4.8 };
    case 'anniv':
      return { slot: CARD_WINDOW, round: { x: 0, y: 0.3, r: 0.24 }, cut: { bottom: 0.27, height: 0.73 }, plate: { y: -0.552, h: 0.275 }, secs: 4.8 };
    default:
      return { slot: CARD_WINDOW, cut: { bottom: 0, height: 0.95 }, backOf: kind === 'shop' ? (n === 'noir' ? 'card-2' : n === 'mint' || n === 'lavender' ? 'card-1' : 'card-0') : undefined, secs: 5 };
  }
}

/** 自分で選んだ写真が入る所（切り抜きは使わないので、丸い写真か、枠いっぱいの写真になる） */
export const photoSlot = (id: GoodsArtId): Slot => goodsShape(id).round ?? goodsShape(id).slot;

/** 絵の見えている範囲 [左, 下, 右, 上] を、w×h の枠にいっぱいに入れるときの、長さ1の大きさ（px）と絵の左上の位置 */
export function fitGoods([x0, y0, x1, y1]: readonly number[], w: number, h: number, stand = false): { unit: number; left: number; top: number } {
  const unit = Math.min(w / (x1 - x0), h / (y1 - y0));
  return {
    unit,
    left: w / 2 - ((x0 + x1) / 2 + GOODS_VIEW.w / 2) * unit,
    top: (stand ? h + y0 * unit : h / 2 + ((y0 + y1) / 2) * unit) - (GOODS_VIEW.h / 2) * unit,
  };
}

/** 推し色を塗る所の色。うちわは白い紙に推し色の文字なので、白や黄色のような明るい推し色は濃くして読めるようにする */
export const inkOn = (id: GoodsArtId, bright: boolean) => (!id.startsWith('uchiwa') ? 0 : bright ? -0.5 : -0.1);
