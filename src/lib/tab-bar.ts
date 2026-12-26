// 下のタブを隠すかどうか（模様替えのように、画面いっぱいを使う間だけ隠す）
import { useEffect, useSyncExternalStore } from 'react';

let hidden = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  if (hidden === v) return;
  hidden = v;
  subs.forEach((f) => f());
};

export function useTabBarHidden(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => hidden,
    () => hidden,
  );
}

/** when の間だけタブを隠す。画面を離れたら必ず元に戻す */
export function useHideTabBar(when: boolean) {
  useEffect(() => {
    if (!when) return;
    set(true);
    return () => set(false);
  }, [when]);
}
