import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { songEngine } from './song-engine';
import type { ThemeSong } from './types';

/** アプリ全体で1つだけのテーマソング再生。消音スイッチ中は鳴らさない。音は保存せず、流しながら読む */
const engine = songEngine(
  (src) => createAudioPlayer(src),
  () => setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }),
);

AppState.addEventListener('change', (st) => {
  if (st === 'background') engine.background();
});

export const playSong = engine.play;
export const autoPlaySong = engine.auto;
export const stopSong = engine.stop;

export function useSongPlaying(s?: ThemeSong): boolean {
  return useSyncExternalStore(engine.subscribe, () => engine.playing(s));
}
