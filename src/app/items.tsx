import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { RarityCard } from '@/components/decor';
import { LoginBonusCard } from '@/components/login-bonus';
import { Button, Card, s } from '@/components/ui';
import { ITEM_TYPE_LABELS, ITEMS, ownedItemIds, RARITY, type ItemType } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

/** 種類ごとの、使える場所 */
const GROUPS: { type: ItemType; use: string }[] = [
  { type: 'frame', use: '画像を作る' },
  { type: 'sticker', use: '画像を作る・グッズのデコ・模様替え' },
  { type: 'background', use: 'きせかえ・画像を作る' },
  { type: 'effect', use: '画像を作る' },
  { type: 'room', use: 'マイホームの模様替え（壁と床）' },
  { type: 'prop', use: '画像を作る・模様替え' },
];

export default function Items() {
  const { data } = useStore();
  const owned = new Set(ownedItemIds(data));
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {data.login ? <LoginBonusCard login={data.login} /> : null}

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={s.h2}>アイテム</Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: T.accent }}>
            {owned.size}/{ITEMS.length}
          </Text>
        </View>
        <Text style={s.sub}>ガチャの「きせかえコレクション」で増やせます。すべての推しで使えます。</Text>
        <Button title="ガチャを見る" kind="secondary" onPress={() => router.push('/gacha?series=deco')} />
      </Card>

      {GROUPS.map(({ type, use }) => (
        <View key={type} style={{ gap: 8 }}>
          <View>
            <Text style={s.h2}>{ITEM_TYPE_LABELS[type]}</Text>
            <Text style={[s.sub, { fontSize: 11 }]}>使える場所：{use}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {ITEMS.filter((i) => i.type === type).map((i) => {
              const has = owned.has(i.id);
              return (
                <View key={i.id} accessible accessibilityLabel={`${RARITY[i.rarity].label} ${i.name}、${has ? '入手済み' : '未入手。ガチャで当たります'}`} style={{ width: 78, alignItems: 'center', gap: 3 }}>
                  <RarityCard item={i} size={74} owned={has} locked={has ? undefined : 'ガチャ'} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: has ? T.text : T.sub }} numberOfLines={1}>
                    {i.name}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
