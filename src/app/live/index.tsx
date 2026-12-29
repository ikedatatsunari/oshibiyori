import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, s } from '@/components/ui';
import { yen } from '@/lib/logs';
import { pastLives, totalOf, upcomingLives, venueCounts } from '@/lib/lives';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { Live } from '@/lib/types';

const fmt = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}(${'日月火水木金土'[d.getDay()]}) ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const daysTo = (iso: string) => Math.ceil((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);

function Row({ l, color }: { l: Live; color: string }) {
  const n = daysTo(l.date);
  const left = l.items.filter((i) => !i.done).length;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/live/[id]', params: { id: l.id } })}>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {l.photoUri ? <Image source={{ uri: l.photoUri }} style={{ width: 54, height: 54, borderRadius: 12 }} /> : <View style={{ width: 54, height: 54, borderRadius: 12, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 26 }}>🎤</Text></View>}
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} style={{ fontWeight: '800', color: T.text }}>
            {l.title}
          </Text>
          <Text style={{ color: T.sub, fontSize: 12 }} numberOfLines={1}>
            {fmt(l.date)}
            {l.venue ? ` · ${l.venue}` : ''}
          </Text>
          {n >= 0 ? <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>{n === 0 ? '今日！' : `あと${n}日`}{left ? ` · 持ち物あと${left}個` : ''}</Text> : l.setlist.length ? <Text style={{ color: T.sub, fontSize: 12 }}>セトリ{l.setlist.length}曲{totalOf(l) ? ` · ${yen(totalOf(l))}` : ''}</Text> : null}
        </View>
      </Card>
    </Pressable>
  );
}

export default function LiveList() {
  const { data } = useStore();
  const lives = data.lives ?? [];
  const next = upcomingLives(lives);
  const past = pastLives(lives);
  const venues = venueCounts(past).slice(0, 5);
  const spent = lives.reduce((n, l) => n + totalOf(l), 0);

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push('/live/edit')}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>＋ 公演</Text>
            </Pressable>
          ),
        }}
      />
      {!lives.length ? (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
          <Text style={{ fontSize: 60 }}>🎫</Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>公演を登録すると、遠征の予定・持ち物・{'\n'}割り勘とセトリの記録をまとめて残せます。</Text>
          <Button title="公演を登録する" onPress={() => router.push('/live/edit')} />
        </View>
      ) : null}

      {lives.length ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            ['参戦', `${past.length}回`],
            ['これから', `${next.length}公演`],
            ['遠征費', yen(spent)],
          ].map(([k, v]) => (
            <Card key={k} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: T.accent }}>{v}</Text>
              <Text style={{ fontSize: 11, color: T.sub }}>{k}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      {next.length ? <Text style={s.h2}>これからの公演</Text> : null}
      {next.map((l) => (
        <Row key={l.id} l={l} color="#FFD1E3" />
      ))}
      {past.length ? <Text style={s.h2}>参戦した公演</Text> : null}
      {past.map((l) => (
        <Row key={l.id} l={l} color="#E9E4F5" />
      ))}
      {venues.length ? (
        <>
          <Text style={s.h2}>よく行く会場</Text>
          <Card style={{ gap: 8 }}>
            {venues.map(([v, n]) => (
              <View key={v} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: T.text }}>{v}</Text>
                <Text style={{ color: T.accent, fontWeight: '800' }}>{n}回</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}
