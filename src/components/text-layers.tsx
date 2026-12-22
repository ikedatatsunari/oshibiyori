import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { ItemImg } from './decor';

/** テンプレに重ねる文字・スタンプ。img があればスタンプ（3D画像） */
export type TextLayer = { id: string; text: string; x: number; y: number; size: number; color: string; stroke: boolean; img?: string; r?: number };

export const TEXT_COLORS = ['#FFFFFF', '#2B2233', '#FF5C9A', '#FFD54A', '#3FB4FF', '#8B5CF6'];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 白フチ（または黒フチ）つきの文字。テンプレの上でも読めるように */
function strokeStyle(color: string, on: boolean) {
  if (!on) return null;
  const edge = color.toUpperCase() === '#FFFFFF' || color === '#FFD54A' ? '#2B2233' : '#FFFFFF';
  return { textShadowColor: edge, textShadowRadius: 3, textShadowOffset: { width: 0, height: 0 } };
}

/**
 * テンプレートの上に直接文字を打ち込むレイヤー。
 * 何もないところをタップ → その場所に入力欄。文字はドラッグで移動、タップで選択（下のツールで色・大きさ）
 */
export function TextLayers({
  width,
  height,
  layers,
  selected,
  editing,
  font,
  onChange,
  onSelect,
  onEdit,
}: {
  width: number;
  height: number;
  layers: TextLayer[];
  selected: string | null;
  editing: string | null;
  font?: object | null;
  onChange: (next: TextLayer[]) => void;
  onSelect: (id: string | null) => void;
  onEdit: (id: string | null) => void;
}) {
  const add = (x: number, y: number) => {
    if (editing || selected) {
      // まず今の選択を外す（空の文字は消す）
      onChange(layers.filter((l) => l.img || l.text.trim()));
      onEdit(null);
      onSelect(null);
      return;
    }
    const l: TextLayer = { id: String(Date.now()), text: '', x: clamp(x / width, 0.05, 0.95), y: clamp(y / height, 0.05, 0.95), size: Math.round(width / 11), color: '#FFFFFF', stroke: true };
    onChange([...layers, l]);
    onSelect(l.id);
    onEdit(l.id);
  };
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, width, height }}>
      <Pressable accessibilityRole="button" accessibilityLabel="ここに文字を入れる" style={{ position: 'absolute', top: 0, left: 0, width, height }} onPress={(e) => add(e.nativeEvent.locationX, e.nativeEvent.locationY)} />
      {layers.map((l) => (
        <Layer
          key={l.id}
          l={l}
          width={width}
          height={height}
          font={font}
          selected={selected === l.id}
          editing={editing === l.id}
          onTap={() => {
            if (selected === l.id && !l.img) onEdit(l.id);
            else {
              onSelect(l.id);
              onEdit(null);
            }
          }}
          onText={(text) => onChange(layers.map((x) => (x.id === l.id ? { ...x, text } : x)))}
          onDone={() => {
            onEdit(null);
            if (!l.text.trim()) {
              onChange(layers.filter((x) => x.id !== l.id));
              onSelect(null);
            }
          }}
          onMove={(x, y) => onChange(layers.map((p) => (p.id === l.id ? { ...p, x, y } : p)))}
        />
      ))}
    </View>
  );
}

function Layer({
  l,
  width,
  height,
  font,
  selected,
  editing,
  onTap,
  onText,
  onDone,
  onMove,
}: {
  l: TextLayer;
  width: number;
  height: number;
  font?: object | null;
  selected: boolean;
  editing: boolean;
  onTap: () => void;
  onText: (t: string) => void;
  onDone: () => void;
  onMove: (x: number, y: number) => void;
}) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef({ x: l.x, y: l.y });
  const pan = usePanGesture({
    runOnJS: true,
    enabled: !editing,
    minDistance: 3,
    onBegin: () => {
      start.current = { x: l.x, y: l.y };
    },
    onUpdate: (e) => setDrag({ x: clamp(start.current.x + e.translationX / width, 0, 1), y: clamp(start.current.y + e.translationY / height, 0, 1) }),
    onDeactivate: (e) => {
      setDrag(null);
      onMove(clamp(start.current.x + e.translationX / width, 0, 1), clamp(start.current.y + e.translationY / height, 0, 1));
    },
  });
  const tap = useTapGesture({ runOnJS: true, enabled: !editing, onActivate: onTap });
  const gesture = useCompetingGestures(pan, tap);
  const pos = drag ?? l;
  const style = [{ color: l.color, fontSize: l.size, fontWeight: '900' as const, textAlign: 'center' as const }, strokeStyle(l.color, l.stroke), font];
  return (
    // つかめるのは文字そのもの（外側の枠はキャンバスの幅の9割あるので、空いたところのタップを通す）
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: pos.x * width - width * 0.45,
        top: pos.y * height - (l.img ? l.size : l.size * 0.75),
        width: width * 0.9,
        alignItems: 'center',
      }}>
      <GestureDetector gesture={gesture}>
        <View style={{ borderWidth: selected ? 1.5 : 0, borderColor: '#FF5C9A', borderStyle: 'dashed', borderRadius: 6, paddingHorizontal: 4, transform: [{ rotate: `${l.r ?? 0}deg` }] }}>
          {l.img ? (
            <ItemImg name={l.img} size={l.size * 2} />
          ) : editing ? (
            <TextInput autoFocus multiline value={l.text} onChangeText={onText} onBlur={onDone} placeholder="文字を入力" placeholderTextColor="#FFFFFFAA" style={[style, { minWidth: 120, padding: 0 }]} maxLength={60} />
          ) : (
            <Text style={style}>{l.text}</Text>
          )}
        </View>
      </GestureDetector>
    </View>
  );
}
