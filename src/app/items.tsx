import { ScrollView, Text, View } from 'react-native';

import { ItemIcon, RarityCard } from '@/components/decor';
import { Card, s } from '@/components/ui';
import { ITEM_TYPE_LABELS, ITEMS, nextReward, RARITY, type ItemType } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

const ORDER: ItemType[] = ['frame', 'sticker', 'background', 'effect', 'room', 'prop'];

export default function Items() {
  const { data } = useStore();
  const login = data.login;
  const owned = new Set(login?.owned ?? []);
  const next = nextReward(login);
  // 前回のプレゼント（またはスタート）から次のプレゼントまでの進み具合
  const prevTotal = Math.max(0, ...ITEMS.filter((i) => i.total !== undefined && i.total <= (login?.total ?? 0)).map((i) => i.total!));
  const progress = next ? ((login?.total ?? 0) - prevTotal) / Math.max(1, next.item.total! - prevTotal) : 1;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <Stat label="ログイン日数" value={`${login?.total ?? 0}日`} />
          <Stat label="連続ログイン" value={`${login?.streak ?? 0}日`} />
          <Stat label="アイテム" value={`${owned.size}/${ITEMS.length}`} />
        </View>
        {next ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ItemIcon item={next.item} size={36} />
              <Text style={{ color: T.text, fontWeight: '700', flex: 1 }}>
                次のプレゼント：{RARITY[next.item.rarity].label}「{next.item.name}」あと{next.inDays}日
              </Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: T.accentSoft, overflow: 'hidden' }}>
              <View style={{ width: `${Math.max(6, Math.min(100, progress * 100))}%`, height: 8, backgroundColor: T.accent }} />
            </View>
          </View>
        ) : (
          <Text style={{ color: T.text, fontWeight: '700' }}>すべてのアイテムを集めました！</Text>
        )}
        <Text style={s.sub}>1日1回アプリを開くとログイン日数が増えます。連続ログインでもらえる限定アイテムもあります。</Text>
      </Card>

      {ORDER.map((type) => (
        <View key={type} style={{ gap: 8 }}>
          <Text style={s.h2}>{ITEM_TYPE_LABELS[type]}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {ITEMS.filter((i) => i.type === type).map((i) => {
              const has = owned.has(i.id);
              return (
                <View
                  key={i.id}
                  accessible
                  accessibilityLabel={has ? `${RARITY[i.rarity].label} ${i.name}、入手済み` : `${RARITY[i.rarity].label}、未入手。${i.total ? `ログイン${i.total}日目` : `連続${i.streak}日`}でもらえます`}
                  style={{ width: 78, alignItems: 'center', gap: 3 }}>
                  <RarityCard item={i} size={74} owned={has} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: has ? T.text : T.sub }} numberOfLines={1}>
                    {has ? i.name : '？？？'}
                  </Text>
                  <Text style={{ fontSize: 10, color: T.sub }}>{i.total ? `${i.total}日目` : `連続${i.streak}日`}</Text>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text style={{ fontSize: 22, fontWeight: '900', color: T.accent }}>{value}</Text>
      <Text style={s.sub}>{label}</Text>
    </View>
  );
}
