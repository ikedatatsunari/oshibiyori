// 動作の記録（固まったときに、どこで止まったかを調べる手がかり）。
// 端末の中だけに残し、自動では送らない。入れるのは画面の種類と時刻だけで、名前・日付・写真などの中身は入れない。
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { addTrail, errorText, isStageScreen, joinTrail, startText, TAP, trailLine } from './trail-lines';
import { readTrail, writeTrail } from './trail-store';

/** タップと処理の止まりは、起動してからこの間と、3Dのある画面にいる間だけ記録する */
const WATCH_MS = 3 * 60 * 1000;
const TICK_MS = 500;
const STALL_MS = 1500;
const started = Date.now();
let onStage = false;
const watching = () => onStage || Date.now() - started <= WATCH_MS;

let lines = joinTrail(readTrail(), [trailLine(new Date(), startText(nativeApplicationVersion ?? '', nativeBuildVersion))]);
writeTrail(lines.join('\n'));

/** 1行残す。端末に書き終えてから戻るので、この直後に落ちても残る */
export function trail(what: string) {
  lines = addTrail(lines, trailLine(new Date(), what));
  writeTrail(lines.join('\n'));
}

// 受け止められなかった JavaScript の例外（iPhone ではこのあとアプリが落ちる）
type Handler = (error: unknown, isFatal?: boolean) => void;
const errors = (globalThis as { ErrorUtils?: { getGlobalHandler(): Handler; setGlobalHandler(h: Handler): void } }).ErrorUtils;
if (errors) {
  const next = errors.getGlobalHandler();
  errors.setGlobalHandler((error, isFatal) => {
    trail(`例外 ${errorText(error)}`);
    next(error, isFatal);
  });
}

export const trailText = () => lines.join('\n');

let lastTap = 0;
/** 画面に触れたことが届いているか（場所は記録しない）。続けて触れたときは2秒に1回だけ残す */
export function trailTap() {
  const now = Date.now();
  if (!watching() || now - lastTap < 2000) return;
  lastTap = now;
  trail(TAP);
}

/** 画面の移動・アプリの出入り・処理の止まりを記録する。ルートに1つだけ置く */
export function useTrail() {
  const screen = useSegments().join('/');
  const stage = isStageScreen(screen);
  useEffect(() => trail(`画面 ${screen || '(tabs)'}`), [screen]);
  useEffect(() => {
    onStage = stage;
    let last = Date.now();
    const sub = AppState.addEventListener('change', (s) => {
      last = Date.now();
      trail(`アプリ ${s}`);
    });
    // ブラウザ版にはメモリ警告がなく、何も返らない
    const low: { remove(): void } | undefined = AppState.addEventListener('memoryWarning', () => trail('メモリ警告'));
    const timer = setInterval(() => {
      const now = Date.now();
      const late = now - last - TICK_MS;
      last = now;
      if (late > STALL_MS && AppState.currentState === 'active') trail(`処理が${(late / 1000).toFixed(1)}秒止まった`);
      if (!watching()) clearInterval(timer);
    }, TICK_MS);
    return () => {
      sub.remove();
      low?.remove();
      clearInterval(timer);
    };
  }, [stage]);
}
