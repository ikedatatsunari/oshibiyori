// 日本語フリーフォント（Google Fonts, SIL Open Font License 1.1。アプリ同梱・商用利用可）
// 1つ2〜10MBあるので、使うときに、使うものだけ読み込む（useAppFont）
import { isLoaded, loadAsync } from 'expo-font';
import { useEffect, useState } from 'react';

import { FONTS } from './studio';

export const EXTRA_FONTS = {
  ZenMaruGothic: require('@expo-google-fonts/zen-maru-gothic/700Bold/ZenMaruGothic_700Bold.ttf'),
  MPLUSRounded: require('@expo-google-fonts/m-plus-rounded-1c/800ExtraBold/MPLUSRounded1c_800ExtraBold.ttf'),
  DelaGothicOne: require('@expo-google-fonts/dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf'),
  ReggaeOne: require('@expo-google-fonts/reggae-one/400Regular/ReggaeOne_400Regular.ttf'),
  RocknRollOne: require('@expo-google-fonts/rocknroll-one/400Regular/RocknRollOne_400Regular.ttf'),
  YuseiMagic: require('@expo-google-fonts/yusei-magic/400Regular/YuseiMagic_400Regular.ttf'),
  HachiMaruPop: require('@expo-google-fonts/hachi-maru-pop/400Regular/HachiMaruPop_400Regular.ttf'),
  DotGothic16: require('@expo-google-fonts/dotgothic16/400Regular/DotGothic16_400Regular.ttf'),
  MochiyPopOne: require('@expo-google-fonts/mochiy-pop-one/400Regular/MochiyPopOne_400Regular.ttf'),
  RampartOne: require('@expo-google-fonts/rampart-one/400Regular/RampartOne_400Regular.ttf'),
  // ガチャ「画像づくりコレクション」の景品
  Yomogi: require('@expo-google-fonts/yomogi/400Regular/Yomogi_400Regular.ttf'),
  KiwiMaru: require('@expo-google-fonts/kiwi-maru/500Medium/KiwiMaru_500Medium.ttf'),
  Stick: require('@expo-google-fonts/stick/400Regular/Stick_400Regular.ttf'),
  ZenKurenaido: require('@expo-google-fonts/zen-kurenaido/400Regular/ZenKurenaido_400Regular.ttf'),
  PottaOne: require('@expo-google-fonts/potta-one/400Regular/PottaOne_400Regular.ttf'),
  KaiseiDecol: require('@expo-google-fonts/kaisei-decol/700Bold/KaiseiDecol_700Bold.ttf'),
  NewTegomin: require('@expo-google-fonts/new-tegomin/400Regular/NewTegomin_400Regular.ttf'),
  YujiBoku: require('@expo-google-fonts/yuji-boku/400Regular/YujiBoku_400Regular.ttf'),
  WDXLLubrifont: require('@expo-google-fonts/wdxl-lubrifont-jp-n/400Regular/WDXLLubrifontJPN_400Regular.ttf'),
  KaiseiTokumin: require('@expo-google-fonts/kaisei-tokumin/800ExtraBold/KaiseiTokumin_800ExtraBold.ttf'),
};

/**
 * 選んだフォント（FONTS の id）を読み込む。使えるようになったら、その id を返す（それまでは前の書体のまま待たず標準を返す）。
 * iOS に入っているフォントは読み込みがいらない
 */
export function useAppFont(id: string | undefined): string {
  const family = FONTS.find((f) => f.id === id)?.family;
  const src = family && family in EXTRA_FONTS ? EXTRA_FONTS[family as keyof typeof EXTRA_FONTS] : undefined;
  const [, bump] = useState(0);
  useEffect(() => {
    if (!family || !src || isLoaded(family)) return;
    let alive = true;
    loadAsync({ [family]: src })
      .then(() => alive && bump((n) => n + 1))
      .catch(() => {}); // 読めなければ標準のまま
    return () => {
      alive = false;
    };
  }, [family, src]);
  return id && family && (!src || isLoaded(family)) ? id : 'default';
}
