import { LinearGradient } from 'expo-linear-gradient';
import { View } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { itemById } from '@/lib/items';

import { ItemImg } from './decor';

/** マイホームの部屋（壁・奥行きのある床・窓や飾り） */
export function RoomBackground({ roomId, width, height }: { roomId?: string; width: number; height: number }) {
  const room = itemById(roomId) ?? itemById('room-pink')!;
  const wall = gradientColors(room.colors ?? ['#FFE3EF', '#FFF7FB']);
  const dark = readableTextColor(wall[0]) === '#FFFFFF';
  const floorH = height * 0.3;
  const orn = room.orn ?? [];
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, width, height }}>
      <LinearGradient colors={wall} style={{ position: 'absolute', top: 0, left: 0, width, height: height - floorH }} />
      {/* 壁の腰板 */}
      <View style={{ position: 'absolute', left: 0, width, top: height - floorH - 14, height: 14, backgroundColor: dark ? '#FFFFFF22' : '#FFFFFFAA' }} />
      {/* 奥行きのある床 */}
      <View style={{ position: 'absolute', left: 0, top: height - floorH, width, height: floorH, overflow: 'hidden' }}>
        <View style={{ width, height: floorH, transform: [{ perspective: 400 }, { rotateX: '35deg' }, { scaleX: 1.4 }] }}>
          <LinearGradient colors={dark ? ['#3B3561', '#1F1B3A'] : ['#F2D7C5', '#D9B49C']} style={{ flex: 1 }} />
          {Array.from({ length: 8 }, (_, i) => (
            <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: (i * width) / 8, width: 1, backgroundColor: '#0000001A' }} />
          ))}
        </View>
        <LinearGradient colors={['#00000030', '#00000000']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 18 }} />
      </View>
      {/* 窓と飾り */}
      <ItemImg name="window" size={width * 0.26} style={{ position: 'absolute', top: height * 0.06, left: width * 0.06, opacity: 0.95 }} />
      {orn.map((o, i) => (
        <ItemImg key={o + i} name={o} size={width * (i === 0 ? 0.14 : 0.1)} style={{ position: 'absolute', top: height * (0.06 + i * 0.12), right: width * (0.08 + i * 0.1) }} />
      ))}
    </View>
  );
}
