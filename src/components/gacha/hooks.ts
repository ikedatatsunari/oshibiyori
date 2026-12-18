import { useFonts } from 'expo-font';

import { EXTRA_FONTS } from '@/lib/fonts';
import { useStore } from '@/lib/store';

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
