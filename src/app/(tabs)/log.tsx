import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { StoryList } from '@/components/story-list';
import { TabHeader } from '@/components/tab-header';
import { Button, Card, Chip, ColorDots, s } from '@/components/ui';
import { formatJP, parseYMD, toLocalDate } from '@/lib/dates';
import { inMonth, monthSummary, sortLogs, yen } from '@/lib/logs';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { LOG_KINDS } from '@/lib/types';

function Logs() {
  const { data, update } = useStore();
  const now = new Date();
  const [cur, setCur] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const logs = useMemo(() => sortLogs(data.logs ?? []), [data.logs]);
  const sum = useMemo(() => monthSummary(logs, cur.y, cur.m), [logs, cur]);
  const monthLogs = logs.filter((l) => inMonth(l, cur.y, cur.m));
  const oshiById = new Map(data.oshis.map((o) => [o.id, o]));
  const budget = data.budget;
  const ratio = budget ? sum.total / budget : 0;

  const move = (delta: number) => {
    const d = new Date(cur.y, cur.m - 1 + delta, 1);
    setCur({ y: d.getFullYear(), m: d.getMonth() + 1 });
  };

  const editBudget = () => {
    Alert.prompt(
      '月の推し活予算',
      '金額（円）を入力してください。0で解除します。',
      (text) => {
        const n = Number((text ?? '').replace(/[^0-9]/g, ''));
        update((d) => ({ ...d, budget: n > 0 ? n : undefined }));
      },
      'plain-text',
      budget ? String(budget) : '',
      'number-pad',
    );
  };

  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="前の月" hitSlop={12} onPress={() => move(-1)}>
          <Text style={{ color: T.accent, fontSize: 22, fontWeight: '800' }}>‹</Text>
        </Pressable>
        <Text style={s.h1}>
          {cur.y}年{cur.m}月
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="次の月" hitSlop={12} onPress={() => move(1)}>
          <Text style={{ color: T.accent, fontSize: 22, fontWeight: '800' }}>›</Text>
        </Pressable>
      </View>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View>
            <Text style={s.sub}>今月の推し活費</Text>
            <Text style={{ fontSize: 30, fontWeight: '900', color: T.text }}>{yen(sum.total)}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={editBudget}>
            <Text style={{ color: T.accent, fontWeight: '700' }}>{budget ? `予算 ${yen(budget)}` : '予算を決める'}</Text>
          </Pressable>
        </View>
        {budget ? (
          <View style={{ gap: 4 }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: T.accentSoft, overflow: 'hidden' }}>
              <View style={{ width: `${Math.min(100, ratio * 100)}%`, height: 10, backgroundColor: ratio > 1 ? T.danger : T.accent }} />
            </View>
            <Text style={[s.sub, ratio > 1 ? { color: T.danger } : null]}>
              {ratio > 1 ? `予算を ${yen(sum.total - budget)} オーバー` : `残り ${yen(budget - sum.total)}`}
            </Text>
          </View>
        ) : null}
        {[...sum.byOshi.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([id, v]) => {
            const o = oshiById.get(id);
            if (!o) return null;
            return (
              <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ColorDots colors={o.colors.slice(0, 1)} size={10} />
                <Text style={{ flex: 1, color: T.text }} numberOfLines={1}>
                  {o.name}
                </Text>
                <Text style={{ color: T.text, fontWeight: '700' }}>{yen(v)}</Text>
              </View>
            );
          })}
        <Text style={s.sub}>推し活 {sum.count} 回</Text>
      </Card>

      {monthLogs.length === 0 ? (
        <Card style={{ gap: 10 }}>
          <Text style={s.sub}>ライブ・配信・グッズ購入などを記録すると、思い出と出費がまとめて残ります。</Text>
          <Button title="記録する" onPress={() => router.push('/log/edit')} />
        </Card>
      ) : (
        monthLogs.map((l) => (
          <Pressable key={l.id} accessibilityRole="button" accessibilityHint="記録を編集" onPress={() => router.push({ pathname: '/log/edit', params: { id: l.id } })}>
            <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {l.photoUri ? (
                <Image source={{ uri: l.photoUri }} style={{ width: 56, height: 56, borderRadius: 12 }} contentFit="cover" />
              ) : (
                <View style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: T.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 26 }}>{LOG_KINDS[l.kind].icon}</Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: T.text, fontWeight: '700' }} numberOfLines={1}>
                  {l.title}
                </Text>
                <Text style={s.sub} numberOfLines={1}>
                  {formatJP(toLocalDate(parseYMD(l.date)))} · {l.oshiIds.map((id) => oshiById.get(id)?.name).filter(Boolean).join('・') || '—'}
                </Text>
                {l.memo ? (
                  <Text style={[s.sub, { fontSize: 12 }]} numberOfLines={1}>
                    {l.memo}
                  </Text>
                ) : null}
              </View>
              {l.amount ? <Text style={{ color: T.text, fontWeight: '800' }}>{yen(l.amount)}</Text> : null}
            </Card>
          </Pressable>
        ))
      )}
    </View>
  );
}

export default function RecordTab() {
  const [tab, setTab] = useState<'log' | 'story'>('log');
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 0, paddingBottom: 120 }]}>
      <View style={{ marginHorizontal: -16 }}>
        <TabHeader
          title="記録"
          right={
            <Pressable accessibilityRole="button" accessibilityLabel={tab === 'log' ? '記録を追加' : 'ストーリーを書く'} onPress={() => router.push(tab === 'log' ? '/log/edit' : '/story/edit')} style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{tab === 'log' ? '＋ 記録' : '＋ 書く'}</Text>
            </Pressable>
          }
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="📝 推し活ログ" selected={tab === 'log'} onPress={() => setTab('log')} />
        <Chip label="📖 ストーリー" selected={tab === 'story'} onPress={() => setTab('story')} />
        <Chip label="🎤 ライブ" selected={false} onPress={() => router.push('/live')} />
        <Chip label="🛍️ グッズ" selected={false} onPress={() => router.push('/goods')} />
      </View>
      {tab === 'log' ? <Logs /> : <StoryList />}
    </ScrollView>
  );
}
