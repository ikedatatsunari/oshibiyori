import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeBuildVersion } from 'expo-application';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { opensIn3D, parseStart, type GlStart } from './gl-start';
import { trail } from './trail';

/** 最初のコマを描いてからこの間、落ちずに動けば「落ち着いた」とみなす（写した画像が後から3Dに入るのを待つ） */
const CALM_MS = 8000;
const build = nativeBuildVersion ?? '';

/**
 * 3Dで落ちたあと、開くたびに落ち続けるのを防ぐ見張り。
 * 3Dを出す直前に回数を足して保存し、落ち着いたら 0 に戻す。アプリごと落ちると足したまま残る。
 * いつもは3Dから始め、続けて落ちたときだけ、しばらく平面から始める（gl-start.ts）。
 */
export function createGlGuard(place: string) {
  // 以前の版の「3Dで落ちた」「平面を選んだ」の記録は引きずらない
  const key = `gl-start-v1-${place}`;
  let rec: GlStart | null = null;
  /** この起動の間に描けなかった理由。もう一度試すまで開かない */
  let failed: string | null = null;
  let before: number | null = null;
  const put = (next: GlStart) => {
    rec = next;
    return AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  };
  return {
    failed: () => failed,
    /** 3Dを開いてよければ、回数を足してから true */
    async begin(): Promise<boolean> {
      rec ??= parseStart(await AsyncStorage.getItem(key).catch(() => null), build);
      if (failed !== null || !opensIn3D(rec, Date.now())) {
        trail(`3D ${place} 平面から始める（${failed !== null ? '描けなかった' : `続けて${rec.misses}回`}）`);
        return false;
      }
      before ??= rec.misses;
      await put({ build, misses: before + 1, at: Date.now() });
      return true;
    },
    /** 落ち着いた */
    calm() {
      if (before === null || failed !== null) return;
      before = null;
      put({ build, misses: 0, at: 0 });
    },
    /** 落ち着く前に、ふつうに画面やアプリを離れた。落ちたとは数えない */
    leave() {
      if (before === null || !rec || failed !== null) return;
      put({ ...rec, misses: before });
      before = null;
    },
    /** 描けなかった（アプリは動いている） */
    fail(message: string) {
      failed = message.slice(0, 300);
      before = null;
    },
    /** 利用者が3Dを選んだ */
    retry() {
      failed = null;
      before = null;
      rec = { build, misses: 0, at: 0 };
    },
  };
}
export type GlGuard = ReturnType<typeof createGlGuard>;

/** 3Dを出してよいか。on の間だけ3Dを出す */
export function useGlStart(guard: GlGuard, wanted = true) {
  const [state, setState] = useState<'checking' | 'on' | 'broken'>('checking');
  const [error, setError] = useState<string | null>(guard.failed);
  const [attempt, setAttempt] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    guard.begin().then((ok) => {
      if (live) setState(ok ? 'on' : 'broken');
      else guard.leave();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') guard.leave();
    });
    return () => {
      live = false;
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
      guard.leave();
      setState('checking');
    };
  }, [guard, wanted, attempt]);
  /** 最初のコマを描けた */
  const ready = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(guard.calm, CALM_MS);
  }, [guard]);
  const fail = useCallback(
    (message: string) => {
      trail(`3Dの失敗 ${message.slice(0, 80)}`);
      guard.fail(message);
      setError(message);
      setState('broken');
    },
    [guard],
  );
  const retry = useCallback(() => {
    guard.retry();
    setError(null);
    setState('checking');
    setAttempt((n) => n + 1);
  }, [guard]);
  return { state, error, attempt, ready, fail, retry };
}
