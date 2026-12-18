import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ITEMS } from '@/lib/items';
import { FLOORS, SLOTS, WALLS, type SlotKind } from '@/lib/room3d';
import { T } from '@/lib/theme';
import type { GoodsItem, Oshi, Room3D, SlotItem } from '@/lib/types';

import { CutoutSticker, FramedPhoto, ItemIcon } from './decor';
import { GachaRoomTiles } from './gacha/room-tiles';
import { Chip, Label } from './ui';

const GROUPS: { kind: SlotKind; label: string }[] = [
  { kind: 'floor', label: '床' },
  { kind: 'shelf', label: '棚' },
  { kind: 'wall', label: '壁' },
  { kind: 'desk', label: '机' },
];

/** 3Dの部屋の飾り付け：置き場所を選んで、トレイから置くものをタップ */
export function Room3DEditor({
  room,
  onChange,
  oshis,
  goods,
  owned,
  selected,
  onSelect,
}: {
  room: Room3D;
  onChange: (r: Room3D) => void;
  oshis: Oshi[];
  goods: GoodsItem[];
  owned: string[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const [group, setGroup] = useState<SlotKind>('floor');
  const slots = SLOTS.filter((s) => s.kind === group);
  const put = (it: SlotItem | undefined) => {
    if (selected) onChange({ ...room, slots: { ...room.slots, [selected]: it } });
  };
  const items = ITEMS.filter((i) => (i.type === 'sticker' || i.type === 'prop') && owned.includes(i.id) && i.img);
  const isSel = (it: SlotItem) => {
    const cur = selected ? room.slots[selected] : undefined;
    return cur?.kind === it.kind && cur.ref === it.ref;
  };
  const tile = (key: string, it: SlotItem, label: string, icon: React.ReactNode) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${label}を置く`} onPress={() => put(it)} style={{ alignItems: 'center', gap: 3, width: 68 }}>
      <View style={{ width: 62, height: 62, borderRadius: 16, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: isSel(it) ? T.accent : 'transparent' }}>{icon}</View>
      <Text numberOfLines={1} style={{ fontSize: 10, color: T.text }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {GROUPS.map((g) => (
          <Chip
            key={g.kind}
            label={g.label}
            selected={group === g.kind}
            onPress={() => {
              setGroup(g.kind);
              onSelect(SLOTS.find((s) => s.kind === g.kind)!.id);
            }}
          />
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {slots.map((s) => {
          const filled = !!room.slots[s.id];
          return (
            <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: selected === s.id }} onPress={() => onSelect(s.id)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: selected === s.id ? T.accent : T.accentSoft }}>
              <Text style={{ color: selected === s.id ? '#fff' : T.accent, fontWeight: '700', fontSize: 12 }}>
                {filled ? '● ' : '○ '}
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {selected ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="外す" onPress={() => put(undefined)} style={{ alignItems: 'center', gap: 3, width: 68 }}>
            <View style={{ width: 62, height: 62, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: T.sub, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 20, color: T.sub }}>✕</Text>
            </View>
            <Text style={{ fontSize: 10, color: T.text }}>外す</Text>
          </Pressable>
          {oshis.filter((o) => o.cutoutUri).map((o) => tile(`c-${o.id}`, { kind: 'cutout', ref: o.id }, `✂︎${o.name}`, <CutoutSticker uri={o.cutoutUri!} size={54} outline={2} shadow={false} />))}
          {oshis.filter((o) => o.photoUri).map((o) => tile(`o-${o.id}`, { kind: 'oshi', ref: o.id }, o.name, <FramedPhoto oshi={o} size={50} frameId={o.decor?.frame} round={false} />))}
          {goods.map((g) => tile(`g-${g.id}`, { kind: 'goods', ref: g.id }, g.name, <CutoutSticker uri={g.imageUri} size={54} outline={g.cutout ? 2 : 0} shadow={false} />))}
          {items.map((i) => tile(`i-${i.id}`, { kind: 'item', ref: i.id }, i.name, <ItemIcon item={i} size={46} />))}
          <GachaRoomTiles put={put} isSel={isSel} />
        </ScrollView>
      ) : (
        <Text style={{ color: T.sub, fontSize: 12 }}>置き場所を選んでください</Text>
      )}

      <Label>壁の色</Label>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {WALLS.map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={`壁の色 ${c}`} onPress={() => onChange({ ...room, wall: c })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: room.wall === c ? 3 : 1, borderColor: room.wall === c ? T.accent : '#0002' }} />
        ))}
      </View>
      <Label>床</Label>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {FLOORS.map((f) => (
          <Chip key={f.id} label={f.label} selected={room.floor === f.id} onPress={() => onChange({ ...room, floor: f.id })} />
        ))}
      </View>
    </View>
  );
}
