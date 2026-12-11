import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { Button } from '@/components/ui';
import { RARITY } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

import { RarityCard } from './decor';

/** ログインでもらえたアイテムの受け取り画面（推しを1人以上登録してから表示） */
export function GiftModal() {
  const { gift, clearGift, data } = useStore();
  // チュートリアルが終わってから出す
  const visible = gift.length > 0 && data.oshis.length > 0 && !!data.tutorialDone;
  const [pop] = useState(() => new Animated.Value(0));
  const [spin] = useState(() => new Animated.Value(0));
  const best = gift.some((i) => i.rarity === 'SSR') ? 'SSR' : gift.some((i) => i.rarity === 'SR') ? 'SR' : undefined;

  useEffect(() => {
    if (!visible) return;
    pop.setValue(0);
    spin.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 80, useNativeDriver: true }),
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 6000, easing: Easing.linear, useNativeDriver: true })),
    ]).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [visible, pop, spin]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={clearGift}>
      <View style={{ flex: 1, backgroundColor: '#000A', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {/* 後光 */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 520,
            height: 520,
            borderRadius: 260,
            opacity: 0.35,
            borderWidth: 60,
            borderColor: best ? RARITY[best].glow : '#FFFFFF',
            borderStyle: 'dotted',
            transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          }}
        />
        <Animated.View style={{ backgroundColor: T.card, borderRadius: 28, padding: 22, gap: 14, width: '100%', alignItems: 'center', transform: [{ scale: pop }] }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: T.accent, letterSpacing: 2 }}>{best ? `${best} GET!!` : 'PRESENT'}</Text>
          <Text style={{ fontSize: 18, fontWeight: '900', color: T.text }}>ログイン{data.login?.total ?? 1}日目のプレゼント</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
            {gift.map((i) => (
              <View key={i.id} style={{ alignItems: 'center', gap: 4 }}>
                <RarityCard item={i} size={gift.length > 3 ? 78 : 104} />
                <Text style={{ fontSize: 12, fontWeight: '800', color: T.text }} numberOfLines={1}>
                  {i.name}
                </Text>
              </View>
            ))}
          </View>
          {(data.login?.streak ?? 0) >= 2 ? <Text style={{ color: T.sub }}>連続 {data.login?.streak} 日ログイン中！</Text> : null}
          <Button
            title="さっそく飾る"
            style={{ alignSelf: 'stretch' }}
            onPress={() => {
              clearGift();
              router.push('/myhome');
            }}
          />
          <Button title="受け取る" kind="secondary" style={{ alignSelf: 'stretch' }} onPress={clearGift} />
        </Animated.View>
      </View>
    </Modal>
  );
}
