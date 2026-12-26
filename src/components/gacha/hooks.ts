import { useFonts } from 'expo-font';

import { EXTRA_FONTS } from '@/lib/fonts';
import { newGachaState } from '@/lib/gacha/engine';
import { useStore } from '@/lib/store';
import type { Oshi } from '@/lib/types';

import type { GachaOshi } from './items';

/** アイテムの手書き文字・うちわ文字のフォント */
export function useGachaFonts() {
  return useFonts({ HachiMaruPop: EXTRA_FONTS.HachiMaruPop, MochiyPopOne: EXTRA_FONTS.MochiyPopOne, YuseiMagic: EXTRA_FONTS.YuseiMagic });
}

/** ガチャで使う推し（ホームの主役） */
export function useGachaOshi(): GachaOshi | undefined {
  const { data } = useStore();
  return data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
}

/**
 * ガチャ・図鑑・交換所・祭壇で選んでいる推し（どの推しのグッズにするか）。
 * どの画面で選んでも同じ推しになる。選んだ推しが消えていればホームの推し
 */
export function useGachaPick(): [Oshi | undefined, (id: string) => void] {
  const { data, update } = useStore();
  const pick = data.oshis.find((o) => o.id === data.gacha?.oshiPick) ?? data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const set = (id: string) => update((d) => ({ ...d, gacha: { ...(d.gacha ?? newGachaState()), oshiPick: id } }));
  return [pick, set];
}
