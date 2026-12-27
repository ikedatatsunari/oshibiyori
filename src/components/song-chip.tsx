import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { Animated, Image, Pressable, Text, View } from 'react-native';

import { playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import type { Oshi } from '@/lib/types';

/** ホームが見えている間だけテーマソングを流す */
export function useHomeSong(oshi: Oshi | undefined, auto: boolean) {
  const song = oshi?.song;
  const src = song?.fileUri ?? song?.previewUrl;
  useFocusEffect(
    useCallback(() => {
      if (auto && src) playSong(song);
      return () => stopSong();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auto, src]),
  );
}

/** 再生中に揺れる小さなイコライザー */
function Bars({ on, color }: { on: boolean; color: string }) {
  const [vals] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.3)));
  const loops = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    loops.current?.stop();
    if (!on) {
      vals.forEach((v) => v.setValue(0.3));
      return;
    }
    loops.current = Animated.parallel(
      vals.map((v, i) =>
        Animated.loop(
          Animated.sequence([
            Animated.timing(v, { toValue: 1, duration: 260 + i * 90, useNativeDriver: true }),
            Animated.timing(v, { toValue: 0.25, duration: 260 + i * 70, useNativeDriver: true }),
          ]),
        ),
      ),
    );
    loops.current.start();
    return () => loops.current?.stop();
  }, [on, vals]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14 }}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={{ width: 3, height: 14, borderRadius: 2, backgroundColor: color, transform: [{ scaleY: v }] }} />
      ))}
    </View>
  );
}

export function SongChip({ oshi, color, card }: { oshi: Oshi; color: string; card: string }) {
  const on = useSongPlaying(oshi.song);
  const open = () => router.push({ pathname: '/oshi/song', params: { id: oshi.id } });
  if (!oshi.song) {
    return (
      <Pressable accessibilityRole="button" onPress={open} style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text style={{ fontSize: 14 }}>🎵</Text>
        <Text style={{ color, fontWeight: '700', fontSize: 12 }}>推しのテーマソングを設定</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: card, borderRadius: 999, paddingLeft: 6, paddingRight: 6, paddingVertical: 6, maxWidth: '92%' }}>
      {oshi.song.artwork ? <Image source={{ uri: oshi.song.artwork }} style={{ width: 28, height: 28, borderRadius: 14 }} /> : <Text style={{ fontSize: 18, marginLeft: 4 }}>🎵</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="テーマソングを変える" onPress={open} style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ color, fontWeight: '700', fontSize: 12 }}>
          {oshi.song.title}
          {oshi.song.artist ? ` · ${oshi.song.artist}` : ''}
        </Text>
      </Pressable>
      <Bars on={on} color={oshi.colors[0] ?? '#FF5C9A'} />
      <Pressable accessibilityRole="button" accessibilityLabel={on ? 'テーマソングを止める' : 'テーマソングを流す'} hitSlop={8} onPress={() => (on ? stopSong() : playSong(oshi.song))} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: oshi.colors[0] ?? '#FF5C9A', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 12 }}>{on ? '❚❚' : '▶'}</Text>
      </Pressable>
    </View>
  );
}
