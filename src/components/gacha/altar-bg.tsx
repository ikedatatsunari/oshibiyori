// マイ祭壇の背景（ダイヤで買える）。画像ファイルを使わず、グラデーションと記号で描く
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Text, View, type ImageSourcePropType } from 'react-native';

import { tone } from './items';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export const ALTAR_BG_LOOK: Record<string, { colors: G; shelf: G; lip: G; deco?: 'stars' | 'penlight' | 'sakura' | 'gold' }> = {
  wood: { colors: ['#2A1A12', '#3B2519', '#1E120C'], shelf: ['#8A5A3B', '#6B4329'], lip: ['#C08A5E', '#7A4C2E', '#5A341E'] },
  night: { colors: ['#050B2E', '#13205C', '#2B1858'], shelf: ['#3A4A8A', '#1F2B5E'], lip: ['#8EA4FF', '#3A4A8A', '#1F2B5E'], deco: 'stars' },
  live: { colors: ['#0B0614', '#1A0E2E', '#05030A'], shelf: ['#2E2E3A', '#16161E'], lip: ['#6A6A7A', '#2E2E3A', '#16161E'], deco: 'penlight' },
  sakura: { colors: ['#FFE3EE', '#F7B8CF', '#E58FB0'], shelf: ['#D9A07A', '#B57A55'], lip: ['#F2C9A8', '#C98E64', '#9C6440'], deco: 'sakura' },
  gold: { colors: ['#3A2400', '#7A5410', '#2A1800'], shelf: ['#E8C873', '#B8841F'], lip: ['#FFF6C9', '#F2C75C', '#B8841F'], deco: 'gold' },
  cake: { colors: ['#FFF1F5', '#FFD9E5', '#F7B6CB'], shelf: ['#FFF7EC', '#F2DCC8'], lip: ['#FFC4D6', '#F29BB8', '#D9789A'] },
  aqua: { colors: ['#0A5FA8', '#0B3F86', '#06204F'], shelf: ['#F6E3D8', '#D9B9BE'], lip: ['#FFF4EC', '#F0C9C8', '#B98FA6'] },
};

export function altarLook(id: string) {
  return ALTAR_BG_LOOK[id] ?? ALTAR_BG_LOOK.wood;
}

/** 祭壇の後ろ（全面に敷く） */
export function AltarBackdrop({ bg, color }: { bg: string; color: string }) {
  const look = altarLook(bg);
  // 決まった位置の飾り（毎回同じ見た目）
  const dots = Array.from({ length: 18 }, (_, i) => ({ x: ((i * 37) % 100) / 100, y: ((i * 53) % 100) / 100, k: i }));
  return (
    <View style={fill} pointerEvents="none">
      <LinearGradient colors={look.colors} style={fill} />
      {bg === 'wood' ? <LinearGradient colors={[`${tone(color, -0.3)}55`, '#00000000']} style={fill} /> : null}
      {look.deco === 'stars'
        ? dots.map((d) => (
            <Text key={d.k} style={{ position: 'absolute', left: `${d.x * 96}%`, top: `${d.y * 90}%`, color: '#FFFFFF', opacity: 0.35 + (d.k % 3) * 0.2, fontSize: 6 + (d.k % 4) * 3 }}>
              {d.k % 3 ? '✦' : '★'}
            </Text>
          ))
        : null}
      {look.deco === 'penlight'
        ? Array.from({ length: 14 }, (_, i) => (
            <View key={i} style={{ position: 'absolute', bottom: -6 + (i % 3) * 4, left: `${(i / 13) * 96}%`, width: 5, height: 46 + (i % 4) * 10, borderRadius: 3, backgroundColor: i % 2 ? color : tone(color, 0.5), opacity: 0.55, transform: [{ rotate: `${((i % 5) - 2) * 9}deg` }], shadowColor: color, shadowOpacity: 1, shadowRadius: 8 }} />
          ))
        : null}
      {look.deco === 'sakura'
        ? dots.map((d) => (
            <Text key={d.k} style={{ position: 'absolute', left: `${d.x * 94}%`, top: `${d.y * 92}%`, color: '#FFFFFF', opacity: 0.6, fontSize: 8 + (d.k % 3) * 4, transform: [{ rotate: `${d.k * 23}deg` }] }}>
              ❀
            </Text>
          ))
        : null}
      {look.deco === 'gold' ? (
        <>
          <LinearGradient colors={['#FFE9A355', '#FFE9A300']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={{ position: 'absolute', top: 0, left: '20%', right: '20%', height: '70%', borderBottomLeftRadius: 200, borderBottomRightRadius: 200 }} />
          {dots.slice(0, 10).map((d) => (
            <Text key={d.k} style={{ position: 'absolute', left: `${d.x * 94}%`, top: `${d.y * 60}%`, color: '#FFE9A3', opacity: 0.7, fontSize: 7 + (d.k % 3) * 3 }}>
              ✧
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}

/** 作り直したステージは、3Dの絵をそのまま写した見本（scripts は使わず、確認用の画面から書き出した自作の画像） */
const SHOTS: Record<string, ImageSourcePropType> = {
  live: require('../../../assets/gacha/stage-live.jpg'),
  night: require('../../../assets/gacha/stage-night.jpg'),
  cake: require('../../../assets/gacha/stage-cake.jpg'),
  aqua: require('../../../assets/gacha/stage-aqua.jpg'),
};

/** 背景を選ぶときの小さな見本 */
export function AltarSwatch({ bg, color, w }: { bg: string; color: string; w: number }) {
  const look = altarLook(bg);
  if (SHOTS[bg]) return <Image source={SHOTS[bg]} style={{ width: w, height: w * 0.75, borderRadius: 10 }} />;
  return (
    <View style={{ width: w, height: w * 0.75, borderRadius: 10, overflow: 'hidden' }}>
      <AltarBackdrop bg={bg} color={color} />
      {[0.38, 0.72].map((y) => (
        <View key={y} style={{ position: 'absolute', left: 4, right: 4, top: `${y * 100}%` }}>
          <LinearGradient colors={look.lip} style={{ height: 5, borderRadius: 2 }} />
        </View>
      ))}
    </View>
  );
}
