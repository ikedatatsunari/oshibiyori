import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { CHARA } from '@/lib/chara';
import { offerSwap } from '@/lib/starter';
import { useStore } from '@/lib/store';

import { OshiAvatar } from './ui';

/** 龍青を自分の推しに変えるボタン。見本の飾りつけのままの間だけ出る（lib/starter.ts の offerSwap） */
export function SwapOshiButton() {
  const { data } = useStore();
  if (!offerSwap(data, CHARA)) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="自分の推しに変える"
      accessibilityHint={`${CHARA.shortName}と入れ替える推しの登録を開きます。飾りつけは残ります`}
      onPress={() => router.push({ pathname: '/oshi/edit', params: { swap: '1' } })}
      style={({ pressed }) => ({ borderRadius: 999, shadowColor: '#FF5C9A', shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
      <LinearGradient colors={['#F0438A', '#A04CF0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 999, paddingVertical: 9, paddingLeft: 10, paddingRight: 20, borderWidth: 1.5, borderColor: '#FFFFFF66' }}>
        <View style={{ flexDirection: 'row' }}>
          <OshiAvatar oshi={data.oshis[0]} size={40} />
          <View style={{ width: 40, height: 40, borderRadius: 20, marginLeft: -12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Text allowFontScaling={false} style={{ color: '#D92B78', fontSize: 24, lineHeight: 28, fontWeight: '700' }}>
              ＋
            </Text>
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '900' }}>
            自分の推しに変える
          </Text>
          <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '600' }}>
            飾りつけはこのまま使えます
          </Text>
        </View>
        <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800' }}>
          ›
        </Text>
      </LinearGradient>
    </Pressable>
  );
}
