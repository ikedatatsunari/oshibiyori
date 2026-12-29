import AsyncStorage from '@react-native-async-storage/async-storage';
import { nativeBuildVersion } from 'expo-application';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { freshStart, hidden, missed, opensIn3D, parseStart, shown, type GlStart } from './gl-start';
import { trail } from './trail';
import { useVisible } from './use-visible';

const build = nativeBuildVersion ?? '';

/**
 * 3Dで落ちたあと、開くたびに落ち続けるのを防ぐ見張り（場所ごとに1つ）。
 * 3Dを見せている間だけ「見せている」印を端末に残し、画面を離れる・アプリを裏に回すと消す。
 * アプリごと落ちると印が残るので、次の起動で1回と数える。
 * いつもは3Dから始め、続けて落ちたときだけ、しばらく平面から始める（gl-start.ts）。
 */
export function createGlGuard(place: 'altar' | 'gacha-bag' | 'itabag' | 'room' | 'gacha-open', /** これだけ見せてふつうに離れたら、落ちた回数を0に戻す */ calmMs?: number) {
  // 以前の版の「3Dで落ちた」「平面を選んだ」の記録は引きずらない
  const key = `gl-start-v1-${place}`;
  let rec: GlStart | null = null;
  /** この起動の間に描けなかった理由。もう一度試すまで開かない */
  let failed: string | null = null;
  /** いま開いている3Dが最初のコマを描いたか。描いていれば、見せている間の始まりの時刻 */
  let drawn = false;
  let drawnAt = 0;
  // 前の書き込みが終わってから次を書く（印を消す・付けるの順番が入れ替わらないように）
  let writes: Promise<unknown> = Promise.resolve();
  const put = (next: GlStart) => {
    rec = next;
    writes = writes.then(() => AsyncStorage.setItem(key, JSON.stringify(next))).catch(() => {});
    return writes;
  };
  const load = async () => {
    const raw = await AsyncStorage.getItem(key).catch(() => null);
    if (rec) return rec;
    const next = parseStart(raw, build);
    if (next.misses && raw !== JSON.stringify(next)) trail(`3D ${place} 前は途中で終わった（続けて${next.misses}回）`);
    put(next);
    return next;
  };
  const guard = {
    failed: () => failed,
    /** 3Dを開いてよければ、印を残してから true */
    async begin(): Promise<boolean> {
      const now = rec ?? (await load());
      if (failed !== null || !opensIn3D(now, Date.now())) {
        trail(`3D ${place} 平面から始める（${failed !== null ? '描けなかった' : `続けて${now.misses}回`}）`);
        return false;
      }
      drawn = false;
      guard.show();
      await writes;
      return true;
    },
    /** 見えている */
    show() {
      if (!rec || rec.open !== null || failed !== null) return;
      drawnAt = Date.now();
      put(shown(rec, drawnAt));
    },
    /** ふつうに画面やアプリを離れた。落ちたとは数えない */
    hide() {
      if (!rec || rec.open === null) return;
      put(hidden(rec, drawn ? Date.now() - drawnAt : 0, calmMs));
    },
    /** 最初のコマを描けた */
    ready() {
      drawn = true;
      drawnAt = Date.now();
    },
    /** 描けなかった（アプリは動いている） */
    fail(message: string) {
      if (failed === null && rec) put(missed(rec, Date.now()));
      failed = message.slice(0, 300);
    },
    /** 利用者が3Dを選んだ */
    retry() {
      failed = null;
      rec = freshStart(build);
    },
  };
  return guard;
}
export type GlGuard = ReturnType<typeof createGlGuard>;

/** 3Dを出してよいか。on の間だけ3Dを出す */
export function useGlStart(guard: GlGuard, wanted = true) {
  const visible = useVisible();
  const [checked, setChecked] = useState<{ guard: GlGuard; state: 'on' | 'broken' } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // 場所（guard）が替わった直後は、その場所の記録を読み終えるまで待つ
  const state = checked?.guard === guard ? checked.state : 'checking';
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    guard.begin().then((ok) => {
      if (live) setChecked({ guard, state: ok ? 'on' : 'broken' });
      else guard.hide();
    });
    // 裏に回ると処理がすぐ止まることがあるので、画面の描き直しを待たずに印を消す
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') guard.hide();
    });
    return () => {
      live = false;
      sub.remove();
      guard.hide();
      setChecked(null);
    };
  }, [guard, wanted, attempt]);
  useEffect(() => {
    if (state !== 'on') return;
    if (visible) guard.show();
    else guard.hide();
  }, [guard, state, visible]);
  const fail = useCallback(
    (message: string) => {
      trail(`3Dの失敗 ${message.slice(0, 80)}`);
      guard.fail(message);
      setChecked({ guard, state: 'broken' });
    },
    [guard],
  );
  const retry = useCallback(() => {
    guard.retry();
    setChecked(null);
    setAttempt((n) => n + 1);
  }, [guard]);
  return { state, error: state === 'broken' ? guard.failed() : null, attempt, ready: guard.ready, fail, retry } as const;
}
