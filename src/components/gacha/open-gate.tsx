// 開封演出の入口。3Dで見せるか、平面で見せるかを決める。
// 引いた物は、ここへ来る前にもう保存されている（gacha/index.tsx の doPull）。演出の途中でアプリが閉じても失われない。
import { modelId } from 'expo-device';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, View } from 'react-native';

import { Load3DBoundary } from '@/components/gacha3d/use3d';
import type { PullResult } from '@/lib/gacha/engine';
import { createGlGuard, useGlStart } from '@/lib/gl-guard';
import { startQuality } from '@/lib/gl-quality';
import { trail } from '@/lib/trail';

import type { GachaOshi } from './items';
import { FlatOpen } from './open-sequence';

// three.js は、3Dで見せるときだけ読み込む
const Show3D = lazy(() => import('./open-show-view'));
const Ten3D = lazy(() => import('./open-ten-view'));

type Props = { results: PullResult[]; oshi?: GachaOshi; onClose: () => void };

/** 演出は短いので、最初のコマから2.5秒見せて離れれば、うまく動いたとみなす */
const guard = createGlGuard('gacha-open', 2500);

/** 開封ごとに key を変えて作り直す */
export function OpenSequence(p: Props) {
  // 「視差効果を減らす」は少し遅れて届く。届く前に3Dを始めないよう、決まるまで待つ
  const [calm, setCalm] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((v) => live && setCalm(v));
    return () => {
      live = false;
    };
  }, []);
  // iPhone XR・XS より前の機種は、はじめから平面で見せる
  const wants3D = startQuality(modelId) === 'high';
  return (
    <Modal visible animationType="fade" onRequestClose={p.onClose} statusBarTranslucent>
      {!wants3D || calm ? <FlatOpen {...p} /> : calm === null ? <View style={{ flex: 1, backgroundColor: '#020815' }} /> : <Try3D {...p} />}
    </Modal>
  );
}

function Try3D(p: Props) {
  const { state, ready, fail } = useGlStart(guard);
  // 3Dがやめになったとき、もう演出を見終わっていれば（飛ばしていれば）結果から見せる
  const [seen, setSeen] = useState(false);
  // この端末では遅い・始まらない。落ちたわけではないので、見張りの回数には数えない
  const [flat, setFlat] = useState(false);
  const giveUp = useCallback((why: string) => {
    trail(`3Dの開封をやめて平面にした（${why}）`);
    setFlat(true);
  }, []);
  const onSeen = useCallback(() => setSeen(true), []);
  if (flat || state === 'broken') return <FlatOpen {...p} instant={seen} />;
  return (
    <View style={{ flex: 1, backgroundColor: '#03040E' }}>
      {state === 'on' ? (
        <Load3DBoundary onFail={fail}>
          <Suspense fallback={null}>
            {p.results.length > 1 ? (
              <Ten3D {...p} onReady={ready} onFail={fail} onGiveUp={giveUp} onSeen={onSeen} />
            ) : (
              <Show3D result={p.results[0]} oshi={p.oshi} onClose={p.onClose} onReady={ready} onFail={fail} onGiveUp={giveUp} onSeen={onSeen} />
            )}
          </Suspense>
        </Load3DBoundary>
      ) : null}
    </View>
  );
}
