// 1回の開封の3D演出の画面。いちばん下に3D、その上に結果（平面のカード・名前・装備の欄）を重ねる。
// 結果は最初から見えないまま置いておき、3Dのカードがその場所に着いたら入れ替える
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StillLoadsScope } from '@/components/item3d';
import Open3D, { type Rect } from '@/components/gacha3d/open3d';
import type { PullResult } from '@/lib/gacha/engine';
import { makeStillLoads } from '@/lib/item3d';
import { showOf } from '@/lib/gacha/open-show';

import { EquipDock, useArmed, useEquip } from './equip-dock';
import { HoloCard } from './holo';
import { CARD_RATIO, GachaItemView, oshiMain, type GachaOshi } from './items';
import { holoFor, ItemCaption, OkButton, okSpace, oneCardWidth, SkipButton, tapEquip, Twinkles } from './open-sequence';
import { useBlink, useOpenStage, type StageEvents } from './open-stage';
import { sfx, songOf } from './sound';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/** 写す絵の幅。カードの、画面の上での幅（約870）より少し大きく */
const ART_PX = 1080;

export default function OpenShowView({
  result,
  oshi,
  onClose,
  wait,
  ...events
}: { result: PullResult; oshi?: GachaOshi; onClose: () => void; /** 始まるまでの幕 */ wait: ReactNode } & StageEvents) {
  const { onSeen, onStart, onFail } = events;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const session = useEquip(oshi?.id ?? 'ryusei');
  const item = result.item;
  const [show] = useState(() => showOf(item.rarity));
  // 3Dの大きさは、開いた時のまま変えない
  const [size] = useState({ w: width, h: height });
  const cw = oneCardWidth(width, height, insets, item);
  const ch = cw * CARD_RATIO;

  const root = useRef<ComponentRef<typeof View>>(null);
  const slot = useRef<ComponentRef<typeof View>>(null);
  const rect = useRef<Rect | null>(null);
  const measure = () => {
    if (root.current) slot.current?.measureLayout(root.current, (x, y, w, h) => (rect.current = { x, y, w, h }), () => {});
  };

  // 写すカードの立体のアイテムの絵を読み終えたかを数える
  const [stills] = useState(makeStillLoads);
  const { face, shot, go, music, onFrame, onLoaded, onHit } = useOpenStage(oshi, { width: ART_PX, height: Math.round(ART_PX * CARD_RATIO) }, songOf(item.rarity, false), events, stills);
  const { dark, blink } = useBlink();
  const [skipped, setSkipped] = useState(false);
  const [done, setDone] = useState(false);
  const [covered, setCovered] = useState(false);
  const [cardIn] = useState(() => new Animated.Value(0));
  const [restIn] = useState(() => new Animated.Value(0));

  const ended = useRef(false);
  const finish = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    setDone(true);
    onSeen();
    Animated.parallel([
      Animated.timing(cardIn, { toValue: 1, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(restIn, { toValue: 1, duration: 460, delay: 40, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setCovered(true));
  }, [cardIn, restIn, onSeen]);

  const skip = () => {
    if (done) return;
    blink(() => {
      onStart();
      music.fade();
      if (!ended.current) {
        sfx('open-shine', 0.6);
      }
      setSkipped(true);
      finish();
    });
  };
  // 続けて押したスキップで、うっかり装備しないように少し待つ
  const armed = useArmed(done ? 'one' : null, 900);
  const glow = ['#6CC4FF', '#D9E4FF', '#FFD36B', '#E9D8FF'][item.rarity];

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: '#03040E' }}>
      {/* 写すためのカード（3Dの後ろに隠れている） */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: (width - cw) / 2, top: insets.top + 20 }}>
        <View ref={shot} collapsable={false} style={{ width: cw, height: ch, overflow: 'hidden', backgroundColor: '#0E1B3A' }}>
          <StillLoadsScope value={stills}>
            <GachaItemView item={item} oshi={oshi} w={cw} still />
          </StillLoadsScope>
        </View>
      </View>
      <View style={[fill, { backgroundColor: '#03040E' }]} pointerEvents="none">
        <Open3D size={size} show={show} color={oshiMain(oshi)} face={face} rect={rect} go={go} skipped={skipped} covered={covered} song={music} onFrame={onFrame} onLoaded={onLoaded} onHit={onHit} onDone={finish} onFail={onFail} />
      </View>
      {wait}

      <View pointerEvents={done ? 'box-none' : 'none'} accessibilityElementsHidden={!done} importantForAccessibility={done ? 'auto' : 'no-hide-descendants'} collapsable={false} onLayout={measure} style={[fill, { top: insets.top, bottom: okSpace(insets), alignItems: 'center', justifyContent: 'center', gap: 14 }]}>
        <View ref={slot} collapsable={false} onLayout={measure} style={{ width: cw, height: ch }}>
          <Animated.View style={{ width: cw, height: ch, opacity: cardIn }}>
            <HoloCard w={cw} h={ch} rarity={item.rarity} holo={holoFor(item.type)} idle={covered} onTap={armed ? () => tapEquip(session, result) : undefined}>
              <GachaItemView item={item} oshi={oshi} w={cw} />
            </HoloCard>
            {done && item.rarity >= 2 ? <Twinkles w={cw} h={ch} color={glow} v={restIn} rainbow={item.rarity === 3} /> : null}
          </Animated.View>
        </View>
        <Animated.View style={{ alignItems: 'center', gap: 10, opacity: restIn, transform: [{ translateY: restIn.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
          <ItemCaption result={result} />
          <EquipDock item={item} oshi={oshi} session={session} armed={armed} width={Math.min(width - 24, 420)} />
        </Animated.View>
      </View>

      <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#03040E', opacity: dark }]} />
      {done ? <OkButton onPress={onClose} /> : <SkipButton onPress={skip} />}
    </View>
  );
}
