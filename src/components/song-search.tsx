// 曲をさがして、試し聴きして選ぶ（テーマソングの画面と、はじめての案内で使う）
import { useState } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { ActivityIndicator, Alert, Image, Pressable, Text, TextInput, View } from 'react-native';

import { playSong, stopSong, useSongPlaying } from '@/lib/song-player';
import { itunesSearchUrl, parseItunes, type SongHit } from '@/lib/songs';
import { T } from '@/lib/theme';
import type { ThemeSong } from '@/lib/types';

import { ItunesCredit } from './itunes-credit';
import { Button, s } from './ui';

/** name は、はじめに入れておく言葉（推しの名前） */
export function SongSearch({ name, onChoose }: { name: string; onChoose: (song: ThemeSong) => void }) {
  const [q, setQ] = useState(name);
  const [hits, setHits] = useState<SongHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [trying, setTrying] = useState<ThemeSong | undefined>();
  const tryingNow = useSongPlaying(trying);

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
    playSong(song, true);
  };

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" placeholder="曲名・アーティスト名" style={{ flex: 1, backgroundColor: T.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: T.text }} />
        <Button title="検索" onPress={search} disabled={busy} />
      </View>
      {busy ? <ActivityIndicator /> : null}
      {hits?.length ? <Text style={{ color: T.sub, fontSize: 12, lineHeight: 18 }}>▶で30秒の試聴が流れます。設定した曲も、ホームの▶を押すと1回流れます。</Text> : null}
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
              <View style={{ marginTop: 6 }}>
                <ItunesCredit song={h} small />
              </View>
            </View>
            <Pressable accessibilityRole="button" onPress={() => onChoose(h)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: T.accent }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>設定</Text>
            </Pressable>
          </View>
        );
      })}
    </>
  );
}
