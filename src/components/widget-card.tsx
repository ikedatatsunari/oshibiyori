import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import { gradientColors, readableTextColor } from '@/lib/colors';
import { SKIN_CANVAS, skinArt, type WidgetFam, type WidgetSkinId } from '@/lib/widget-skin';
import { WIDGET_SKIN_IMAGES } from '@/lib/widget-skin-images';
import type { Oshi } from '@/lib/types';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export type WidgetWords = { count?: string; title: string; next?: string };
export const SAMPLE_WORDS: WidgetWords = { count: 'あと12日', title: '誕生日' };

/**
 * 着せ替えたウィジェットの見本（アプリの中の絵）。写真・絵・文字の場所は、ウィジェットと同じ lib/widget-skin.ts で決まる。
 * width は見本の幅。words を渡さなければ、文字なしの小さな見本
 */
export function WidgetCard({ id, fam = 's', oshi, width, words, photo }: { id: WidgetSkinId; fam?: WidgetFam; oshi: Pick<Oshi, 'name' | 'colors'>; width: number; words?: WidgetWords; /** 推しの写真（なければハート） */ photo?: string | number }) {
  const c = SKIN_CANVAS[fam];
  const height = (width * c.h) / c.w;
  const a = skinArt(id, fam, { w: width, h: height });
  const k = height / c.h;
  const colors = gradientColors(oshi.colors);
  const place = (b: { x: number; y: number; w: number; h: number }) => ({ position: 'absolute', left: width / 2 + b.x - b.w / 2, top: height / 2 + b.y - b.h / 2, width: b.w, height: b.h }) as const;
  const line = (size: number, color: string, weight: '600' | '800' | '900') => ({ fontSize: size, lineHeight: size * 1.2, color, fontWeight: weight, textAlign: 'center' }) as const;
  return (
    <View style={{ width, height, borderRadius: 23 * k, overflow: 'hidden' }}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
      <View style={[place(a.photo), { borderRadius: a.photo.r, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${a.photo.rot}deg` }] }]}>
        {photo ? <Image source={typeof photo === 'number' ? photo : { uri: photo }} style={fill} contentFit="cover" /> : <Text allowFontScaling={false} style={{ fontSize: a.photo.h * 0.42, color: readableTextColor(colors[0]) }}>♥</Text>}
      </View>
      <Image source={WIDGET_SKIN_IMAGES[id][fam]} style={fill} contentFit="fill" />
      {words ? (
        <View style={[place(a.text), { justifyContent: 'center', alignItems: 'center', gap: a.gap }]}>
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={line(a.font.name, a.ink.text, '800')}>{oshi.name || '推し'}</Text>
          {words.count ? <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={line(a.font.count, a.ink.count, '900')}>{words.count}</Text> : null}
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={line(a.font.title, a.ink.text, '600')}>{words.title}</Text>
          {a.font.next && words.next ? <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[line(a.font.next, a.ink.text, '600'), { opacity: 0.85 }]}>{words.next}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
