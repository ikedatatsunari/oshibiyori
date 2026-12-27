// マイホームの3Dの部屋に飾るために、ガチャ景品を1枚の透過画像にする（推しごと・1回だけ）。
// 写す景品は部屋とトレイの後ろに隠して描くので、待ち画面を出さずに置ける。
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { StillLoadsScope } from '@/components/item3d';
import { annivCardLabel } from '@/lib/gacha/anniv-label';
import type { GachaItem } from '@/lib/gacha/catalog';
import { newGachaState } from '@/lib/gacha/engine';
import { makeStillLoads } from '@/lib/item3d';
import { deleteFileQuietly, storeGoodsImage } from '@/lib/photos';
import { BADGE_SHOT, prizeArtKey, rememberArt, replaceGachaRef } from '@/lib/room-decor';
import { useStore } from '@/lib/store';
import type { AppData, Oshi } from '@/lib/types';

import { nextFrame, preload } from './capture';
import { CARD_RATIO, GachaItemView } from './items';

const ART_W = 300;
/** 写す画像の幅（px）。床のまん中に大きく置いても粗くならず、メモリも使いすぎない大きさ */
const ART_PX = 640;
/** 立体のアイテムの止まった絵を読み終えるのを、写す前にこれだけ待つ */
const STILL_WAIT = 600;

/**
 * 写す範囲の高さ（幅に対する比）。缶バッジは上下の余白を切って、台の上に大きく立つようにする。
 * 缶バッジの影は下へ広がる（幅300の写しで下に約24、上に約3）ので、高さを少しとって絵を上へずらし、影のすそが切れないようにする。
 * 部屋の側（prizeArtFit）が余白の分を打ち消して、前と同じ大きさ・高さで立てる
 */
const shotRatio = (item: GachaItem) => (item.type === 'badge' ? BADGE_SHOT.ratio : CARD_RATIO);

/** 写す景品の箱。部屋に飾る画像は、この箱をそのまま写す */
export function PrizeArtBox({ item, oshi }: { item: GachaItem; oshi?: Oshi }) {
  return (
    <View style={{ width: ART_W, height: ART_W * shotRatio(item), justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <View style={item.type === 'badge' ? { transform: [{ translateY: -ART_W * BADGE_SHOT.lift }] } : null}>
        <GachaItemView item={item} oshi={oshi} w={ART_W} bare={item.type !== 'frame'} />
      </View>
    </View>
  );
}

type Job = { item: GachaItem; oshi?: Oshi; key: string; done: (uri: string | null) => void };

/** 景品の画像を覚えておく名前。カードに入る日付・記念日の文字も見る */
export function artKeyOf(d: AppData, item: GachaItem, oshi?: Oshi): string {
  const birthday = d.anniversaries.find((a) => a.oshiId === oshi?.id && a.kind === 'birthday')?.date ?? '';
  const label = item.type !== 'bday' ? '' : item.text === 'anniversary' ? (annivCardLabel(d.gacha?.annivCardText, d.anniversaries, oshi?.id) ?? '') : birthday;
  return prizeArtKey(item.id, oshi, label);
}

/**
 * make(景品, 推し) で画像の場所を返す（もうあればすぐ返す。写せなければ null）。続けて呼ぶと順番に写す。
 * host は画面のいちばん後ろ（ほかの部品の下）に置く。
 * 絵を作り直したときは、部屋に飾ってある古い画像も新しい画像に替える（onReplace で元に戻す記録も直す）
 */
export function usePrizeArt(onReplace: (from: string, to: string) => void): { make: (item: GachaItem, oshi?: Oshi) => Promise<string | null>; host: ReactNode } {
  const { data, update } = useStore();
  const [job, setJob] = useState<Job | null>(null);
  // 写す景品の、立体のアイテムの止まった絵を読み終えたかを数える（景品ごとに新しくする）
  const stills = useMemo(() => (job ? makeStillLoads() : null), [job]);
  const queue = useRef<Job[]>([]);
  const running = useRef<Job | null>(null);
  const live = useRef(true);
  const host = useRef<ComponentRef<typeof View>>(null);
  const latest = useRef(data);
  const replaced = useRef(onReplace);
  useEffect(() => {
    latest.current = data;
    replaced.current = onReplace;
  });

  const next = useCallback(() => {
    const j = queue.current.shift() ?? null;
    running.current = j;
    setJob(j);
  }, []);

  const make = useCallback(
    (item: GachaItem, oshi?: Oshi) =>
      new Promise<string | null>((done) => {
        if (!live.current) return done(null);
        const key = artKeyOf(latest.current, item, oshi);
        const have = latest.current.gacha?.art?.[key];
        if (have) return done(have);
        queue.current.push({ item, oshi, key, done });
        if (!running.current) next();
      }),
    [next],
  );

  useEffect(() => {
    if (!job) return;
    let alive = true;
    const finish = (uri: string | null) => {
      job.done(uri);
      if (alive) next();
    };
    (async () => {
      // 同じ景品を続けて押したとき、前の回で写し終わっていればそれを使う
      const have = latest.current.gacha?.art?.[job.key];
      if (have) return finish(have);
      await preload(job.oshi);
      const shoot = async () => {
        await nextFrame();
        await nextFrame();
        await new Promise((r) => setTimeout(r, 250));
        // SSR以上の立体のアイテムは、止まった絵を読み終えてから写す（読めなければ待ちすぎない）
        await stills?.wait(STILL_WAIT);
        await nextFrame();
        if (!alive || !host.current) return null;
        return captureRef(host.current, { format: 'png', quality: 1, result: 'tmpfile', width: ART_PX, height: Math.round(ART_PX * shotRatio(job.item)) });
      };
      let tmp: string | null = null;
      try {
        tmp = await shoot().catch(() => shoot());
        if (!tmp || !alive) return finish(null);
        const uri = await storeGoodsImage(`gacha-${job.item.id}-${job.oshi?.id ?? 'ryusei'}`, tmp, true, ART_PX);
        let old: string[] = [];
        update((d) => {
          const g = d.gacha ?? newGachaState();
          const r = rememberArt(g.art, job.key, uri);
          old = r.old;
          const room = d.home?.room3d;
          const next3d = room ? old.reduce((acc, u) => replaceGachaRef(acc, u, uri), room) : undefined;
          return { ...d, gacha: { ...g, art: r.art }, ...(d.home && next3d !== room ? { home: { ...d.home, room3d: next3d } } : {}) };
        });
        latest.current = { ...latest.current, gacha: { ...(latest.current.gacha ?? newGachaState()), art: { ...(latest.current.gacha?.art ?? {}), [job.key]: uri } } };
        old.forEach((u) => replaced.current(u, uri));
        // 部屋が新しい画像に替えてから、前の画像ファイルを消す
        if (old.length) setTimeout(() => old.forEach((u) => deleteFileQuietly(u)), 3000);
        finish(uri);
      } catch {
        finish(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [job, next, update, stills]);

  useEffect(() => {
    live.current = true;
    const q = queue;
    return () => {
      live.current = false;
      q.current.forEach((j) => j.done(null));
      q.current = [];
      running.current = null;
    };
  }, []);

  return {
    make,
    host: (
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 16, bottom: 0 }}>
        {job ? (
          <View key={job.key} ref={host} collapsable={false}>
            <StillLoadsScope value={stills}>
              <PrizeArtBox item={job.item} oshi={job.oshi} />
            </StillLoadsScope>
          </View>
        ) : null}
      </View>
    ),
  };
}
