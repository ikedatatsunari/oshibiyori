import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DecoEditor } from '@/components/deco-editor';
import { DecorBackdrop } from '@/components/decor';
import { ItemPicker } from '@/components/item-picker';
import { Label, s } from '@/components/ui';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { defaultOshiLayers } from '@/lib/layers';
import type { Decor } from '@/lib/types';

export default function Decorate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { data, saveOshi } = useStore();
  const [decor, setDecor] = useState<Decor>(oshi?.decor ?? {});
  if (!oshi) return null;
  const owned = data.login?.owned ?? [];
  const layers = decor.layers ?? defaultOshiLayers(oshi.id, decor);
  const one = (k: 'background' | 'effect') => (ids: string[]) => setDecor((d) => ({ ...d, [k]: ids[0] }));

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                // テンプレート用に、置いたスタンプとメイン写真のフレームも控えておく
                const main = layers.find((l) => l.kind === 'oshi' && l.ref === oshi.id);
                saveOshi({ ...oshi, decor: { ...decor, layers, frame: main?.frame ?? decor.frame, stickers: layers.filter((l) => l.kind === 'item').map((l) => l.ref).slice(0, 3) } });
                router.back();
              }}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>保存</Text>
            </Pressable>
          ),
        }}
      />
      <DecoEditor
        layers={layers}
        onChange={(l) => setDecor((d) => ({ ...d, layers: l }))}
        oshis={[oshi, ...data.oshis.filter((o) => o.id !== oshi.id)]}
        owned={owned}
        tabs={['sticker', 'prop', 'frame', 'oshi']}
        background={(w, h) => <DecorBackdrop colors={oshi.colors} decor={decor} style={{ position: 'absolute', width: w, height: h }} />}
        extra={
          <>
            <Label>背景</Label>
            <ItemPicker type="background" owned={owned} value={decor.background ? [decor.background] : []} onChange={one('background')} />
            <Label>エフェクト</Label>
            <ItemPicker type="effect" owned={owned} value={decor.effect ? [decor.effect] : []} onChange={one('effect')} />
            <Text style={s.sub}>飾り付けは推しの画面・お祝い画像に反映されます。アイテムは毎日アプリを開くと増えていきます。</Text>
          </>
        }
      />
    </View>
  );
}
