// この画面を見ている間だけステータスバー（時計・電池）の色を変える。画面を離れると全体の設定（黒）に戻る
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';

export function FocusStatusBar({ light }: { light: boolean }) {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused ? <StatusBar style={light ? 'light' : 'dark'} /> : null;
}
