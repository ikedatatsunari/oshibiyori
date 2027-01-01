// 10回の開封の3D演出の画面。いちばん下に3D、その上に、並んだカードを押すための見えない枠を重ねる。
// 全部めくれたら、同じ場所の平面のカード（装備の印・NEW つき）に替わる
import { memo, useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StillLoadsScope } from '@/components/item3d';
import Open3D, { ATLAS, type Rect } from '@/components/gacha3d/open3d';
import { GACHA_RARITIES } from '@/lib/gacha/catalog';
import type { PullResult } from '@/lib/gacha/engine';
import { makeStillLoads } from '@/lib/item3d';
import { allSettledAt, openTen, planTen, tapTen } from '@/lib/gacha/open-ten';

import { EquippedMark, useEquip } from './equip-dock';
import { CARD_RATIO, GachaItemView, oshiMain, type GachaOshi } from './items';
import { GRID_GAP, gridCardWidth, OkButton, OpenAllButton, RarityTotals, SkipButton, SmallFace, Zoom } from './open-sequence';
import { useBlink, useOpenStage, type StageEvents } from './open-stage';
import { songOf } from './sound';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
/** 10枚をまとめた絵の幅。手前に大きく出たカードの、画面の上での幅（約720）に合わせる */
const ART_PX = 2160;

export default function OpenTenView({ results, oshi, onClose, wait, ...events }: { results: PullResult[]; oshi?: GachaOshi; onClose: () => void; /** 始まるまでの幕 */ wait: ReactNode } & StageEvents) {
  const { onSeen, onStart, onFail } = events;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const session = useEquip(oshi?.id ?? 'ryusei');
  // 3Dの大きさは、開いた時のまま変えない
  const [size] = useState({ w: width, h: height });
  const w = gridCardWidth(width);
  const [first] = useState(() => planTen(results.map((r) => r.item.rarity)));
  const plan = useRef(first);
  const clock = useRef(0);

  const onTime = useCallback((now: number) => {
    clock.current = now;
  }, []);

  const cell = Math.floor(width / ATLAS.cols);
  // 写すカードの立体のアイテムの絵を読み終えたかを数える
  const [stills] = useState(makeStillLoads);
  const best = first.show.rarity;
  const { face, shot, go, music, onFrame, onLoaded, onHit } = useOpenStage(oshi, { width: ART_PX, height: Math.round((ART_PX * CARD_RATIO * ATLAS.rows) / ATLAS.cols) }, songOf(best, true), events, stills);
  const { dark, blink } = useBlink();

  const root = useRef<ComponentRef<typeof View>>(null);
  const cells = useRef<(ComponentRef<typeof View> | null)[]>([]);
  const slots = useRef<Rect[]>([]);
  const rect = useRef<Rect | null>(null);
  const measure = useCallback(() => {
    if (root.current) cells.current.forEach((c, i) => c?.measureLayout(root.current!, (x, y, cw, ch) => (slots.current[i] = { x, y, w: cw, h: ch }), () => {}));
  }, []);

  const [skipped, setSkipped] = useState(false);
  /** 並び終わった（めくれるようになった） */
  const [dealt, setDealt] = useState(false);
  const [open, setOpen] = useState<boolean[]>(() => results.map(() => false));
  const [covered, setCovered] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const allOpen = open.every(Boolean);
  const [rest] = useState(() => new Animated.Value(0));
  /** 手前に大きく出ている間は、見出しを消して重ならないようにする */
  const [head] = useState(() => new Animated.Value(1));
  const onFocus = useCallback((on: boolean) => Animated.timing(head, { toValue: on ? 0 : 1, duration: 160, useNativeDriver: true }).start(), [head]);

  const onDealt = useCallback(() => {
    setDealt(true);
    onSeen();
    Animated.timing(rest, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [onSeen, rest]);
  const onSettled = useCallback((i: number) => setOpen((o) => o.with(i, true)), []);
  // 全部めくれたら平面のカードに替える（手前に大きく出る3Dのカードが、平面のカードの下にもぐらないように、最後まで待つ）。
  // 平面のカードが出そろってから、3Dのカードを隠す
  useEffect(() => {
    if (!allOpen) return;
    const t = setTimeout(() => setCovered(true), 340);
    return () => clearTimeout(t);
  }, [allOpen]);

  const skip = () => {
    blink(() => {
      onStart();
      music.fade();
      setSkipped(true);
    });
  };
  const opened = useRef(open);
  useEffect(() => {
    opened.current = open;
  }, [open]);
  const tap = useCallback((i: number) => {
    if (opened.current[i]) setZoom(i);
    else plan.current = tapTen(plan.current, i, clock.current);
  }, []);
  const setCell = useCallback((i: number, v: ComponentRef<typeof View> | null) => {
    cells.current[i] = v;
  }, []);
  const openAll = () => {
    if (clock.current < allSettledAt(plan.current)) plan.current = openTen(plan.current, clock.current);
  };

  return (
    <View ref={root} collapsable={false} style={{ flex: 1, backgroundColor: '#03040E' }}>
      {/* 写すためのカード（3Dの後ろに隠れている）。10枚を1枚の絵にまとめて写す */}
      {face ? null : (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0 }}>
          <View ref={shot} collapsable={false} style={{ width: cell * ATLAS.cols, height: cell * CARD_RATIO * ATLAS.rows, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', overflow: 'hidden', backgroundColor: '#0E1B3A' }}>
            <StillLoadsScope value={stills}>
              {results.map((r, i) => (
                <GachaItemView key={i} item={r.item} oshi={oshi} w={cell} still />
              ))}
            </StillLoadsScope>
          </View>
        </View>
      )}
      <View style={[fill, { backgroundColor: '#03040E' }]} pointerEvents="none">
        <Open3D size={size} show={first.show} ten={{ plan, slots, onTime, onSettled, onFocus }} paused={zoom !== null} color={oshiMain(oshi)} face={face} rect={rect} go={go} skipped={skipped} covered={covered} song={music} onFrame={onFrame} onLoaded={onLoaded} onHit={onHit} onDone={onDealt} onFail={onFail} />
      </View>
      {wait}

      {/* 並びは平面の10回（ResultGrid）と同じ */}
      <View pointerEvents={dealt ? 'box-none' : 'none'} accessibilityElementsHidden={!dealt} importantForAccessibility={dealt ? 'auto' : 'no-hide-descendants'} collapsable={false} onLayout={measure} style={{ position: 'absolute', top: insets.top + 56, bottom: insets.bottom + 90, left: 16, right: 16, gap: 18, justifyContent: 'center' }}>
        <Animated.View style={{ gap: 6, opacity: Animated.multiply(rest, head) }}>
          <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 20, textAlign: 'center', letterSpacing: 2 }}>開封結果</Text>
          <Text style={{ color: '#BFE3FF', fontSize: 12, textAlign: 'center' }}>{allOpen ? 'タップで大きく表示・その場で装備' : 'タップでめくる'}</Text>
        </Animated.View>
        <View onLayout={measure} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
          {results.map((r, i) => (
            <Cell
              key={i}
              i={i}
              r={r}
              oshi={oshi}
              w={w}
              open={open[i]}
              on={session.stateOf(r.item).on}
              // 写した絵が間に合わなかったときは、1枚ずつ平面のカードを出す
              // 写し終わったら、幕が上がる前に作っておく（始まりを軽くし、めくっている途中に作って止まらないように）
              made={!!face || dealt}
              shown={allOpen || (open[i] && !face)}
              onTap={tap}
              onCell={setCell}
              onLayout={measure}
            />
          ))}
        </View>
        <Animated.View style={{ minHeight: 36, justifyContent: 'center', opacity: rest }}>{allOpen ? <RarityTotals results={results} /> : null}</Animated.View>
      </View>

      {dealt && !allOpen ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 92 }}>
          <OpenAllButton onPress={openAll} />
        </View>
      ) : null}
      <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#03040E', opacity: dark }]} />
      {dealt ? <OkButton onPress={onClose} /> : <SkipButton onPress={skip} />}
      {zoom !== null ? <Zoom session={session} results={results} index={zoom} oshi={oshi} onIndex={setZoom} onClose={() => setZoom(null)} /> : null}
    </View>
  );
}

