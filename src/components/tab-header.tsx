import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { T } from '@/lib/theme';

/** タブ画面の大きな見出し（右にボタンを置ける） */
export function TabHeader({ title, right, sub, color = T.text }: { title: string; right?: ReactNode; sub?: string; color?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 4, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        {sub ? <Text style={{ color: T.sub, fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>{sub}</Text> : null}
        <Text accessibilityRole="header" style={{ color, fontSize: 28, fontWeight: '900' }}>
          {title}
        </Text>
      </View>
      {right ? <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingBottom: 6 }}>{right}</View> : null}
    </View>
  );
}
