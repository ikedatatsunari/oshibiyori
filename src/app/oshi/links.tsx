import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';

import { Button, Card, Field, s } from '@/components/ui';
import { completeLinks } from '@/lib/feed-fetch';
import { normalizeLink } from '@/lib/feeds';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { OshiLinks } from '@/lib/types';

const FIELDS: { key: 'x' | 'youtube' | 'instagram' | 'tiktok' | 'site'; label: string; ph: string }[] = [
  { key: 'x', label: 'X（旧Twitter）', ph: '@なしのIDかURL' },
  { key: 'youtube', label: 'YouTube', ph: '@ハンドルかチャンネルURL' },
  { key: 'instagram', label: 'Instagram', ph: 'IDかURL' },
  { key: 'tiktok', label: 'TikTok', ph: 'IDかURL' },
  { key: 'site', label: '公式サイト・ブログ', ph: 'https://…' },
];

export default function LinksScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { saveOshi } = useStore();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map((f) => [f.key, oshi?.links?.[f.key] ?? ''])));
  const [busy, setBusy] = useState(false);
  if (!oshi) return null;

  const save = async () => {
    setBusy(true);
    const links: OshiLinks = {};
    for (const f of FIELDS) links[f.key] = normalizeLink(f.key, v[f.key] ?? '');
    const done = await completeLinks(links);
    setBusy(false);
    saveOshi({ ...oshi, links: done });
    const miss: string[] = [];
    if (links.youtube && !done.youtubeChannelId) miss.push('YouTubeのチャンネル');
    if (links.site && !done.feed) miss.push('公式サイトの更新情報（RSS）');
    if (miss.length) {
      Alert.alert('リンクは保存しました', `${miss.join('と')}が見つからなかったため、新着の表示はできません。ボタンから開くことはできます。`, [{ text: 'OK', onPress: () => router.back() }]);
    } else router.back();
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={s.sub}>{oshi.name}のSNSをまとめて登録すると、ホームからワンタップで開けます。YouTubeと公式サイトは新着を自動で集めて表示します。</Text>
      {FIELDS.map((f) => (
        <Field key={f.key} label={f.label} value={v[f.key]} onChangeText={(t) => setV((p) => ({ ...p, [f.key]: t }))} placeholder={f.ph} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      ))}
      <Card style={{ gap: 6 }}>
        <Text style={{ fontWeight: '800', color: T.text }}>新着の自動表示について</Text>
        <Text style={{ color: T.sub, fontSize: 12, lineHeight: 18 }}>
          ・YouTube：最新の動画・配信を表示{'\n'}・公式サイト／ブログ：RSSがあるサイトのお知らせを表示{'\n'}・X・Instagram・TikTok：今はボタンで開く形です。Xの新着表示は次のアップデートで対応予定です
        </Text>
      </Card>
      <View style={{ gap: 10 }}>
        {busy ? <ActivityIndicator /> : null}
        <Button title={busy ? '確認しています…' : '保存'} onPress={save} disabled={busy} />
      </View>
    </ScrollView>
  );
}
