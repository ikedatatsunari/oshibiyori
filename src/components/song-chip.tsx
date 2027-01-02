import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { Animated, Image, Pressable, Text, View } from 'react-native';

import { readableTextColor } from '@/lib/colors';
import { autoPlaySong, playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import { isPreview, songSrc } from '@/lib/songs';
import { T } from '@/lib/theme';
import type { Oshi } from '@/lib/types';

import { ItunesCredit } from './itunes-credit';

/** 金のふちの白い札（ホームの板と同じ色） */
export const songChip = { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBF5', borderRadius: 999, borderWidth: 1.4, borderColor: '#D9B062' } as const;

/** ホームが見えている間だけ、自分で取り込んだテーマソングを流す。Appleの試聴は▶を押すまで流れず、画面を離れたら止まる */
export function useHomeSong(oshi: Oshi | undefined, auto: boolean) {
  const song = oshi?.song;
  const src = songSrc(song);
  useFocusEffect(
    useCallback(() => {
      if (auto) autoPlaySong(song);
      return () => stopSong();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [auto, src]),
  );
}

/** 再生中に揺れる小さなイコライザー */
export function Bars({ on, color }: { on: boolean; color: string }) {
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

export function SongChip({ oshi }: { oshi: Oshi }) {
  const on = useSongPlaying(oshi.song);
  const open = () => router.push({ pathname: '/oshi/song', params: { id: oshi.id } });
  if (!oshi.song) {
    return (
      <Pressable accessibilityRole="button" onPress={open} style={[songChip, { gap: 6, paddingHorizontal: 13, paddingVertical: 7 }]}>
        <Text style={{ fontSize: 14 }}>🎵</Text>
        <Text style={{ color: T.text, fontWeight: '700', fontSize: 12 }}>推しのテーマソングを設定</Text>
      </Pressable>
    );
  }
  const color = oshi.colors[0] ?? '#FF5C9A';
  if (isPreview(oshi.song)) {
    return (
      <View style={[songChip, { gap: 9, padding: 6, paddingRight: 8, borderRadius: 18, width: '96%', maxWidth: 400 }]}>
        {oshi.song.artwork ? <Image source={{ uri: oshi.song.artwork }} style={{ width: 46, height: 46, borderRadius: 11 }} /> : null}
        <View style={{ flex: 1, gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="テーマソングを変える" hitSlop={{ top: 8 }} onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={{ flexShrink: 1, color: T.text, fontWeight: '700', fontSize: 12 }}>
              {oshi.song.title}
              {oshi.song.artist ? ` · ${oshi.song.artist}` : ''}
            </Text>
            {on ? <Bars on color={color} /> : null}
          </Pressable>
          <ItunesCredit song={oshi.song} small />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={on ? '試聴を止める' : 'テーマソングを試聴する'} hitSlop={8} onPress={() => (on ? stopSong() : playSong(oshi.song))} style={({ pressed }) => ({ width: 76, height: 38, borderRadius: 19, backgroundColor: color, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: readableTextColor(color), fontSize: 13, fontWeight: '900' }}>{on ? '❚❚ 停止' : '▶ 試聴'}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={[songChip, { gap: 8, padding: 5, maxWidth: '92%' }]}>
      {oshi.song.artwork ? <Image source={{ uri: oshi.song.artwork }} style={{ width: 28, height: 28, borderRadius: 14 }} /> : <Text style={{ fontSize: 18, marginLeft: 4 }}>🎵</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="テーマソングを変える" onPress={open} style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ color: T.text, fontWeight: '700', fontSize: 12 }}>
          {oshi.song.title}
          {oshi.song.artist ? ` · ${oshi.song.artist}` : ''}
        </Text>
      </Pressable>
      <Bars on={on} color={color} />
      <Pressable accessibilityRole="button" accessibilityLabel={on ? 'テーマソングを止める' : 'テーマソングを流す'} hitSlop={8} onPress={() => (on ? stopSong() : playSong(oshi.song))} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 12 }}>{on ? '❚❚' : '▶'}</Text>
      </Pressable>
    </View>
  );
}
