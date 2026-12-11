import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { DecorBackdrop, DecoratedPhoto } from '@/components/decor';
import { ItemPicker } from '@/components/item-picker';
import { Button, Label, s } from '@/components/ui';
import { readableTextColor } from '@/lib/colors';
import { itemById } from '@/lib/items';
import { useOshi, useStore } from '@/lib/store';
import type { Decor } from '@/lib/types';

export default function Decorate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { data, saveOshi } = useStore();
  const [decor, setDecor] = useState<Decor>(oshi?.decor ?? {});
  if (!oshi) return null;
  const owned = data.login?.owned ?? [];
  const fg = readableTextColor(itemById(decor.background)?.colors?.[0] ?? oshi.colors[0] ?? '#FF6FA5');

  const one = (k: keyof Omit<Decor, 'stickers'>) => (ids: string[]) => setDecor((d) => ({ ...d, [k]: ids[0] }));

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <DecorBackdrop colors={oshi.colors} decor={decor} style={{ borderRadius: 24, height: 260, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <DecoratedPhoto oshi={oshi} size={150} decor={decor} />
        <Text style={{ color: fg, fontSize: 20, fontWeight: '900' }}>{oshi.name}</Text>
      </DecorBackdrop>

      <Label>フレーム</Label>
      <ItemPicker type="frame" owned={owned} value={decor.frame ? [decor.frame] : []} onChange={one('frame')} />
      <Label>スタンプ（3つまで）</Label>
      <ItemPicker type="sticker" owned={owned} value={decor.stickers ?? []} onChange={(ids) => setDecor((d) => ({ ...d, stickers: ids }))} multi={3} />
      <Label>背景</Label>
      <ItemPicker type="background" owned={owned} value={decor.background ? [decor.background] : []} onChange={one('background')} />
      <Label>エフェクト</Label>
      <ItemPicker type="effect" owned={owned} value={decor.effect ? [decor.effect] : []} onChange={one('effect')} />

      <View style={{ gap: 8 }}>
        <Text style={s.sub}>飾り付けは推しの画面・マイホーム・お祝い画像に反映されます。アイテムは毎日アプリを開くと増えていきます。</Text>
        <Button
          title="この飾り付けにする"
          onPress={() => {
            saveOshi({ ...oshi, decor });
            router.back();
          }}
        />
      </View>
    </ScrollView>
  );
}
