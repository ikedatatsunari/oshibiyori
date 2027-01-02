// Appleの試聴・ジャケットを出す所に必ず添える、iTunes Store の公式バッジと決まりの表記（条件: performance-partners.apple.com/search-api）
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { storeLink } from '@/lib/songs';
import { T } from '@/lib/theme';
import type { ThemeSong } from '@/lib/types';

import { openLink } from './oshi-feed';

// Appleが配っている絵のまま使う（色・形・かたむきを変えない、影や動きを付けない、高さの1割以上のすき間をあける）
const FULL = { art: require('../../assets/itunes/US_UK_iTunes_Store_Get_Badge_RGB_012618.svg'), w: 139.86, h: 41, scale: 1 };
/** 場所がとても狭い所と、曲の一覧のための小さいバッジ */
const SMALL = { art: require('../../assets/itunes/iTunes_Store_Small_Badge_RGB_012318.svg'), w: 79.25, h: 16, scale: 1 };

export function ItunesCredit({ song, small }: { song: ThemeSong; small?: boolean }) {
  const b = small ? SMALL : FULL;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: small ? 7 : 12 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${song.title}を iTunes Store で見る`} hitSlop={{ top: 8, bottom: 10, left: 6, right: 6 }} onPress={() => openLink(storeLink(song))}>
        <Image source={b.art} contentFit="contain" style={{ width: b.w * b.scale, height: b.h * b.scale }} />
      </Pressable>
      <Text maxFontSizeMultiplier={small ? 1.2 : 1.4} style={{ flexShrink: 1, color: T.sub, fontSize: small ? 9 : 11, lineHeight: small ? 11 : 15 }}>
        provided courtesy of iTunes
      </Text>
    </View>
  );
}
