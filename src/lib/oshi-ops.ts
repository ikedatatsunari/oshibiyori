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
      // 案内で登録した推しなら、案内の下書きも消す（消えた写真を指したままにしない）
      tutorial: d.tutorial?.draft?.oshiId === id ? { ...d.tutorial, draft: undefined } : d.tutorial,
      gacha: d.gacha?.oshiPick === id ? { ...d.gacha, oshiPick: undefined } : d.gacha,
    },
  };
}

/** 推しを消したあと見られなくなるもの（データは残す）。消す前の確認に出す */
export function hiddenOnRemove(d: AppData, id: string): { gacha: number; stories: number } {
  const owned = d.gacha?.oshiOwned?.[id] ?? {};
  return {
    gacha: Object.values(owned).reduce((a, n) => a + n, 0),
    stories: (d.stories ?? []).filter((c) => c.oshiId === id).length,
  };
}

/** 推しを消す前の確認の文 */
export function removeOshiMessage(d: AppData, id: string): string {
  const { gacha, stories } = hiddenOnRemove(d, id);
  const parts = [gacha ? `ガチャのグッズ${gacha}個` : '', stories ? `ストーリー${stories}話` : ''].filter(Boolean);
  const hidden = parts.length ? `\n${parts.join('と')}は見られなくなります（データは端末に残ります）。` : '';
  return `登録した記念日も一緒に削除されます。${hidden}`;
}
