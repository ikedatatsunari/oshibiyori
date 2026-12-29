// 提供割合の一覧（ガチャの画面と、案内の最後の確定ガチャで使う）
import { Text, View } from 'react-native';

import { placeLabel, typeLabel, type GachaItem, type GachaRarity } from '@/lib/gacha/catalog';
import { formatRate, oddsTable } from '@/lib/gacha/engine';

import { RarityTag } from './items';

export function OddsBlock({ pool, title, note, floor = 0 }: { pool: GachaItem[]; title: string; note: string; floor?: GachaRarity }) {
  const table = oddsTable(pool, floor);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: '#BFE3FF', fontSize: 12, lineHeight: 18 }}>{note}</Text>
      </View>
      {table.map((r) => (
        <View key={r.label} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <RarityTag r={r.rarity} size={14} />
            <Text style={{ color: '#FFF', fontWeight: '900' }}>{formatRate(r.rate)}</Text>
          </View>
          {r.items.map((x) => (
            <View key={x.item.id} style={{ flexDirection: 'row', paddingLeft: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFFCC', fontSize: 13 }}>
                  {x.item.name}（{typeLabel(x.item)}）
                </Text>
                {placeLabel(x.item) ? <Text style={{ color: '#BFE3FFB3', fontSize: 11 }}>{placeLabel(x.item)}</Text> : null}
              </View>
              <Text style={{ color: '#FFFFFFCC', fontSize: 13 }}>{x.rate.toFixed(2)}%</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
