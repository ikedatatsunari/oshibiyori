// ガチャの音。消音スイッチ中は鳴らない。音が出せなくても、演出は最後まで続ける
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import type { GachaRarity } from '@/lib/gacha/catalog';
import type { Cue } from '@/lib/gacha/open-show';

const SFX = {
  reveal: require('../../../assets/gacha/reveal.wav'),
  flip: require('../../../assets/gacha/flip.wav'),
  // 3Dの開封で、めくった時に鳴らす物
  'open-turn': require('../../../assets/gacha/open-turn.wav'),
  'open-shine': require('../../../assets/gacha/open-shine.wav'),
  'open-sweep': require('../../../assets/gacha/open-sweep.wav'),
  // 手前に大きく出たカードの溜め（2枚目からは短い方）と、金から虹に変わる音
  'open-tease': require('../../../assets/gacha/open-tease.wav'),
  'open-tease-brisk': require('../../../assets/gacha/open-tease-brisk.wav'),
  'open-rise': require('../../../assets/gacha/open-rise.wav'),
};
export type SfxName = keyof typeof SFX;

/** 3Dの開封の始まりから終わりまでを、時間割どおりに1本にした曲（scripts/gen-gacha-open-sound.py） */
const SONGS = {
  'one-0': require('../../../assets/gacha/open-one-0.wav'),
  'one-1': require('../../../assets/gacha/open-one-1.wav'),
  'one-2': require('../../../assets/gacha/open-one-2.wav'),
  'one-3': require('../../../assets/gacha/open-one-3.wav'),
  'ten-2': require('../../../assets/gacha/open-ten-2.wav'),
  'ten-3': require('../../../assets/gacha/open-ten-3.wav'),
};
export type SongName = keyof typeof SONGS;
/** 引いた物に合う曲。10回は必ずSSR以上が入るので2つだけ */
export const songOf = (best: GachaRarity, many: boolean): SongName | null => (!many ? `one-${best}` : best === 3 ? 'ten-3' : best === 2 ? 'ten-2' : null);

/** 続けて鳴らす音は、前の音の途中を切らないよう、何人かで順番に鳴らす */
const VOICES: Partial<Record<SfxName, number>> = { flip: 3, 'open-turn': 3, 'open-shine': 2, reveal: 2 };
/** 鳴っている位置の知らせは使わないので、ほとんど届かないようにする */
const QUIET = { updateInterval: 60_000 };
/** 頭に戻すまでの長さ（いちばん長い効果音に合わせる） */
const REST_MS = 2300;

type Voice = { p: AudioPlayer; /** 鳴らし始めた時刻。頭に戻って待っているときは 0 */ at: number; timer?: ReturnType<typeof setTimeout> };
const voices: Partial<Record<SfxName, Voice[]>> = {};
const voicesOf = (name: SfxName) => (voices[name] ??= Array.from({ length: VOICES[name] ?? 1 }, () => ({ p: createAudioPlayer(SFX[name], QUIET), at: 0 }) satisfies Voice as Voice));

const rewind = (v: Voice) => {
  clearTimeout(v.timer);
  v.at = 0;
  v.p.pause();
  v.p.seekTo(0, 0, 0).catch(() => {});
};

/**
 * 効果音。頭に戻って待っている物を鳴らすので、押してから鳴るまでが短い。
 * （鳴らす時に頭へ戻すと、iPhone では戻し終わるまで音が出ない）
 */
export function sfx(name: SfxName, volume = 0.8) {
  try {
    const all = voicesOf(name);
    const v = all.reduce((a, b) => (b.at < a.at ? b : a));
    if (v.at) rewind(v);
    v.at = Date.now();
    v.p.volume = volume;
    v.p.play();
    v.timer = setTimeout(() => {
      try {
        rewind(v);
      } catch {
        // 次に鳴らす時にまた戻す
      }
    }, REST_MS);
  } catch {
    // 音が出せなくても演出は続ける
  }
}

/** 鳴らす前に用意しておく（鳴らす瞬間に読み込むと、音が遅れて絵も一瞬止まる） */
export function warmSfx(names: SfxName[]) {
  for (const n of names) {
    try {
      voicesOf(n);
    } catch {
      // 音が出せなくても演出は続ける
    }
  }
}

/** 音を小さくしながら止める（ぷつっと切らない） */
function fade(p: AudioPlayer, then: () => void) {
  const from = p.volume;
  let left = 6;
  const step = () => {
    try {
      left -= 1;
      p.volume = (from * left) / 6;
      if (left > 0) setTimeout(step, 24);
      else then();
    } catch {
      // もう片付いている
    }
  };
  step();
}

export type Song = {
  start: () => void;
  /** いま聞こえている所の時刻。鳴っていなければ null */
  heard: () => number | null;
  /** 飛ばした */
  fade: () => void;
  close: () => void;
};

/** 開封1回分の曲。出ている間は音の出口を開けたままにする（閉じると、次の音の出だしが遅れる） */
export function openSong(name: SongName | null): Song {
  let p: AudioPlayer | null = null;
  try {
    if (name) p = createAudioPlayer(SONGS[name], { ...QUIET, keepAudioSessionActive: true });
  } catch {
    // 音なしで進める
  }
  const safe = <T,>(f: (p: AudioPlayer) => T): T | null => {
    try {
      return p && f(p);
    } catch {
      return null;
    }
  };
  return {
    start: () => void safe((x) => x.play()),
    heard: () => safe((x) => (x.playing && x.currentTime > 0 ? x.currentTime : null)),
    fade: () => void safe((x) => fade(x, () => x.pause())),
    close: () => {
      safe((x) => {
        x.pause();
        x.remove();
      });
      p = null;
    },
  };
}

/** 手ごたえ（振動） */
export function touch(kind: NonNullable<Cue['touch']>) {
  const h =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync({ light: Haptics.ImpactFeedbackStyle.Light, medium: Haptics.ImpactFeedbackStyle.Medium, heavy: Haptics.ImpactFeedbackStyle.Heavy }[kind]);
  h.catch(() => {});
}
