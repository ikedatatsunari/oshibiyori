// 1回の開封の3D演出の画面。いちばん下に3D、その上に結果（平面のカード・名前・装備の欄）を重ねる。
// 結果は最初から見えないまま置いておき、3Dのカードがその場所に着いたら入れ替える
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Platform, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import Open3D, { openTooSlow, type Rect } from '@/components/gacha3d/open3d';
import type { PullResult } from '@/lib/gacha/engine';
import { showOf, type Cue } from '@/lib/gacha/open-show';
import { deleteFileQuietly } from '@/lib/photos';

import { nextFrame, preload } from './capture';
import { EquipDock, useArmed, useEquip } from './equip-dock';
import { HoloCard, hushSfx, sfx, warmSfx, type SfxName } from './holo';
import { CARD_RATIO, GachaItemView, oshiMain, type GachaOshi } from './items';
import { holoFor, ItemCaption, OkButton, okSpace, oneCardWidth, SkipButton, tapEquip, Twinkles } from './open-sequence';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const SOUND: Record<NonNullable<Cue['sound']>, SfxName> = { rise: 'open-rise', step: 'open-step', hush: 'open-hush', boom: 'open-boom', tape: 'open-tape', shine: 'open-shine', ur: 'open-ur', turn: 'open-turn' };
const ALL_SOUNDS = Object.values(SOUND);

function touch(kind: NonNullable<Cue['touch']>) {
  const h =
    kind === 'success'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : Haptics.impactAsync({ light: Haptics.ImpactFeedbackStyle.Light, medium: Haptics.ImpactFeedbackStyle.Medium, heavy: Haptics.ImpactFeedbackStyle.Heavy }[kind]);
  h.catch(() => {});
}

/** 3Dの最初のコマが、この時間で出なければ平面にする（待たせない） */
const START_LIMIT = Platform.OS === 'web' ? 20_000 : 1800;
/** カードの絵を写し終わるのを、最初のコマからこれだけ待つ。間に合わなくても始める */
const ART_LIMIT = 500;

export default function OpenShowView({
  result,
  oshi,
  onClose,
  onReady,
  onFail,
  onGiveUp,
  onSeen,
}: {
  result: PullResult;
  oshi?: GachaOshi;
  onClose: () => void;
  onReady: () => void;
  onFail: (message: string) => void;
  onGiveUp: (why: string) => void;
  onSeen: () => void;
}) {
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

  const [face, setFace] = useState<string>();
  const [drawn, setDrawn] = useState(false);
  const [late, setLate] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [done, setDone] = useState(false);
  const [covered, setCovered] = useState(false);
  const [cardIn] = useState(() => new Animated.Value(0));
  const [restIn] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (openTooSlow()) onGiveUp('前の回が遅かった');
  }, [onGiveUp]);
  useEffect(() => warmSfx(ALL_SOUNDS), []);
  useEffect(() => {
    const t = setTimeout(() => (drawn ? setLate(true) : onGiveUp('始まらなかった')), drawn ? ART_LIMIT : START_LIMIT);
    return () => clearTimeout(t);
  }, [drawn, onGiveUp]);

  // カードの表の絵を写して、3Dのカードに貼る
  const shot = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    let live = true;
    let file: string | undefined;
    (async () => {
      await preload(oshi);
      await nextFrame();
      await nextFrame();
      await new Promise((r) => setTimeout(r, 120));
      if (!live || !shot.current) return;
      const uri = await captureRef(shot.current, { format: 'jpg', quality: 0.95, result: 'tmpfile', width: 720, height: Math.round(720 * CARD_RATIO) });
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
  const onCue = useCallback((c: Cue) => {
    if (c.sound) sfx(SOUND[c.sound], c.volume);
    if (c.touch) touch(c.touch);
  }, []);

  const finish = useCallback(() => {
    setDone(true);
    onSeen();
    Animated.parallel([
      Animated.timing(cardIn, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(restIn, { toValue: 1, duration: 420, delay: 60, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setCovered(true));
  }, [cardIn, restIn, onSeen]);

  const skip = () => {
    if (done) return;
    hushSfx(ALL_SOUNDS);
    sfx('open-shine', 0.6);
    if (item.rarity >= 2) touch('success');
    setSkipped(true);
    finish();
  };
  // 続けて押したスキップで、うっかり装備しないように少し待つ
  const armed = useArmed(done ? 'one' : null, 900);
  const glow = ['#6CC4FF', '#D9E4FF', '#FFD36B', '#E9D8FF'][item.rarity];

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: '#03040E' }}>
      {/* 写すためのカード（3Dの後ろに隠れている） */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: (width - cw) / 2, top: insets.top + 20 }}>
        <View ref={shot} collapsable={false} style={{ width: cw, height: ch, overflow: 'hidden', backgroundColor: '#0E1B3A' }}>
          <GachaItemView item={item} oshi={oshi} w={cw} />
        </View>
      </View>
      <View style={[fill, { backgroundColor: '#03040E' }]} pointerEvents="none">
        <Open3D size={size} show={show} color={oshiMain(oshi)} face={face} rect={rect} go={drawn && (!!face || late)} skipped={skipped} covered={covered} onFrame={onFrame} onCue={onCue} onDone={finish} onFail={onFail} />
      </View>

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

      {done ? <OkButton onPress={onClose} /> : <SkipButton onPress={skip} />}
    </View>
  );
}
