// 動作の記録（固まったときに、どこで止まったかを調べる手がかり）。
// 端末の中だけに残し、自動では送らない。入れるのは画面の種類と時刻だけで、名前・日付・写真などの中身は入れない。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { addTrail, isStageScreen, joinTrail, START, TAP, trailLine } from './trail-lines';

const KEY = 'trail-v1';
/** タップと処理の止まりは、起動してからこの間と、3Dのある画面にいる間だけ記録する */
const WATCH_MS = 3 * 60 * 1000;
const TICK_MS = 500;
const STALL_MS = 1500;
const started = Date.now();
let onStage = false;
const watching = () => onStage || Date.now() - started <= WATCH_MS;

let lines: string[] = [trailLine(new Date(), START)];
let loaded = false;
const save = () => {
  if (loaded) AsyncStorage.setItem(KEY, lines.join('\n')).catch(() => {});
};
AsyncStorage.getItem(KEY)
  .catch(() => null)
  .then((before) => {
    lines = joinTrail(before, lines);
    loaded = true;
    save();
  });

export function trail(what: string) {
  lines = addTrail(lines, trailLine(new Date(), what));
  save();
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
    const timer = setInterval(() => {
      const now = Date.now();
      const late = now - last - TICK_MS;
      last = now;
      if (late > STALL_MS && AppState.currentState === 'active') trail(`処理が${(late / 1000).toFixed(1)}秒止まった`);
      if (!watching()) clearInterval(timer);
    }, TICK_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [stage]);
}
