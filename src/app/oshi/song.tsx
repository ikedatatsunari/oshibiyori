import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { ItunesCredit } from '@/components/itunes-credit';
import { openLink } from '@/components/oshi-feed';
import { SongSearch } from '@/components/song-search';
import { Button, Card, s } from '@/components/ui';
import { deleteFileQuietly } from '@/lib/photos';
import { playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import { isPreview, listenLinks } from '@/lib/songs';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { ThemeSong } from '@/lib/types';

function songsDir() {
  const d = new Directory(Paths.document, 'songs');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

export default function SongScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { data, saveOshi, update } = useStore();
  const currentNow = useSongPlaying(oshi?.song);

  useEffect(() => () => stopSong(), []);
  if (!oshi) return null;

  const choose = (song: ThemeSong) => {
    stopSong();
    if (oshi.song?.fileUri && oshi.song.fileUri !== song.fileUri) deleteFileQuietly(oshi.song.fileUri);
    saveOshi({ ...oshi, song });
    router.back();
  };

  const pickFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    const a = r.assets[0];
    const ext = a.name.split('.').pop() ?? 'm4a';
    const f = new File(songsDir(), `${oshi.id}-${Date.now()}.${ext}`);
    await new File(a.uri).copy(f);
    choose({ title: a.name.replace(/\.[^.]+$/, ''), fileUri: f.uri });
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {oshi.song ? (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {oshi.song.artwork ? <Image source={{ uri: oshi.song.artwork }} style={{ width: 64, height: 64, borderRadius: 12 }} /> : <Text style={{ fontSize: 40 }}>🎵</Text>}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: T.sub }}>いまのテーマソング</Text>
              <Text style={{ fontWeight: '800', color: T.text }} numberOfLines={1}>
                {oshi.song.title}
              </Text>
              {oshi.song.artist ? <Text style={{ color: T.sub, fontSize: 12 }}>{oshi.song.artist}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={currentNow ? '止める' : '再生'} onPress={() => (currentNow ? stopSong() : playSong(oshi.song))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: T.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 18 }}>{currentNow ? '❚❚' : '▶'}</Text>
            </Pressable>
          </View>
          {isPreview(oshi.song) ? (
            <>
              <ItunesCredit song={oshi.song} />
              <Text style={{ color: T.sub, fontSize: 12, lineHeight: 18 }}>ホームの「▶ 試聴」を押すと、30秒の試聴が1回流れます。</Text>
            </>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: T.text }}>ホームを開いたら流す</Text>
              <Switch value={data.songAutoplay !== false} onValueChange={(v) => update((d) => ({ ...d, songAutoplay: v }))} />
            </View>
          )}
          <Button
            title="テーマソングを外す"
            kind="danger"
            onPress={() => {
              stopSong();
              deleteFileQuietly(oshi.song?.fileUri);
              saveOshi({ ...oshi, song: undefined });
            }}
          />
        </Card>
      ) : null}
      {/* ほかのサービスへのリンクは、Appleの試聴・ジャケットの板とは分ける（それらをほかのサービスの宣伝に使わない決まり） */}
      {oshi.song && !oshi.song.fileUri ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: T.sub, fontSize: 12 }}>フルで聴く</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {listenLinks(oshi.song).map((l) => (
              <Pressable key={l.label} accessibilityRole="link" accessibilityLabel={`${l.label}でフルで聴く`} onPress={() => openLink(l.url)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: T.accentSoft }}>
                <Text style={{ color: T.accent, fontWeight: '700', fontSize: 12 }}>{l.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <Text style={s.h2}>曲をさがす</Text>
      <SongSearch name={oshi.song ? '' : oshi.name} onChoose={choose} />

      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '800', color: T.text }}>手持ちの音声ファイルを使う</Text>
        <Text style={{ color: T.sub, fontSize: 12 }}>「ファイル」アプリにある音声（ボイスメモや自分で用意した音源など）を選べます。音楽アプリで購入・ダウンロードした曲は保護されているため選べません。選んだ曲は、ホームを開くと自動で流せます。</Text>
        <Button title="ファイルから選ぶ" kind="secondary" onPress={pickFile} />
      </Card>
    </ScrollView>
  );
}
