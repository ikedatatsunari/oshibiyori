// 案内を途中で閉じた人のホームに出す「つづき」
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { deleteFileQuietly } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { endGuide, guideWaiting, setGuide } from '@/lib/tutorial';

import { GoldRing, HomePanel } from '../home-look';

export function GuideCard() {
  const { data, update } = useStore();
  if (!guideWaiting(data)) return null;
  const gift = !data.gacha?.starterPull;
  const close = () => {
    let files: string[] = [];
    update((d) => {
      const r = endGuide(d);
      files = r.files;
      return r.data;
    });
    files.forEach(deleteFileQuietly);
  };
  return (
    <HomePanel radius={22} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${CHARA.shortName}の案内のつづき${gift ? '。SSR確定ガチャが1回残っています' : ''}`} onPress={() => update((d) => setGuide(d, { open: true }, CHARA))} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, opacity: pressed ? 0.7 : 1 })}>
        <View style={{ width: 44, height: 44 }}>
          <Image source={CHARA_IMAGES.ryusei_icon} style={{ width: 44, height: 44, borderRadius: 22 }} contentFit="cover" />
          <GoldRing size={44} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: T.text, fontWeight: '900', fontSize: 15 }}>{CHARA.shortName}の案内のつづき</Text>
          <Text style={{ color: gift ? '#A35F00' : T.sub, fontWeight: '700', fontSize: 12 }}>{gift ? 'SSR確定ガチャが1回残っています' : 'とじたところから見られます'}</Text>
        </View>
        <Text style={{ color: T.accent, fontWeight: '900', fontSize: 20 }}>›</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="つづきのお知らせを消す" accessibilityHint="案内は、設定の「使い方を聞く」からまた見られます" hitSlop={6} onPress={close} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: T.sub, fontSize: 18 }}>×</Text>
      </Pressable>
    </HomePanel>
  );
}
