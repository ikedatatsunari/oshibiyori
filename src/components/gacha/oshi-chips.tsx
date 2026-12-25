// ガチャまわりの画面で「どの推しの景品を見るか」を選ぶ横並びのボタン
import { Pressable, ScrollView, Text } from 'react-native';

import { OshiAvatar } from '@/components/ui';
import { T } from '@/lib/theme';
import type { Oshi } from '@/lib/types';

export function OshiChips({ oshis, value, onChange, light }: { oshis: Oshi[]; value?: string; onChange: (id: string) => void; /** 明るい画面（マイホーム）で使う */ light?: boolean }) {
  if (oshis.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {oshis.map((o) => {
        const on = o.id === value;
        const bg = light ? (on ? T.accent : T.bg) : on ? '#FFFFFF' : '#FFFFFF1A';
        const line = light ? (on ? T.accent : T.line) : on ? '#FFFFFF' : '#FFFFFF33';
        const ink = light ? (on ? '#FFFFFF' : T.text) : on ? '#0A1633' : '#FFFFFFCC';
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${o.name}の景品`}
            onPress={() => onChange(o.id)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4, paddingRight: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: bg, borderWidth: 1, borderColor: line }}>
            <OshiAvatar oshi={o} size={26} />
            <Text maxFontSizeMultiplier={1.5} style={{ color: ink, fontWeight: '800', fontSize: 13, maxWidth: 120 }} numberOfLines={1}>
              {o.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
