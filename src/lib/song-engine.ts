// テーマソングの流し方。音を出す部品（expo-audio）は外から受け取り、ここでは「いつ・何回流すか」だけを決める
import { isPreview, songSrc } from './songs.ts';
import type { ThemeSong } from './types.ts';

/** expo-audio の AudioPlayer のうち、ここで使う分 */
export type SongAudio = {
  loop: boolean;
  volume: number;
  play(): void;
  pause(): void;
  remove(): void;
  replace(src: string): void;
  seekTo(seconds: number): Promise<void>;
  addListener(event: 'playbackStatusUpdate', f: (s: { didJustFinish: boolean; error?: unknown }) => void): unknown;
};

/** アプリ全体で1つだけの再生 */
export function songEngine(create: (src: string) => SongAudio, prepare: () => Promise<void>) {
  let player: SongAudio | null = null;
  let current: string | undefined;
  let playing = false;
  let ended = false;
  let turn = 0;
  let wanted: ThemeSong | undefined;
  let ready: Promise<void> | undefined;
  const subs = new Set<() => void>();
  const set = (on: boolean) => {
    playing = on;
    subs.forEach((f) => f());
  };

  /** ▶を押したとき。Appleの試聴はいつも1回で止まる。自分の音声は、once でなければくり返す */
  async function play(s?: ThemeSong, once = false) {
    const src = songSrc(s);
    if (!src) return;
    const me = ++turn;
    wanted = s;
    await (ready ??= prepare().catch(() => {}));
    if (me !== turn) return;
    const loop = !once && !isPreview(s);
    if (!player) {
      player = create(src);
      player.addListener('playbackStatusUpdate', (st) => {
        if (!playing || !(st.didJustFinish || st.error)) return;
        ended = true;
        set(false);
      });
    } else if (current !== src) {
      // 前の曲が流れたまま替えると、くり返しの設定も引きつぐ。先に止めて、設定を直してから替える
      player.pause();
      player.loop = loop;
      player.replace(src);
    } else if (ended) {
      await player.seekTo(0);
      if (me !== turn) return;
    }
    current = src;
    ended = false;
    player.loop = loop;
    player.volume = 0.7;
    player.play();
    set(true);
  }

  return {
    play,
    /** 画面を開いただけで流す。自分で取り込んだ曲だけ（Appleの試聴は、▶を押したときにしか流せない） */
    auto: async (s?: ThemeSong) => {
      if (s?.fileUri) await play(s);
    },
    stop() {
      turn++;
      player?.pause();
      set(false);
    },
    /**
     * アプリが裏に回ったとき。Appleの試聴はここで終わりにする。
     * expo-audio は、止めても戻ったときに自分で続きを流すので、部品ごと手放す。自分の音声は expo-audio に任せる（戻ると続きから）
     */
    background() {
      if (!isPreview(wanted)) return;
      turn++;
      player?.pause();
      player?.remove();
      player = null;
      if (playing) set(false);
    },
    playing: (s?: ThemeSong) => playing && current === songSrc(s),
    subscribe(f: () => void) {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
}
