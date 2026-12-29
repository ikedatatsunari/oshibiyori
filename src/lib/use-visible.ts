import { useIsFocused } from 'expo-router';
import { createContext, use, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 画面（ルート）の外に重ねて出す物の中で使う。見えているかを、置いた側が渡す */
const Outside = createContext<boolean | null>(null);
export const OutsideScreen = Outside.Provider;

/** 画面が見えているか（この画面を開いていて、アプリが前にある） */
export function useVisible() {
  const outside = use(Outside);
  // 画面の外では useIsFocused が使えない。重ねた物の中か外かは、置いた後で変わらない
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const focused = outside ?? useIsFocused();
  const [fg, setFg] = useState(AppState.currentState === 'active' || AppState.currentState == null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setFg(st === 'active'));
    return () => sub.remove();
  }, []);
  return focused && fg;
}
