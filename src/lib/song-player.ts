import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';

import type { ThemeSong } from './types';

/** アプリ全体で1つだけのテーマソング再生。消音スイッチ中は鳴らさない */
let player: AudioPlayer | null = null;
let current: string | undefined;
let playing = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
let modeSet = false;

const srcOf = (s?: ThemeSong) => s?.fileUri ?? s?.previewUrl;

export async function playSong(s?: ThemeSong, loop = true) {
  const src = srcOf(s);
  if (!src) return;
  if (!modeSet) {
    modeSet = true;
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }
  if (!player) player = createAudioPlayer(src);
  else if (current !== src) player.replace(src);
  current = src;
  player.loop = loop;
  player.volume = 0.7;
  player.play();
  playing = true;
  emit();
}

export function stopSong() {
  player?.pause();
  playing = false;
  emit();
}

export function useSongPlaying(s?: ThemeSong): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => playing && current === srcOf(s),
  );
}
