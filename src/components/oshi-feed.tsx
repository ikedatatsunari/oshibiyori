import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
// 外のサイトの画像は React Native の Image（iOS 標準の読み込み）で出す。expo-image は AVIF を古い libavif で開くため（lib/image-format.ts）
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { loadOshiFeed } from '@/lib/feed-fetch';
import type { FeedItem } from '@/lib/feeds';
import { T } from '@/lib/theme';
import type { Oshi, OshiLinks } from '@/lib/types';

const SNS: { key: keyof OshiLinks; label: string; bg: string; fg: string; mark: string }[] = [
  { key: 'x', label: 'X', bg: '#000000', fg: '#fff', mark: '𝕏' },
  { key: 'youtube', label: 'YouTube', bg: '#FF0033', fg: '#fff', mark: '▶' },
  { key: 'instagram', label: 'Instagram', bg: '#E1306C', fg: '#fff', mark: '◎' },
  { key: 'tiktok', label: 'TikTok', bg: '#111111', fg: '#25F4EE', mark: '♪' },
  { key: 'site', label: '公式', bg: '#6C5CE7', fg: '#fff', mark: '🏠' },
];

/** SNSはアプリがあればアプリで開く（URLを渡すとiOSが振り分ける） */
export const openLink = (url: string) => Linking.openURL(url).catch(() => WebBrowser.openBrowserAsync(url));

export function SnsButtons({ oshi, color = T.text }: { oshi: Oshi; color?: string }) {
  const l = oshi.links ?? {};
  const has = SNS.filter((s) => l[s.key]);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
      {has.map((s) => (
        <Pressable key={s.key} accessibilityRole="link" accessibilityLabel={`${oshi.name}の${s.label}を開く`} onPress={() => openLink(l[s.key]!)} style={{ alignItems: 'center', gap: 3 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: s.fg, fontSize: 20, fontWeight: '900' }}>{s.mark}</Text>
          </View>
          <Text style={{ fontSize: 10, color }}>{s.label}</Text>
        </Pressable>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="SNSを登録" onPress={() => router.push({ pathname: '/oshi/links', params: { id: oshi.id } })} style={{ alignItems: 'center', gap: 3 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: '#D9B062', backgroundColor: '#FFFBF5', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: T.accent, fontSize: 20, fontWeight: '800' }}>{has.length ? '✎' : '＋'}</Text>
        </View>
        <Text style={{ fontSize: 10, color }}>{has.length ? '編集' : 'SNS登録'}</Text>
      </Pressable>
    </ScrollView>
  );
}

function ago(iso?: string) {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)}分前`;
  if (m < 60 * 24) return `${Math.round(m / 60)}時間前`;
  if (m < 60 * 24 * 30) return `${Math.round(m / 1440)}日前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 推しの新着（YouTube・公式サイト）。横スクロールのカード */
export function OshiFeed({ oshi, limit = 10, color = T.text, card = T.card }: { oshi: Oshi; limit?: number; color?: string; card?: string }) {
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const key = `${oshi.id}:${oshi.links?.youtubeChannelId ?? ''}:${oshi.links?.feed ?? ''}`;
  const [loadedKey, setLoadedKey] = useState('');
  if (loadedKey !== key) {
    setLoadedKey(key);
    setItems(null);
  }
  useEffect(() => {
    let live = true;
    loadOshiFeed(oshi)
      .then((x) => live && setItems(x))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!oshi.links?.youtubeChannelId && !oshi.links?.feed) return null;
  if (items === null) return <ActivityIndicator style={{ paddingVertical: 20 }} />;
  if (!items.length) return <Text style={{ color, opacity: 0.6, fontSize: 12 }}>新着を取得できませんでした。少し時間をおいて開き直してください。</Text>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {items.slice(0, limit).map((i) => (
        <Pressable key={i.id} accessibilityRole="link" onPress={() => openLink(i.url)} style={{ width: 200, backgroundColor: card, borderRadius: 16, overflow: 'hidden' }}>
          {i.thumb ? (
            <Image source={{ uri: i.thumb }} style={{ width: 200, height: 112 }} resizeMode="cover" />
          ) : (
            <View style={{ width: 200, height: 60, backgroundColor: '#6C5CE7', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>🏠 公式のお知らせ</Text>
            </View>
          )}
          <View style={{ padding: 10, gap: 4 }}>
            <Text numberOfLines={2} style={{ color, fontWeight: '700', fontSize: 13 }}>
              {i.title}
            </Text>
            <Text style={{ color, opacity: 0.6, fontSize: 11 }}>
              {i.source === 'youtube' ? '▶ YouTube' : '🏠 公式'} · {ago(i.date)}
            </Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