/** 並んだ1枚。1枚めくれるたびに10枚とも描き直さないよう、変わった物だけを描き直す */
const Cell = memo(function Cell({
  i,
  r,
  oshi,
  w,
  open,
  on,
  made,
  shown,
  onTap,
  onCell,
  onLayout,
}: {
  i: number;
  r: PullResult;
  oshi?: GachaOshi;
  w: number;
  open: boolean;
  on: boolean;
  made: boolean;
  shown: boolean;
  onTap: (i: number) => void;
  onCell: (i: number, v: ComponentRef<typeof View> | null) => void;
  onLayout: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={open ? `${GACHA_RARITIES[r.item.rarity].label} ${r.item.name}${on ? '、装備中' : ''}` : `${i + 1}枚目をめくる`} onPress={() => onTap(i)}>
      <View ref={(v) => onCell(i, v)} collapsable={false} onLayout={onLayout} style={{ width: w, height: w * CARD_RATIO }}>
        <Appear on={shown}>
          {made ? <SmallFace r={r} oshi={oshi} w={w} /> : null}
          {open && on ? <EquippedMark size={Math.min(20, w * 0.3)} /> : null}
          {r.isNew ? (
            <View style={{ position: 'absolute', right: -4, top: -6, backgroundColor: '#FF5C9A', borderRadius: 5, paddingHorizontal: 4 }}>
              <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 9 }}>NEW</Text>
            </View>
          ) : null}
        </Appear>
      </View>
    </Pressable>
  );
});

/** めくり終わったら、すっと現れる */
function Appear({ on, children }: { on: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (on) Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
  }, [on, v]);
  return <Animated.View style={{ flex: 1, opacity: v }}>{children}</Animated.View>;
}
