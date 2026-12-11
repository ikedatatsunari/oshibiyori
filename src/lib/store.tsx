import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { withMilestones } from './dates';
import { rescheduleNotifications } from './notifications';
import { deleteFileQuietly } from './photos';
import type { Anniversary, AppData, Oshi } from './types';
import { syncWidget } from './widget-sync';

const KEY = 'oshi-app/data/v1';
const EMPTY: AppData = { version: 1, oshis: [], anniversaries: [] };

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

type Store = {
  ready: boolean;
  data: AppData;
  /** 登録した記念日＋自動のキリ番 */
  all: Anniversary[];
  saveOshi: (o: Oshi) => void;
  deleteOshi: (id: string) => void;
  saveAnniversary: (a: Anniversary) => void;
  deleteAnniversary: (id: string) => void;
  setWidgetOshi: (id: string | undefined) => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) setData({ ...EMPTY, ...JSON.parse(raw) });
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  // 変更のたびに保存し、通知とウィジェットを作り直す
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
    rescheduleNotifications(data).catch(() => {});
    try {
      syncWidget(data);
    } catch {
      // ウィジェット未対応環境（Expo Go 等）
    }
  }, [data]);

  const saveOshi = useCallback((o: Oshi) => {
    setData((d) => {
      const exists = d.oshis.some((x) => x.id === o.id);
      return { ...d, oshis: exists ? d.oshis.map((x) => (x.id === o.id ? o : x)) : [...d.oshis, o] };
    });
  }, []);

  const deleteOshi = useCallback((id: string) => {
    setData((d) => {
      const target = d.oshis.find((x) => x.id === id);
      deleteFileQuietly(target?.photoUri);
      deleteFileQuietly(target?.widgetPhotoUri);
      return {
        ...d,
        oshis: d.oshis.filter((x) => x.id !== id),
        anniversaries: d.anniversaries.filter((a) => a.oshiId !== id),
        widgetOshiId: d.widgetOshiId === id ? undefined : d.widgetOshiId,
      };
    });
  }, []);

  const saveAnniversary = useCallback((a: Anniversary) => {
    setData((d) => {
      const exists = d.anniversaries.some((x) => x.id === a.id);
      return {
        ...d,
        anniversaries: exists ? d.anniversaries.map((x) => (x.id === a.id ? a : x)) : [...d.anniversaries, a],
      };
    });
  }, []);

  const deleteAnniversary = useCallback((id: string) => {
    setData((d) => ({ ...d, anniversaries: d.anniversaries.filter((a) => a.id !== id) }));
  }, []);

  const setWidgetOshi = useCallback((id: string | undefined) => {
    setData((d) => ({ ...d, widgetOshiId: id }));
  }, []);

  const all = useMemo(() => withMilestones(data.anniversaries), [data.anniversaries]);
  const value = useMemo(
    () => ({ ready, data, all, saveOshi, deleteOshi, saveAnniversary, deleteAnniversary, setWidgetOshi }),
    [ready, data, all, saveOshi, deleteOshi, saveAnniversary, deleteAnniversary, setWidgetOshi],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider missing');
  return v;
}

export function useOshi(id: string | undefined): Oshi | undefined {
  const { data } = useStore();
  return data.oshis.find((o) => o.id === id);
}
