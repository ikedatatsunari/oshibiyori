import { router } from 'expo-router';
import { Modal, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

/** ログインでもらえたアイテムの受け取り画面（推しを1人以上登録してから表示） */
export function GiftModal() {
  const { gift, clearGift, data } = useStore();
  const visible = gift.length > 0 && data.oshis.length > 0;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={clearGift}>
      <View style={{ flex: 1, backgroundColor: '#0006', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <View style={{ backgroundColor: T.card, borderRadius: 24, padding: 24, gap: 14, width: '100%', alignItems: 'center' }}>
          <Text style={{ fontSize: 40 }}>🎁</Text>
          <Text style={{ fontSize: 18, fontWeight: '900', color: T.text }}>ログイン{data.login?.total ?? 1}日目のプレゼント</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
            {gift.map((i) => (
              <View key={i.id} style={{ alignItems: 'center', width: 76 }}>
                <Text style={{ fontSize: 34 }}>{i.icon}</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: T.text }} numberOfLines={1}>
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
        </View>
      </View>
    </Modal>
  );
}
