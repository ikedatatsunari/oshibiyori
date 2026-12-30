// 推しグッズの写真を選ぶ・元に戻す・消す。アプリのデータ全体に対する変更をまとめて行う
import { newGachaState } from './gacha/engine.ts';
import type { PhotoUse } from './goods-photo.ts';
import { staleArt } from './room-decor.ts';
import type { AppData } from './types.ts';

/** files: データを書き終えてから消してよいファイル */
type Changed = { data: AppData; files: string[] };

/** 写真が変わったグッズの、マイホーム用に写した絵を作り直す（飾ってある物は次に部屋を開いたとき） */
function redraw(d: AppData, changed: { oshiId: string; itemId: string }[]): Changed {
  const shown = new Set(Object.values(d.home?.room3d?.slots ?? {}).flatMap((v) => (v?.kind === 'gacha' ? [v.ref] : [])));
  const { art, old } = staleArt(d.gacha?.art, changed, shown);
  return { data: art ? { ...d, gacha: { ...d.gacha!, art } } : d, files: old };
}

/** グッズ1つの写真を選ぶ。use が null なら元の写真（推しの写真）に戻す */
export function choosePhoto(d: AppData, oshiId: string, itemId: string, use: PhotoUse | null): Changed {
  const g = d.gacha ?? newGachaState();
  const { [itemId]: before, ...rest } = g.photoUse?.[oshiId] ?? {};
  if (!use && !before) return { data: d, files: [] };
  return redraw({ ...d, gacha: { ...g, photoUse: { ...g.photoUse, [oshiId]: use ? { ...rest, [itemId]: use } : rest } } }, [{ oshiId, itemId }]);
}

/** 取り込んだ写真を消す。使っていたグッズは元の写真に戻る */
export function deletePhotos(d: AppData, ids: string[]): Changed {
  const g = d.gacha;
  const gone = (g?.photos ?? []).filter((p) => ids.includes(p.id));
  if (!g || !gone.length) return { data: d, files: [] };
  const changed: { oshiId: string; itemId: string }[] = [];
  const photoUse = Object.fromEntries(
    Object.entries(g.photoUse ?? {}).map(([oshiId, items]) => [
      oshiId,
      Object.fromEntries(
        Object.entries(items).filter(([itemId, u]) => {
          if (!ids.includes(u.id)) return true;
          changed.push({ oshiId, itemId });
          return false;
        }),
      ),
    ]),
  );
  const r = redraw({ ...d, gacha: { ...g, photos: g.photos!.filter((p) => !ids.includes(p.id)), photoUse } }, changed);
  return { data: r.data, files: [...r.files, ...gone.flatMap((p) => [p.uri, p.small])] };
}
