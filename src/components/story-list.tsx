import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { gradientColors, readableTextColor } from '@/lib/colors';
import { LinearGradient } from 'expo-linear-gradient';

import { CutoutSticker, FramedPhoto } from './decor';
import { Button, Card, s } from './ui';

/** 推しごとの「物語」の本棚 */
export function StoryList() {
  const { data } = useStore();
  const stories = data.stories ?? [];
  const books = data.oshis.map((o) => ({ oshi: o, chapters: stories.filter((c) => c.oshiId === o.id) })).filter((b) => b.chapters.length > 0);

  if (books.length === 0) {
    return (
      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>推しとのストーリーを書こう</Text>
        <Text style={s.sub}>出会った日、はじめてのライブ、忘れられない一言。推しとの思い出を1話ずつ書きためると、1冊の本になります。</Text>
        <Button title="1話目を書く" onPress={() => router.push('/story/edit')} />
      </Card>
    );
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
      {books.map(({ oshi, chapters }) => {
        const c = gradientColors(oshi.colors);
        const fg = readableTextColor(c[0]);
        return (
          <Pressable key={oshi.id} accessibilityRole="button" accessibilityLabel={`${oshi.name}との物語、${chapters.length}話`} onPress={() => router.push({ pathname: '/story/[oshiId]', params: { oshiId: oshi.id } })} style={{ width: '47%' }}>
            <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ aspectRatio: 0.7, borderRadius: 6, borderTopRightRadius: 16, borderBottomRightRadius: 16, padding: 12, justifyContent: 'space-between', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 4, height: 6 } }}>
              <View style={{ position: 'absolute', left: 6, top: 0, bottom: 0, width: 3, backgroundColor: '#00000022' }} />
              <Text style={{ color: fg, fontSize: 11, letterSpacing: 2, fontFamily: 'HiraMinProN-W6' }}>STORY</Text>
              <View style={{ alignItems: 'center' }}>
                {oshi.cutoutUri ? <CutoutSticker uri={oshi.cutoutUri} size={90} outline={3} /> : <FramedPhoto oshi={oshi} size={80} frameId={oshi.decor?.frame} />}
              </View>
              <View>
                <Text style={{ color: fg, fontSize: 16, fontFamily: 'HiraMinProN-W6' }} numberOfLines={2}>
                  {oshi.name}との物語
                </Text>
                <Text style={{ color: fg, fontSize: 11, opacity: 0.85 }}>全{chapters.length}話</Text>
              </View>
            </LinearGradient>
          </Pressable>
        );
      })}
      <Pressable accessibilityRole="button" onPress={() => router.push('/story/edit')} style={{ width: '47%', aspectRatio: 0.7, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: T.line, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: T.accent, fontWeight: '800' }}>＋ 新しい話</Text>
      </Pressable>
    </View>
  );
}
