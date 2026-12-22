// マイ祭壇・痛バの画面に出すものを、選んでいる推しからまとめて決める。
// 2Dの絵と3Dの絵は必ずこの結果だけを見るので、同じ祭壇・同じ缶バッジが出る。
import { ALL_ITEMS, type GachaItem } from './catalog.ts';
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
