import { Asset } from 'expo-asset';

import { CHARA, CHARA_IMAGES } from './chara';
import { formatYMD } from './dates';
import { storeCutout, storeOshiPhoto } from './photos';
import type { Anniversary, AppData, Oshi } from './types';

/** 公式キャラ龍青を「最初の推し」として入れたデータ（写真はあとから attachCharaPhoto で付ける） */
export function charaSeed(today: Date): Pick<AppData, 'oshis' | 'anniversaries' | 'home' | 'widgetStyle' | 'starter'> {
  const oshi: Oshi = {
    id: CHARA.id,
    name: CHARA.name,
    colors: CHARA.colors,
    createdAt: today.toISOString(),
    decor: { frame: 'frame-ryusei', effect: 'fx-sparkle' },
  };
  const anniversaries: Anniversary[] = [
    // どちらも追加した日として記録する（記念日ガチャは追加から7日間は開かない。初回起動ですぐ開かないように）
    { id: `${CHARA.id}-bday`, oshiId: CHARA.id, kind: 'birthday', title: '誕生日', date: `2000-${CHARA.birthday}`, repeatYearly: true, noYear: true, dateSetAt: formatYMD(today) },
    { id: `${CHARA.id}-start`, oshiId: CHARA.id, kind: 'oshi-start', title: '推し始めた日', date: formatYMD(today), repeatYearly: true, dateSetAt: formatYMD(today) },
  ];
  return {
    oshis: [oshi],
    anniversaries,
    widgetStyle: 'ryusei',
    // ホームと部屋の飾りつけは lib/starter.ts の見本
    starter: true,
    home: { room: 'room-ryusei', oshiIds: [], props: [] },
  };
}

/** 同梱のアイコン画像を推しの写真として保存する */
export async function attachCharaPhoto(): Promise<Pick<Oshi, 'photoUri' | 'widgetPhotoUri' | 'cutoutUri' | 'widgetCutoutUri'>> {
  const icon = Asset.fromModule(CHARA_IMAGES.ryusei_icon);
  const chibi = Asset.fromModule(CHARA_IMAGES.ryusei_chibi);
  await Promise.all([icon.downloadAsync(), chibi.downloadAsync()]);
  const photo = await storeOshiPhoto(CHARA.id, icon.localUri ?? icon.uri);
  const cut = await storeCutout(CHARA.id, chibi.localUri ?? chibi.uri, chibi.width ?? 600).catch(() => ({}));
  return { ...photo, ...cut };
}
