import { useEffect, useRef, useState } from 'react';

import { gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { countRedraw, replaceGachaRef } from '@/lib/room-decor';
import { useStore } from '@/lib/store';
import type { Oshi } from '@/lib/types';

import { useGachaFonts } from './hooks';

type Props = {
  /** 部屋を見ている間だけ始める */
  active: boolean;
  list: { uri: string; itemId: string; oshiId: string }[];
  make: (item: GachaItem, oshi?: Oshi) => Promise<string | null>;
  onFail: (uri: string) => void;
};

/**
 * 部屋に飾った景品の画像を、いまの推しの絵に1枚ずつ作り直す。
 * 1枚につき、アプリを開くたびに1回だけ試し、続けて失敗したら試すのをやめる（lib/room-decor.ts の countRedraw）
 */
export function RedrawPrizes({ active, list, make, onFail }: Props) {
  const { data, update } = useStore();
  const [fonts, fontError] = useGachaFonts();
  const ready = active && (fonts || !!fontError);
  const asked = useRef(new Set<string>());
  const busy = useRef(false);
  const [, setDone] = useState(0);
  useEffect(() => {
    if (!ready || busy.current) return;
    const next = list.find((x) => !asked.current.has(x.uri));
    if (!next) return;
    const { uri, itemId, oshiId } = next;
    asked.current.add(uri);
    busy.current = true;
    update((d) => (d.gacha ? { ...d, gacha: { ...d.gacha, art: countRedraw(d.gacha.art, uri) } } : d));
    const item = gachaItemById(itemId);
    const oshi = data.oshis.find((o) => o.id === oshiId);
    (item && oshi ? make(item, oshi) : Promise.resolve(null)).then((made) => {
      busy.current = false;
      if (!made) onFail(uri);
      // もう作ってあった絵が返ったときも、部屋の絵を替える
      else update((d) => (d.home?.room3d ? { ...d, home: { ...d.home, room3d: replaceGachaRef(d.home.room3d, uri, made) } } : d));
      setDone((n) => n + 1);
    });
  });
  return null;
}
