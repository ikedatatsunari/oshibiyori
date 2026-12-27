import * as Haptics from 'expo-haptics';
import { useRef, useState, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  usePinchGesture,
  useRotationGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';

import { movingArts } from '@/lib/item3d';
import { itemArt, itemById } from '@/lib/items';
import { useStore } from '@/lib/store';
import type { Layer, Oshi } from '@/lib/types';

import { CutoutSticker, FramedPhoto, ItemImg } from './decor';
import { Allow3D } from './item3d';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type Props = {
  width: number;
  height: number;
  layers: Layer[];
  oshis: Oshi[];
  editable?: boolean;
  selected?: string;
  onSelect?: (key: string | undefined) => void;
  onChange?: (layers: Layer[]) => void;
  background?: ReactNode;
};

/**
 * 自由に飾れるキャンバス。
 * 1本指でなぞる＝移動、長押ししてからなぞる＝左右で回転・上下で拡大縮小、2本指＝ピンチで拡大・ひねって回転、タップ＝選択
 */
export function DecoCanvas({ width, height, layers, oshis, editable = false, selected, onSelect, onChange, background }: Props) {
  const base = width * 0.3;
  const moving = movingArts(layers);
  const update = (l: Layer) => onChange?.(layers.map((x) => (x.key === l.key ? l : x)));
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      {background}
      {editable ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onTouchEnd={() => onSelect?.(undefined)} /> : null}
      {layers.map((l) => (
        <Allow3D key={l.key} on={moving.has((l.kind === 'item' ? l.ref : l.frame) ?? '')}>
        <LayerView
          layer={l}
          width={width}
          height={height}
          base={base}
          oshi={l.kind === 'oshi' || l.kind === 'cutout' ? oshis.find((o) => o.id === l.ref) : undefined}
          editable={editable}
          selected={selected === l.key}
          onSelect={() => onSelect?.(l.key)}
          onCommit={update}
        />
        </Allow3D>
      ))}
    </View>
  );
}

export function LayerContent({ layer, oshi, size }: { layer: Layer; oshi?: Oshi; size: number }) {
  if (layer.kind === 'oshi') {
    if (!oshi) return null;
    return <FramedPhoto oshi={oshi} size={size} frameId={layer.frame} round={false} />;
  }
  if (layer.kind === 'cutout') {
    if (!oshi?.cutoutUri) return null;
    return <CutoutSticker uri={oshi.cutoutUri} size={size} outline={Math.max(2, size / 40)} />;
  }
  if (layer.kind === 'goods') return <GoodsSticker id={layer.ref} size={size} />;
  return <ItemImg name={itemArt(layer.ref)} size={size} />;
}

/** グッズの切り抜き＋「名前×個数」のラベル */
function GoodsSticker({ id, size }: { id: string; size: number }) {
  const { data } = useStore();
  const g = data.goods?.find((x) => x.id === id);
  if (!g) return null;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      {g.cutout ? (
        <CutoutSticker uri={g.imageUri} size={size} outline={Math.max(2, size / 40)} />
      ) : (
        <Image source={{ uri: g.imageUri }} contentFit="cover" style={{ width: size, height: size, borderRadius: size * 0.12, borderWidth: Math.max(2, size / 30), borderColor: '#fff' }} />
      )}
      <View style={{ position: 'absolute', bottom: -size * 0.04, alignSelf: 'center', backgroundColor: '#FF5C9A', borderRadius: 999, paddingHorizontal: size * 0.06, paddingVertical: size * 0.015, borderWidth: 1.5, borderColor: '#fff' }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '800', fontSize: Math.max(8, size * 0.085) }}>
          {g.name}×{g.count}
        </Text>
      </View>
    </View>
  );
}

function LayerView({
  layer,
  width,
  height,
  base,
  oshi,
  editable,
  selected,
  onSelect,
  onCommit,
}: {
  layer: Layer;
  width: number;
  height: number;
  base: number;
  oshi?: Oshi;
  editable: boolean;
  selected: boolean;
  onSelect: () => void;
  onCommit: (l: Layer) => void;
}) {
  const [drag, setDrag] = useState<Layer | null>(null);
  const start = useRef(layer);
  const latest = useRef<Layer | null>(null);
  const cur = drag ?? layer;

  const begin = () => {
    if (!latest.current) start.current = layer;
  };
  const set = (patch: Partial<Layer>) => {
    const next = { ...(latest.current ?? start.current), ...patch };
    latest.current = next;
    setDrag(next);
  };
  const end = () => {
    if (latest.current) onCommit(latest.current);
    latest.current = null;
    setDrag(null);
  };

  const move = usePanGesture({
    runOnJS: true,
    enabled: editable,
    minDistance: 3,
    maxPointers: 1,
    onBegin: begin,
    onActivate: onSelect,
    onUpdate: (e) =>
      set({
        x: clamp(start.current.x + e.translationX / width, 0, 1),
        y: clamp(start.current.y + e.translationY / height, 0, 1),
      }),
    onDeactivate: end,
  });
  const turn = usePanGesture({
    runOnJS: true,
    enabled: editable,
    activateAfterLongPress: 350,
    maxPointers: 1,
    onBegin: begin,
    onActivate: () => {
      onSelect();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    },
    onUpdate: (e) => set({ r: start.current.r + e.translationX * 0.9, s: clamp(start.current.s * (1 - e.translationY / 260), 0.25, 4) }),
    onDeactivate: end,
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    enabled: editable,
    onBegin: begin,
    onActivate: onSelect,
    onUpdate: (e) => set({ s: clamp(start.current.s * e.scale, 0.25, 4) }),
    onDeactivate: end,
  });
  const twist = useRotationGesture({
    runOnJS: true,
    enabled: editable,
    onBegin: begin,
    onUpdate: (e) => set({ r: start.current.r + (e.rotation * 180) / Math.PI }),
    onDeactivate: end,
  });
  const tap = useTapGesture({ runOnJS: true, enabled: editable, onActivate: onSelect });
  const two = useSimultaneousGestures(pinch, twist);
  const gesture = useCompetingGestures(two, turn, move, tap);

  const size = base * cur.s;
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityLabel={layer.kind === 'oshi' || layer.kind === 'cutout' ? `${oshi?.name ?? '推し'}の写真` : layer.kind === 'goods' ? 'グッズ' : (itemById(layer.ref)?.name ?? '飾り')}
        accessibilityHint={editable ? 'ドラッグで移動、長押ししてからドラッグで回転' : undefined}
        style={{
          position: 'absolute',
          left: cur.x * width - size / 2,
          top: cur.y * height - size / 2,
          width: size,
          height: size,
          transform: [{ rotate: `${cur.r}deg` }, { scale: drag ? 1.04 : 1 }],
          borderWidth: selected && editable ? 1.5 : 0,
          borderColor: '#FF5C9A',
          borderStyle: 'dashed',
          borderRadius: 8,
        }}>
        <LayerContent layer={cur} oshi={oshi} size={size} />
      </View>
    </GestureDetector>
  );
}
