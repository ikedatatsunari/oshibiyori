import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, useLongPressGesture, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { GoldRing } from '@/components/home-look';
import { OshiAvatar } from '@/components/ui';
import { T } from '@/lib/theme';
import type { Oshi } from '@/lib/types';

const SIZE = 44;
const GAP = 10;
const STEP = SIZE + GAP;

export function moveItem<X>(list: X[], from: number, to: number): X[] {
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}

/**
 * ホーム左上の推しアイコン。タップでホームの推しを切り替え。
 * 長押しで並び替えモード → ドラッグ（スワイプ）で移動、またはタップ→移動先をタップで入れ替え
 */
export function OshiSwitcher({ oshis, current, sub, onSelect, onReorder }: { oshis: Oshi[]; current?: string; sub: string; onSelect: (id: string) => void; onReorder: (ids: string[]) => void }) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number } | null>(null);
  const [wiggle] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!editing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wiggle, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: -1, duration: 220, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: 0, duration: 110, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      wiggle.setValue(0);
    };
  }, [editing, wiggle]);

  const ids = oshis.map((o) => o.id);
  const from = drag ? ids.indexOf(drag.id) : -1;
  const to = drag ? Math.max(0, Math.min(ids.length - 1, from + Math.round(drag.dx / STEP))) : -1;

  const commit = (id: string, target: number) => {
    const i = ids.indexOf(id);
    if (i < 0 || i === target) return;
    onReorder(moveItem(ids, i, target));
    Haptics.selectionAsync().catch(() => {});
  };

  const finish = () => {
    setEditing(false);
    setPicked(null);
  };

  return (
    <View style={{ gap: 6 }}>
      <ScrollView horizontal scrollEnabled={!editing} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: GAP, alignItems: 'center', paddingVertical: 4 }}>
        {oshis.map((o, i) => {
          // ドラッグ中、ほかのアイコンは空いた場所へずれる
          let shift = 0;
          if (drag && o.id !== drag.id) {
            if (from < to && i > from && i <= to) shift = -STEP;
            if (from > to && i < from && i >= to) shift = STEP;
          }
          return (
            <Icon
              key={o.id}
              oshi={o}
              selected={o.id === current}
              editing={editing}
              picked={picked === o.id}
              dx={drag?.id === o.id ? drag.dx : shift}
              lifted={drag?.id === o.id}
              wiggle={wiggle}
              onTap={() => {
                if (!editing) return onSelect(o.id);
                if (!picked) return setPicked(o.id);
                if (picked === o.id) return setPicked(null);
                commit(picked, i);
                setPicked(null);
              }}
              onLong={() => {
                if (editing) return;
                setEditing(true);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
              }}
              onDrag={(dx) => setDrag({ id: o.id, dx })}
              onDrop={(dx) => {
                const target = Math.max(0, Math.min(ids.length - 1, i + Math.round(dx / STEP)));
                setDrag(null);
                commit(o.id, target);
              }}
            />
          );
        })}
        {editing ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel="推しを追加" onPress={() => router.push('/oshi/edit')} style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: '#FFFBF5', alignItems: 'center', justifyContent: 'center' }}>
            <GoldRing size={SIZE} />
            <Text style={{ color: '#A8762A', fontSize: 22, marginTop: -2 }}>＋</Text>
          </Pressable>
        )}
      </ScrollView>
      {editing ? (
        // 完了は横に流れる列の外に置く（並べ替え中は列が動かないので、推しが多いと列の中の完了に届かない）
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, color: sub, fontSize: 11 }}>{picked ? '移動先のアイコンをタップ' : 'ドラッグで移動／タップして移動先をタップ'}</Text>
          <Pressable accessibilityRole="button" onPress={finish} style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>完了</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Icon({
  oshi,
  selected,
  editing,
  picked,
  dx,
  lifted,
  wiggle,
  onTap,
  onLong,
  onDrag,
  onDrop,
}: {
  oshi: Oshi;
  selected: boolean;
  editing: boolean;
  picked: boolean;
  dx: number;
  lifted: boolean;
  wiggle: Animated.Value;
  onTap: () => void;
  onLong: () => void;
  onDrag: (dx: number) => void;
  onDrop: (dx: number) => void;
}) {
  const tap = useTapGesture({ runOnJS: true, onActivate: onTap });
  const long = useLongPressGesture({ runOnJS: true, enabled: !editing, minDuration: 400, onActivate: onLong });
  const pan = usePanGesture({
    runOnJS: true,
    enabled: editing,
    minDistance: 4,
    onUpdate: (e) => onDrag(e.translationX),
    onDeactivate: (e) => onDrop(e.translationX),
  });
  const gesture = useCompetingGestures(pan, long, tap);
  const active = selected && !editing;
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={editing ? `${oshi.name}を移動` : `${oshi.name}をホームに出す`}
        accessibilityHint={editing ? undefined : '長押しで並び替え'}
        style={{
          zIndex: lifted ? 10 : 0,
          opacity: editing ? 1 : selected ? 1 : 0.6,
          borderRadius: SIZE,
          borderWidth: picked ? 2.5 : 0,
          borderColor: T.accent,
          transform: [
            { translateX: dx },
            { scale: lifted ? 1.18 : active ? 1 : editing ? 0.95 : 0.88 },
            { rotate: editing && !lifted ? wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '5deg'] }) : '0deg' },
          ],
        }}>
        <OshiAvatar oshi={oshi} size={SIZE} />
        <GoldRing size={SIZE} />
      </Animated.View>
    </GestureDetector>
  );
}
