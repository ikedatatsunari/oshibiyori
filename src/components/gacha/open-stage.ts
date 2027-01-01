// 3Dの開封演出の画面で共通に使う、始めるきっかけ・カードの絵の写し取り・音
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, PixelRatio, Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { openTooSlow } from '@/components/gacha3d/open3d';
import type { Hit } from '@/lib/gacha/open-ten';
import type { StillLoads } from '@/lib/item3d';
import { deleteFileQuietly } from '@/lib/photos';

import { nextFrame, preload } from './capture';
import type { GachaOshi } from './items';
import { openSong, sfx, warmSfx, type SfxName, type SongName } from './sound';

const SOUND: Record<Hit['sound'], SfxName> = { turn: 'open-turn', shine: 'open-shine', sweep: 'open-sweep', tease: 'open-tease', brisk: 'open-tease-brisk', rise: 'open-rise' };

/** 3Dの最初のコマが、この時間で出なければ平面にする（待たせない） */
const START_LIMIT = Platform.OS === 'web' ? 20_000 : 2200;
/** 絵の用意（写す・3Dに渡す）が終わるのを、最初のコマからこれだけ待つ。間に合わなくても始める（続けて引くと、写すのに0.8秒ほどかかることがある） */
const ART_LIMIT = Platform.OS === 'web' ? 20_000 : 1800;
/** 立体のアイテムの止まった絵を読み終えるのを、写す前にこれだけ待つ。間に合わなければそのまま写す */
const STILL_WAIT = 400;

/** 3Dの画面が入口（open-gate）に知らせること */
export type StageEvents = {
  onReady: () => void;
  /** 動き始める。待つ間の幕を上げる */
  onStart: () => void;
  onFail: (message: string) => void;
  /** この端末では遅い・始まらない */
  onGiveUp: (why: string) => void;
  /** 演出を見終わった。このあと失敗したら、結果から見せる */
  onSeen: () => void;
};

/** art: 写す絵の大きさ（実際の点の数）、song: 流す曲 */
export function useOpenStage(oshi: GachaOshi | undefined, art: { width: number; height: number }, song: SongName | null, { onReady, onStart, onGiveUp }: StageEvents, stills?: StillLoads) {
  const [face, setFace] = useState<string>();
  const [drawn, setDrawn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const shot = useRef<ComponentRef<typeof View>>(null);
  const [music] = useState(() => openSong(song));

  useEffect(() => {
    if (openTooSlow()) onGiveUp('前の回が遅かった');
  }, [onGiveUp]);
  useEffect(() => {
    warmSfx(Object.values(SOUND));
    return () => music.close();
  }, [music]);
  useEffect(() => {
    if (loaded) return;
    const t = setTimeout(() => (drawn ? setLoaded(true) : onGiveUp('始まらなかった')), drawn ? ART_LIMIT : START_LIMIT);
    return () => clearTimeout(t);
  }, [drawn, loaded, onGiveUp]);

  // カードの表の絵を写して、3Dのカードに貼る
  useEffect(() => {
    let live = true;
    let file: string | undefined;
    (async () => {
      await preload(oshi);
      await nextFrame();
      await nextFrame();
      await new Promise((r) => setTimeout(r, 120));
      // SSR以上の立体のアイテムは、止まった絵を読み終えてから写す（演出のカードと結果のカードで同じ絵にする）
      await stills?.wait(STILL_WAIT);
      await nextFrame();
      if (!live || !shot.current) return;
      // 写す部品は、渡した大きさに画面の細かさ（3倍など）を掛けて写す
      const px = PixelRatio.get();
      const uri = await captureRef(shot.current, { format: 'jpg', quality: 0.95, result: 'tmpfile', width: art.width / px, height: art.height / px });
      file = uri;
      if (live) setFace(uri);
      else deleteFileQuietly(uri);
    })().catch(() => {});
    return () => {
      live = false;
      if (file) deleteFileQuietly(file);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 開いたときに1回だけ写す
  }, []);

  const onFrame = useCallback(() => {
    onReady();
    setDrawn(true);
  }, [onReady]);
  const onLoaded = useCallback(() => setLoaded(true), []);
  const onHit = useCallback((h: Omit<Hit, 'at'>) => {
    sfx(SOUND[h.sound], h.volume);
  }, []);
  const go = drawn && loaded;
  useEffect(() => {
    if (go) onStart();
  }, [go, onStart]);
  return { face, shot, go, music, onFrame, onLoaded, onHit };
}

/** 場面が飛ぶところを、短い暗転でつなぐ。cut は真っ暗になった時に呼ばれる */
export function useBlink() {
  const [dark] = useState(() => new Animated.Value(0));
  const busy = useRef(false);
  const blink = useCallback(
    (cut: () => void) => {
      if (busy.current) return;
      busy.current = true;
      Animated.timing(dark, { toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
        cut();
        Animated.timing(dark, { toValue: 0, duration: 280, delay: 60, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
      });
    },
    [dark],
  );
  return { dark, blink };
}
