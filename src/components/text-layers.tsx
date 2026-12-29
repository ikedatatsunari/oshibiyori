import { useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { ItemImg } from './decor';

/** テンプレに重ねる文字・スタンプ。img があればスタンプ（3D画像）。size は配置の単位（書き出しの倍率 k をかけて描く） */
export type TextLayer = { id: string; text: string; x: number; y: number; size: number; color: string; look: TextLook; img?: string; r?: number };

export const TEXT_COLORS = ['#FFFFFF', '#2B2233', '#FF5C9A', '#FFD54A', '#3FB4FF', '#8B5CF6'];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 文字の飾り方 */
export type TextLook = 'plain' | 'edge' | 'shadow' | 'neon' | 'label';
export const TEXT_LOOKS: { id: TextLook; label: string }[] = [
  { id: 'edge', label: 'フチ' },
  { id: 'shadow', label: '影' },
  { id: 'neon', label: 'ネオン' },
  { id: 'label', label: '帯' },
  { id: 'plain', label: 'なし' },
];

/** 明るい色か（フチや帯の文字を、反対の明るさにするため） */
function isLight(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 165;
}

const AROUND = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2), Math.sin((i / 12) * Math.PI * 2)]);

/** 飾りつきの文字。フチは同じ文字を12方向にずらして重ね、くっきりした太いふちにする */
function LookText({ text, look, color, size, font }: { text: string; look: TextLook; color: string; size: number; font?: object | null }) {
  const base = [{ color, fontSize: size, lineHeight: size * 1.36, fontWeight: '900' as const, textAlign: 'center' as const }, font];
  const edge = isLight(color) ? '#2B2233' : '#FFFFFF';
  if (look === 'label')
    return (
      <View style={{ backgroundColor: color, borderRadius: size * 0.22, paddingHorizontal: size * 0.42, paddingVertical: size * 0.06 }}>
        <Text allowFontScaling={false} style={[base, { color: edge }]}>{text}</Text>
      </View>
    );
  if (look === 'shadow') return <Text allowFontScaling={false} style={[base, { textShadowColor: '#00000099', textShadowRadius: size * 0.14, textShadowOffset: { width: size * 0.03, height: size * 0.07 } }]}>{text}</Text>;
  if (look === 'neon')
    return (
      <View>
        <Text allowFontScaling={false} style={[base, { position: 'absolute', left: 0, right: 0, textShadowColor: color, textShadowRadius: size * 0.55, textShadowOffset: { width: 0, height: 0 } }]}>{text}</Text>
        <Text allowFontScaling={false} style={[base, { color: '#FFFFFF', textShadowColor: color, textShadowRadius: size * 0.2, textShadowOffset: { width: 0, height: 0 } }]}>{text}</Text>
      </View>
    );
  if (look === 'plain') return <Text allowFontScaling={false} style={base}>{text}</Text>;
  const o = size * 0.075;
  return (
    <View style={{ padding: o }}>
      {AROUND.map(([x, y], i) => (
        <Text key={i} allowFontScaling={false} accessible={false} style={[base, { position: 'absolute', left: o + x * o, right: o - x * o, top: o + y * o, color: edge }]}>{text}</Text>
      ))}
      <Text allowFontScaling={false} style={base}>{text}</Text>
    </View>
  );
}

/**
 * テンプレートの上に直接文字を打ち込むレイヤー。
 * 何もないところをタップ → その場所に入力欄。文字はドラッグで移動、タップで選択（下のツールで色・大きさ）
 */
export function TextLayers({
  width,
  height,
  k,
  scale,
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
  /** 配置の1単位の大きさ */
  k: number;
  /** 画面に見せるときの縮小（指の動きを、縮める前の長さに直すため） */
  scale: number;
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
    const l: TextLayer = { id: String(Date.now()), text: '', x: clamp(x / width, 0.05, 0.95), y: clamp(y / height, 0.05, 0.95), size: Math.round(width / k / 11), color: '#FFFFFF', look: 'edge' };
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
          k={k}
          scale={scale}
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
  k,
  scale,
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
  k: number;
  scale: number;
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
    onUpdate: (e) => setDrag({ x: clamp(start.current.x + e.translationX / (width * scale), 0, 1), y: clamp(start.current.y + e.translationY / (height * scale), 0, 1) }),
    onDeactivate: (e) => {
      setDrag(null);
      onMove(clamp(start.current.x + e.translationX / (width * scale), 0, 1), clamp(start.current.y + e.translationY / (height * scale), 0, 1));
    },
  });
  const tap = useTapGesture({ runOnJS: true, enabled: !editing, onActivate: onTap });
  const gesture = useCompetingGestures(pan, tap);
  const pos = drag ?? l;
  const size = l.size * k;
  const input = [{ color: isLight(l.color) ? '#FFFFFF' : l.color, fontSize: size, fontWeight: '900' as const, textAlign: 'center' as const, backgroundColor: isLight(l.color) ? '#2B2233B0' : '#FFFFFFD0', borderRadius: 6 * k }, font];
  return (
    // つかめるのは文字そのもの（外側の枠はキャンバスの幅の9割あるので、空いたところのタップを通す）
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: pos.x * width - width * 0.45,
        top: pos.y * height - (l.img ? size : size * 0.75),
        width: width * 0.9,
        alignItems: 'center',
      }}>
      <GestureDetector gesture={gesture}>
        <View style={{ borderWidth: 1.5 / scale, borderColor: selected ? '#FF5C9A' : 'transparent', borderStyle: 'dashed', borderRadius: 6 / scale, paddingHorizontal: 4 / scale, transform: [{ rotate: `${l.r ?? 0}deg` }] }}>
          {l.img ? (
            <ItemImg name={l.img} size={size * 2} />
          ) : editing ? (
            <TextInput autoFocus multiline value={l.text} onChangeText={onText} onBlur={onDone} placeholder="文字を入力" placeholderTextColor="#FFFFFFAA" style={[input, { minWidth: 120 * k, paddingHorizontal: 8 * k, paddingVertical: 2 * k }]} maxLength={60} />
          ) : (
            <LookText text={l.text} look={l.look} color={l.color} size={size} font={font} />
          )}
        </View>
      </GestureDetector>
    </View>
  );
}
