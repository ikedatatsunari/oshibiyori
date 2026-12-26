import * as LocalAuthentication from 'expo-local-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

import { ItemImg } from './decor';

// 設定画面でロックをオンにした直後は、もう一度聞かない
const unlockedListeners = new Set<() => void>();

/** 設定でロックをオンにしたとき、アプリを開くたびに Face ID（またはパスコード）で解除する */
export function AppLock() {
  const { ready, data } = useStore();
  const on = ready && !!data.lock;
  const [locked, setLocked] = useState(true);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: '推し日和を開く', cancelLabel: 'キャンセル', fallbackLabel: 'パスコードを使う' });
      if (r.success) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    const fn = () => setLocked(false);
    unlockedListeners.add(fn);
    return () => {
      unlockedListeners.delete(fn);
    };
  }, []);

  // 起動時と、バックグラウンドから戻ったときにロック
  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') setLocked(true);
      // 開いているときに戻ってきた（Face ID の画面が閉じたときなど）なら聞き直さない
      if (s === 'active' && locked) unlock();
    });
    return () => sub.remove();
  }, [on, locked, unlock]);

  useEffect(() => {
    // バックグラウンドに入ったときは聞かない（戻ってきたときに聞く）
    if (on && locked && AppState.currentState === 'active') unlock();
  }, [on, locked, unlock]);

  if (!on || !locked) return null;
  const cover = (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000 }}>
      <LinearGradient colors={['#FFD6E8', '#E3D9FF']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <ItemImg name="heart_with_ribbon" size={96} />
        <Text style={{ color: T.text, fontSize: 20, fontWeight: '900' }}>推し日和はロック中です</Text>
        <Pressable accessibilityRole="button" onPress={unlock} style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 28, paddingVertical: 14 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Face ID / パスコードで開く</Text>
        </Pressable>
      </LinearGradient>
    </View>
  );
  // iOS ではモーダルで開いた画面（ストーリーの編集など）の上にも出す
  return Platform.OS === 'ios' ? <FullWindowOverlay>{cover}</FullWindowOverlay> : cover;
}

/** ロックをオンにする前に、この端末で使えるか確認して一度認証する */
export async function confirmLockOn(): Promise<boolean | 'unavailable'> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return 'unavailable';
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'ロックをオンにする', cancelLabel: 'キャンセル' });
  if (r.success) unlockedListeners.forEach((fn) => fn());
  return r.success;
}
