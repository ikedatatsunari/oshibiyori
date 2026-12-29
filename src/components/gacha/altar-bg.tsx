// マイ祭壇の背景（ダイヤで買える）。画像ファイルを使わず、グラデーションと記号で描く
import { LinearGradient } from 'expo-linear-gradient';
import { Image, Text, View, type ImageSourcePropType } from 'react-native';

import { tone } from './items';

type G = [string, string, ...string[]];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export const ALTAR_BG_LOOK: Record<string, { colors: G; shelf: G; lip: G; deco?: 'penlight' | 'gold'; /** 決まった位置にちらす記号 */ marks?: { char: string[]; color: string[]; size: number } }> = {
  wood: { colors: ['#2A1A12', '#3B2519', '#1E120C'], shelf: ['#8A5A3B', '#6B4329'], lip: ['#C08A5E', '#7A4C2E', '#5A341E'] },
  night: { colors: ['#050B2E', '#13205C', '#2B1858'], shelf: ['#3A4A8A', '#1F2B5E'], lip: ['#8EA4FF', '#3A4A8A', '#1F2B5E'], marks: { char: ['★', '✦', '✦'], color: ['#FFFFFF'], size: 6 } },
  live: { colors: ['#0B0614', '#1A0E2E', '#05030A'], shelf: ['#2E2E3A', '#16161E'], lip: ['#6A6A7A', '#2E2E3A', '#16161E'], deco: 'penlight' },
  sakura: { colors: ['#FFE3EE', '#F7B8CF', '#E58FB0'], shelf: ['#D9A07A', '#B57A55'], lip: ['#F2C9A8', '#C98E64', '#9C6440'], marks: { char: ['❀'], color: ['#FFFFFF'], size: 8 } },
  gold: { colors: ['#3A2400', '#7A5410', '#2A1800'], shelf: ['#E8C873', '#B8841F'], lip: ['#FFF6C9', '#F2C75C', '#B8841F'], deco: 'gold' },
  cake: { colors: ['#FFF1F5', '#FFD9E5', '#F7B6CB'], shelf: ['#FFF7EC', '#F2DCC8'], lip: ['#FFC4D6', '#F29BB8', '#D9789A'], marks: { char: ['●'], color: ['#FF8FB4', '#FFD36B', '#8FDCB4', '#FFFFFF'], size: 5 } },
  aqua: { colors: ['#0A5FA8', '#0B3F86', '#06204F'], shelf: ['#F6E3D8', '#D9B9BE'], lip: ['#FFF4EC', '#F0C9C8', '#B98FA6'], marks: { char: ['○'], color: ['#BFF6FF'], size: 7 } },
  matsuri: { colors: ['#0A0B2A', '#2A1E5A', '#6A2E4A'], shelf: ['#A8683C', '#7A4626'], lip: ['#E0483E', '#B8262A', '#7E161C'], marks: { char: ['✺', '●'], color: ['#FFD36B', '#FF7A45', '#7FE0FF'], size: 8 } },
  rose: { colors: ['#BFE6FF', '#DDF3E0', '#7DB86A'], shelf: ['#B9814E', '#8E5C32'], lip: ['#D8A878', '#A8703F', '#7E4F28'], marks: { char: ['✿'], color: ['#FF6C92', '#FFFFFF', '#FFB3C8'], size: 9 } },
  ice: { colors: ['#04141F', '#1B6472', '#A9CFE0'], shelf: ['#DDF8FF', '#9CD6E6'], lip: ['#FFFFFF', '#A8E4F2', '#4E9DB8'], marks: { char: ['✻', '✦'], color: ['#FFFFFF', '#C9FFF0'], size: 7 } },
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
      {look.marks
        ? dots.map(({ x, y, k }) => {
            const { char, color: ink, size } = look.marks!;
            return (
              <Text key={k} style={{ position: 'absolute', left: `${x * 95}%`, top: `${y * 91}%`, color: ink[k % ink.length], opacity: 0.35 + (k % 3) * 0.2, fontSize: size + (k % 4) * 3, transform: [{ rotate: `${k * 23}deg` }] }}>
                {char[k % char.length]}
              </Text>
            );
          })
        : null}
      {look.deco === 'penlight'
        ? Array.from({ length: 14 }, (_, i) => (
            <View key={i} style={{ position: 'absolute', bottom: -6 + (i % 3) * 4, left: `${(i / 13) * 96}%`, width: 5, height: 46 + (i % 4) * 10, borderRadius: 3, backgroundColor: i % 2 ? color : tone(color, 0.5), opacity: 0.55, transform: [{ rotate: `${((i % 5) - 2) * 9}deg` }], shadowColor: color, shadowOpacity: 1, shadowRadius: 8 }} />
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

/** 選ぶときの見本。3Dのステージをそのまま写した絵（自作。assets/CREDITS.md） */
const SHOTS: Record<string, ImageSourcePropType> = {
  wood: require('../../../assets/gacha/stage-wood.jpg'),
  night: require('../../../assets/gacha/stage-night.jpg'),
  live: require('../../../assets/gacha/stage-live.jpg'),
  sakura: require('../../../assets/gacha/stage-sakura.jpg'),
  gold: require('../../../assets/gacha/stage-gold.jpg'),
  cake: require('../../../assets/gacha/stage-cake.jpg'),
  aqua: require('../../../assets/gacha/stage-aqua.jpg'),
  matsuri: require('../../../assets/gacha/stage-matsuri.jpg'),
  rose: require('../../../assets/gacha/stage-rose.jpg'),
  ice: require('../../../assets/gacha/stage-ice.jpg'),
};

/** 背景を選ぶときの小さな見本 */
export function AltarSwatch({ bg, w }: { bg: string; w: number }) {
  return <Image source={SHOTS[bg] ?? SHOTS.wood} style={{ width: w, height: w * 0.75, borderRadius: 10 }} />;
}
