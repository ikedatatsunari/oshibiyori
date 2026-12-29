import { Pressable, ScrollView, Text, View } from 'react-native';

import { ITEMS, RARITY, type Item, type ItemType } from '@/lib/items';

import { DecoTile } from './gacha/deco-art';
import { T } from '@/lib/theme';

/** 持っているアイテムから選ぶ（未入手はロック表示）。multi なら複数選択 */
export function ItemPicker({
  type,
  owned,
  value,
  onChange,
  multi = 0,
  allowNone = true,
}: {
  type: ItemType;
  owned: string[];
  value: string[];
  onChange: (ids: string[]) => void;
  multi?: number;
  allowNone?: boolean;
}) {
  const list = ITEMS.filter((i) => i.type === type);
  const has = new Set(owned);
  const toggle = (id: string) => {
    if (multi) {
      if (value.includes(id)) onChange(value.filter((v) => v !== id));
      else if (value.length < multi) onChange([...value, id]);
      else onChange([...value.slice(1), id]);
    } else {
      onChange(value[0] === id && allowNone ? [] : [id]);
    }
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
      {allowNone && !multi ? (
        <Tile name="なし" selected={value.length === 0} onPress={() => onChange([])} />
      ) : null}
      {list.map((i) =>
        has.has(i.id) ? (
          <Tile key={i.id} item={i} name={i.name} selected={value.includes(i.id)} onPress={() => toggle(i.id)} />
        ) : (
          <Tile key={i.id} name="ガチャ" locked />
        ),
      )}
    </ScrollView>
  );
}

function Tile({ item, name, selected, locked, onPress }: { item?: Item; name: string; selected?: boolean; locked?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!locked }}
      accessibilityLabel={locked ? '未入手、ガチャのきせかえで当たります' : name}
      disabled={locked}
      onPress={onPress}
      style={{
        width: 72,
        height: 80,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        backgroundColor: locked ? '#F4EEF2' : T.card,
        borderWidth: 2,
        borderColor: selected ? T.accent : item ? RARITY[item.rarity].colors[1] + '55' : T.line,
        opacity: locked ? 0.6 : 1,
      }}>
      {item ? <DecoTile item={item} size={46} /> : <Text style={{ fontSize: 24 }}>{locked ? '🔒' : '∅'}</Text>}
      <Text style={{ fontSize: 11, color: locked ? T.sub : T.text, fontWeight: '600' }} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

export function NoItemsHint() {
  return (
    <View>
      <Text style={{ color: T.sub, fontSize: 12 }}>アイテムはガチャの「きせかえ」で増やせます</Text>
    </View>
  );
}
