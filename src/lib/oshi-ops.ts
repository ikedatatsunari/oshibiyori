import type { AppData } from './types';

/**
 * 推しを1人消したあとのデータと、消してよいその推しのファイル。
 * ほかのデータに残るその推しのIDは外す（消えた推しに紐づいたまま新しい記録が作られないように）。
 * ストーリーとガチャの景品は残す（消すかどうかはまだ決めていない）。
 */
export function removeOshi(d: AppData, id: string): { data: AppData; files: string[] } {
  const target = d.oshis.find((x) => x.id === id);
  if (!target) return { data: d, files: [] };
  const files = [target.photoUri, target.widgetPhotoUri, target.cutoutUri, target.widgetCutoutUri, target.heroUri, target.song?.fileUri].filter(
    (u): u is string => !!u,
  );
  const drop = (ids: string[]) => ids.filter((o) => o !== id);
  return {
    files,
    data: {
      ...d,
      oshis: d.oshis.filter((x) => x.id !== id).map((x) => (x.memberIds?.includes(id) ? { ...x, memberIds: drop(x.memberIds) } : x)),
      anniversaries: d.anniversaries.filter((a) => a.oshiId !== id),
      logs: d.logs?.map((l) => (l.oshiIds.includes(id) ? { ...l, oshiIds: drop(l.oshiIds) } : l)),
      goods: d.goods?.map((g) => (g.oshiIds.includes(id) ? { ...g, oshiIds: drop(g.oshiIds) } : g)),
      lives: d.lives?.map((l) => (l.oshiIds.includes(id) ? { ...l, oshiIds: drop(l.oshiIds) } : l)),
      todos: d.todos?.map((t) => (t.oshiId === id ? { ...t, oshiId: undefined } : t)),
      home: d.home ? { ...d.home, oshiIds: drop(d.home.oshiIds) } : d.home,
      widgetOshiId: d.widgetOshiId === id ? undefined : d.widgetOshiId,
      homeOshiId: d.homeOshiId === id ? undefined : d.homeOshiId,
      gacha: d.gacha?.oshiPick === id ? { ...d.gacha, oshiPick: undefined } : d.gacha,
    },
  };
}
