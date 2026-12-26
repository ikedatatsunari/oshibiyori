import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** 画面が見えているか（この画面を開いていて、アプリが前にある） */
export function useVisible() {
  const focused = useIsFocused();
  const [fg, setFg] = useState(AppState.currentState === 'active' || AppState.currentState == null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setFg(st === 'active'));
    return () => sub.remove();
  }, []);
  return focused && fg;
}
