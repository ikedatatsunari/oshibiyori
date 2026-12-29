// マイ祭壇・痛バの画面に出すものを、選んでいる推しからまとめて決める。
// 2Dの絵と3Dの絵は必ずこの結果だけを見るので、同じ祭壇・同じ缶バッジが出る。
import { ALL_ITEMS, gachaItemById, type GachaItem } from './catalog.ts';
import { altarBgFor, altarFor, bagBadges, ownedFor, type GachaState } from './engine.ts';

export type AltarView = {
  /** 祭壇の9枠（上の段の左から） */
  ids: (string | null)[];
  /** 祭壇の背景の id */
  bg: string;
  /** 痛バに並べる缶バッジ（ダブりも1つずつ） */
  badges: GachaItem[];
  /** 飾るアイテムを選ぶときの、持っている数 */
  owned: Record<string, number>;
};

export function altarView(s: GachaState, oshiId: string, items: GachaItem[] = ALL_ITEMS): AltarView {
  return {
    ids: altarFor(s, oshiId),
    bg: altarBgFor(s, oshiId),
    badges: bagBadges(s, items, oshiId),
    owned: ownedFor(s, oshiId),
  };
}

/** 2Dの絵を写して3Dに貼るアイテムの種類 */
const FACE_TYPES: readonly string[] = ['bday', 'frame'];
/** 名前のサインが入るチェキも、2Dと同じ文字を見せるために写す */
const hasFace = (item: GachaItem | undefined) => !!item && (FACE_TYPES.includes(item.type) || item.style === 'sign');

/**
 * 3Dのカード面に貼る絵（2Dのカードを画像にしたもの）を写し直すかどうかの目印。
 * 対象は誕生日・記念日カードとトレカ、サイン風チェキ（2Dで当てたカードと同じ絵を祭壇に立てる）。
 * 飾っているカードの種類・推しの写真・切り抜き・名前・推し色・誕生日が同じなら同じ文字列になり、写し直さない。
 */
export function bdayCaptureKey(oshi: { id: string; name: string; colors: string[]; photoUri?: string; cutoutUri?: string } | undefined, birthday: string | undefined, ids: (string | null)[]): string {
  const cards = [...new Set(ids.filter((id): id is string => !!id && hasFace(gachaItemById(id))))].sort();
  if (!cards.length) return '';
  return JSON.stringify([cards, oshi?.id ?? '', oshi?.name ?? '', oshi?.colors?.[0] ?? '', oshi?.photoUri ?? '', oshi?.cutoutUri ?? '', birthday ?? '']);
}

/** 目印から、写す誕生日カードの id を取り出す */
export function bdayIdsOfKey(key: string): string[] {
  if (!key) return [];
  try {
    const v = JSON.parse(key) as [string[]];
    return Array.isArray(v[0]) ? v[0] : [];
  } catch {
    return [];
  }
}
