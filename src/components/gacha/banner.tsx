import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { formatYMD } from '@/lib/dates';
import { GACHA_BANNER } from '@/lib/gacha/catalog';
import { canFree, diamonds, newGachaState } from '@/lib/gacha/engine';
import { useStore } from '@/lib/store';

import { ItemImg } from '../decor';
import { RIM } from '../home-look';
import { Allow3D } from '../item3d';
import { GACHA_IMAGES } from './items';

/** ホーム・マイホームに置くガチャの入口。今日の無料1回が残っていれば目立たせる */
export function GachaBanner() {
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const g = data.gacha ?? newGachaState();
  const today = formatYMD(new Date());
  const free = canFree(g, today);
  const bonus = g.loginNotice?.date === today ? g.loginNotice : undefined;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`推しカードガチャ${free ? '、今日の無料1回あり' : ''}`} onPress={() => router.push('/gacha')} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <LinearGradient colors={RIM} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 2 }}>
        <View style={{ borderRadius: 18, overflow: 'hidden', height: 92, justifyContent: 'center', paddingHorizontal: 16 }}>
          <Image source={GACHA_IMAGES.bg} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" contentPosition="center" />
          <LinearGradient colors={['#050913EE', '#05091355']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          {/* 動く絵を増やさないよう、宝石は止めておく。FREE の札があるときは札の左に置く */}
          {width >= 360 ? (
            <Allow3D on={false}>
              <ItemImg name="st-gem" size={72} style={{ position: 'absolute', right: free ? 76 : 34, top: 18 }} />
            </Allow3D>
          ) : null}
          <LinearGradient pointerEvents="none" colors={['#FFFFFF2E', '#FFFFFF00']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 34 }} />
          <Text style={{ color: '#BFE3FF', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>{GACHA_BANNER.title}</Text>
          <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '900' }}>推しカードガチャ</Text>
          <Text style={{ color: '#FFFFFFCC', fontSize: 12 }}>
            {bonus ? `ログインボーナス 💎+${bonus.dia}` : free ? '今日の無料1回が引けます' : `💎 ${diamonds(g).toLocaleString('ja-JP')}・🎫 ${g.tickets}`}
          </Text>
          {free ? (
            <View style={{ position: 'absolute', right: 14, top: 14, backgroundColor: '#FF5C9A', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 12 }}>FREE</Text>
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </Pressable>
  );
}
