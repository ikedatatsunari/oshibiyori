import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { CutoutSticker, FramedPhoto } from '@/components/decor';
import { gradientColors, readableTextColor } from '@/lib/colors';
import { formatJP, parseYMD, toLocalDate } from '@/lib/dates';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { StoryChapter } from '@/lib/types';

const PAPER = '#FFFDF7';
const INK = '#3B2F2A';
const MINCHO = 'HiraMinProN-W3';

/** 本のように横にめくって読む */
export default function StoryReader() {
  const { oshiId } = useLocalSearchParams<{ oshiId: string }>();
  const oshi = useOshi(oshiId);
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const chapters = useMemo(() => (data.stories ?? []).filter((c) => c.oshiId === oshiId).sort((a, b) => a.date.localeCompare(b.date)), [data.stories, oshiId]);
  if (!oshi) return null;
  const c = gradientColors(oshi.colors);
  const pages: ({ kind: 'cover' } | { kind: 'chapter'; ch: StoryChapter; n: number })[] = [{ kind: 'cover' }, ...chapters.map((ch, i) => ({ kind: 'chapter' as const, ch, n: i + 1 }))];

  return (
    <View style={{ flex: 1, backgroundColor: '#EFE7DA' }}>
      <Stack.Screen
        options={{
          title: `${oshi.name}との物語`,
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push({ pathname: '/story/edit', params: { oshiId: oshi.id } })}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>＋ 書く</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(p, i) => (p.kind === 'cover' ? 'cover' : p.ch.id) + i}
        renderItem={({ item }) => (
          <View style={{ width, padding: 16 }}>
            <View style={{ flex: 1, backgroundColor: PAPER, borderRadius: 8, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 3, height: 5 }, overflow: 'hidden' }}>
              <LinearGradient colors={['#00000014', '#00000000']} start={{ x: 0, y: 0 }} end={{ x: 0.08, y: 0 }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 40 }} />
              {item.kind === 'cover' ? (
                <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
                  {oshi.cutoutUri ? <CutoutSticker uri={oshi.cutoutUri} size={220} /> : <FramedPhoto oshi={oshi} size={180} frameId={oshi.decor?.frame} />}
                  <Text style={{ color: readableTextColor(c[0]), fontSize: 28, fontFamily: 'HiraMinProN-W6', textAlign: 'center' }}>{oshi.name}との物語</Text>
                  <Text style={{ color: readableTextColor(c[0]), fontFamily: MINCHO }}>全{chapters.length}話　→ めくる</Text>
                </LinearGradient>
              ) : (
                <ScrollView contentContainerStyle={{ padding: 26, paddingLeft: 34, gap: 14 }}>
                  <Text style={{ color: c[0] === '#F7F7F7' ? INK : c[0], fontFamily: 'HiraMinProN-W6', fontSize: 13, letterSpacing: 3 }}>第{item.n}話</Text>
                  <Text style={{ color: INK, fontFamily: 'HiraMinProN-W6', fontSize: 24, lineHeight: 34 }}>{item.ch.title}</Text>
                  <Text style={{ color: '#8A7A68', fontFamily: MINCHO, fontSize: 12 }}>{formatJP(toLocalDate(parseYMD(item.ch.date)))}</Text>
                  {item.ch.photoUri ? <Image source={{ uri: item.ch.photoUri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 4 }} contentFit="cover" /> : null}
                  <Text style={{ color: INK, fontFamily: MINCHO, fontSize: 16, lineHeight: 32 }}>{item.ch.body}</Text>
                  <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/story/edit', params: { id: item.ch.id } })} style={{ alignSelf: 'flex-end', marginTop: 10 }}>
                    <Text style={{ color: '#8A7A68', fontSize: 12 }}>✎ この話を編集</Text>
                  </Pressable>
                  <Text style={{ color: '#B5A898', fontFamily: MINCHO, fontSize: 12, textAlign: 'center', marginTop: 20 }}>— {item.n} —</Text>
                </ScrollView>
              )}
            </View>
          </View>
        )}
      />
    </View>
  );
}
