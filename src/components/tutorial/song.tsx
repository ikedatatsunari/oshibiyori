// 案内の見せ場：推しのテーマソング。見本の曲を鳴らして、ホームで何が起きるかをその場で見せる
import { Asset } from 'expo-asset';
import { useEffect, useState } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deleteFileQuietly } from '@/lib/photos';
import { playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import { isPreview, songSrc } from '@/lib/songs';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { SpotRect } from '@/lib/tour-spot';
import type { Oshi, ThemeSong } from '@/lib/types';

import { SoftGlow } from '../gacha/card-frame';
import { Bars, songChip } from '../song-chip';
import { SongSearch } from '../song-search';
import { fill, FONT_MAX, type Hole } from './parts';

async function sampleSong(): Promise<ThemeSong> {
  const a = await Asset.fromModule(require('../../../assets/guide/sample-song.m4a')).downloadAsync();
  return { title: '見本の曲', fileUri: a.localUri ?? a.uri };
}

/** この段の曲。推しに曲があればその曲、なければ見本を鳴らす。段を離れると、見本とAppleの試聴は止まる */
export function useGuideSong(oshi: Oshi | undefined, here: boolean) {
  const [sample, setSample] = useState<ThemeSong>();
  const [heard, setHeard] = useState<(string | undefined)[]>([]);
  const tune = oshi?.song ?? sample;
  const on = useSongPlaying(tune);
  useEffect(() => {
    if (!here) return;
    let live = true;
    sampleSong()
      .then((s) => live && setSample(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [here]);
  const sampling = useSongPlaying(sample);
  const leaveOff = sampling || (on && isPreview(oshi?.song));
  useEffect(() => {
    if (!here && leaveOff) stopSong();
  }, [here, leaveOff]);
  return {
    on: on && !!tune,
    /** この段で、何か1曲は聴いた */
    heard: heard.length > 0,
    /** 検索で選んだ曲を、まだ▶で聴いていない（自分で取り込んだ曲と違い、ひとりでには流れない） */
    fresh: isPreview(oshi?.song) && !heard.includes(songSrc(oshi?.song)),
    /** 見本が読めなかったときも先へ進めるように、聴いたことにする */
    listen: () => {
      setHeard((h) => [...h, songSrc(tune)]);
      if (tune) playSong(tune);
    },
    stop: stopSong,
  };
}

const NOTES = [
  { left: 0.13, d: 0, size: 30, g: '♪' },
  { left: 0.82, d: 500, size: 36, g: '♫' },
  { left: 0.28, d: 1100, size: 27, g: '♩' },
  { left: 0.7, d: 1500, size: 28, g: '♪' },
  { left: 0.06, d: 1900, size: 34, g: '♫' },
  { left: 0.9, d: 2300, size: 27, g: '♪' },
];

function Note({ left, d, size, g, h, color, still }: (typeof NOTES)[number] & { h: number; color: string; still: boolean }) {
  const [v] = useState(() => new Animated.Value(still ? 0.45 : 0));
  useEffect(() => {
    if (still) return v.setValue(0.45);
    v.setValue(0);
    const a = Animated.sequence([Animated.delay(d), Animated.loop(Animated.timing(v, { toValue: 1, duration: 2800, easing: Easing.linear, useNativeDriver: true }))]);
    a.start();
    return () => a.stop();
  }, [d, still, v]);
  return (
    <Animated.Text
      allowFontScaling={false}
      style={{ position: 'absolute', left: `${left * 100}%`, bottom: 30, fontSize: size, fontWeight: '900', color, textShadowColor: '#FFFFFF', textShadowRadius: 7, opacity: v.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.72] }) }, { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 9, 0, -9, 0] }) }] }}>
      {g}
    </Animated.Text>
  );
}

/** 曲が流れている間の舞台：音符が上がり、ホームの札が「再生中」に変わる */
export function SongStage({ hole, chip, oshi, on, still }: { hole: Hole; chip: SpotRect; oshi?: Oshi; on: boolean; still: boolean }) {
  const color = oshi?.colors[0] ?? '#FF5C9A';
  if (!on) return null;
  // Appleのバッジとジャケットに光や音符を重ねない（絵を変えない決まり）
  const h = isPreview(oshi?.song) ? Math.max(0, chip.y - 4 - hole.y) : hole.h;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.w, height: h, borderRadius: 24, overflow: 'hidden' }}>
      <SoftGlow color={color} style={{ left: '-20%', bottom: -h * 0.3, width: '140%', height: h * 0.8, opacity: 0.55 }} />
      {NOTES.map((n) => (
        <Note key={n.left} {...n} h={h} color={color} still={still} />
      ))}
      {oshi?.song ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, top: chip.y - hole.y, height: chip.h, justifyContent: 'center' }}>
          <View style={[songChip, { gap: 8, minWidth: 214, height: chip.h, justifyContent: 'center', paddingHorizontal: 14 }]}>
            <Text allowFontScaling={false} style={{ fontSize: 14 }}>🎵</Text>
            <Text allowFontScaling={false} style={{ color: T.text, fontWeight: '700', fontSize: 12 }}>見本の曲が流れています</Text>
            <Bars on={!still} color={color} />
          </View>
        </View>
      )}
    </View>
  );
}

/** 案内の中で曲を選ぶ板。画面（Modal）を開け閉めせず、案内に重ねる */
export function SongPicker({ oshi, top, onDone }: { oshi: Oshi; top: number; onDone: (song?: ThemeSong) => void }) {
  const insets = useSafeAreaInsets();
  const { saveOshi } = useStore();
  const choose = (song: ThemeSong) => {
    if (oshi.song?.fileUri) deleteFileQuietly(oshi.song.fileUri);
    saveOshi({ ...oshi, song });
    onDone(song);
  };
  return (
    <View accessibilityViewIsModal style={[fill, { top, backgroundColor: T.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 }]}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
          <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={FONT_MAX} style={{ flex: 1, color: T.text, fontWeight: '900', fontSize: 17 }}>{oshi.name}の曲をさがす</Text>
          <Pressable accessibilityRole="button" onPress={() => onDone()} hitSlop={12}>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.accent, fontWeight: '800', fontSize: 16 }}>とじる</Text>
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 12 }}>
          <SongSearch name={oshi.name} onChoose={choose} />
          <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.sub, fontSize: 12, lineHeight: 18 }}>手持ちの音声ファイルなら、ホームを開くと自動で流れます。あとで、ホームの写真の下の札から選べます。</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
