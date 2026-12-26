import { useEffect, useRef } from 'react';

import { gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { useStore } from '@/lib/store';
import type { Oshi } from '@/lib/types';

import { useGachaFonts } from './hooks';

/** 部屋に飾った景品の画像を、いまの推しの絵に作り直す（usePrizeArt の make が、部屋の画像も差し替える） */
export function RedrawPrizes({ list, make, onFail }: { list: { uri: string; itemId: string; oshiId: string }[]; make: (item: GachaItem, oshi?: Oshi) => Promise<string | null>; onFail: (uri: string) => void }) {
  const { data } = useStore();
  const [fonts, fontError] = useGachaFonts();
  const ready = fonts || !!fontError;
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    for (const { uri, itemId, oshiId } of list) {
      if (asked.current.has(uri)) continue;
      asked.current.add(uri);
      const item = gachaItemById(itemId);
      const oshi = data.oshis.find((o) => o.id === oshiId);
      if (!item || !oshi) onFail(uri);
      else make(item, oshi).then((made) => (made ? undefined : onFail(uri)));
    }
  }, [ready, list, data.oshis, make, onFail]);
  return null;
}
