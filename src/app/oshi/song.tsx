import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { openLink } from '@/components/oshi-feed';
import { Button, Card, s } from '@/components/ui';
import { deleteFileQuietly } from '@/lib/photos';
import { playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import { itunesSearchUrl, listenLinks, parseItunes, type SongHit } from '@/lib/songs';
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
  const [q, setQ] = useState(oshi?.song ? '' : (oshi?.name ?? ''));
  const [hits, setHits] = useState<SongHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [trying, setTrying] = useState<ThemeSong | undefined>();
  const tryingNow = useSongPlaying(trying);
  const currentNow = useSongPlaying(oshi?.song);

  useEffect(() => () => stopSong(), []);
  if (!oshi) return null;

  const search = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await fetch(itunesSearchUrl(q));
      setHits(parseItunes(await r.json()));
    } catch {
      Alert.alert('検索できませんでした', '通信状況を確認してもう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const toggleTry = (song: ThemeSong) => {
    if (trying?.previewUrl === song.previewUrl && tryingNow) return stopSong();
    setTrying(song);
    playSong(song, false);
  };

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
          {!oshi.song.fileUri ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {listenLinks(oshi.song).map((l) => (
                <Pressable key={l.label} accessibilityRole="link" onPress={() => openLink(l.url)} style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: T.accentSoft }}>
                  <Text style={{ color: T.accent, fontWeight: '700', fontSize: 12 }}>{l.label}でフルで聴く</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: T.text }}>ホームを開いたら流す</Text>
            <Switch value={data.songAutoplay !== false} onValueChange={(v) => update((d) => ({ ...d, songAutoplay: v }))} />
          </View>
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

      <Text style={s.h2}>曲をさがす</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="曲名・アーティスト名" style={{ flex: 1, backgroundColor: T.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: T.text }} />
        <Button title="検索" onPress={search} disabled={busy} />
      </View>
      {busy ? <ActivityIndicator /> : null}
      {hits && !hits.length ? <Text style={s.sub}>見つかりませんでした。別の言葉で探してみてください。</Text> : null}
      {hits?.map((h) => {
        const on = tryingNow && trying?.previewUrl === h.previewUrl;
        return (
          <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={on ? '試聴を止める' : `${h.title}を試聴`} onPress={() => toggleTry(h)}>
              <Image source={{ uri: h.artwork }} style={{ width: 52, height: 52, borderRadius: 10 }} />
              <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 18, textShadowColor: '#000', textShadowRadius: 4 }}>{on ? '❚❚' : '▶'}</Text>
              </View>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontWeight: '700', color: T.text }}>
                {h.title}
              </Text>
              <Text numberOfLines={1} style={{ color: T.sub, fontSize: 12 }}>
                {h.artist}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => choose(h)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: T.accent }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>設定</Text>
            </Pressable>
          </View>
        );
      })}
      {hits?.length ? <Text style={{ color: T.sub, fontSize: 11 }}>試聴は Apple Music の公式30秒プレビューです。</Text> : null}

      <Card style={{ gap: 8 }}>
        <Text style={{ fontWeight: '800', color: T.text }}>手持ちの音声ファイルを使う</Text>
        <Text style={{ color: T.sub, fontSize: 12 }}>「ファイル」アプリにある音声（ボイスメモや自分で用意した音源など）を選べます。音楽アプリで購入・ダウンロードした曲は保護されているため選べません。</Text>
        <Button title="ファイルから選ぶ" kind="secondary" onPress={pickFile} />
      </Card>
    </ScrollView>
  );
}
