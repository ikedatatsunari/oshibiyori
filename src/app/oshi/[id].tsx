import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { OshiFeed, SnsButtons } from '@/components/oshi-feed';
import { DecorBackdrop, DecoratedPhoto } from '@/components/decor';
import { Live3D } from '@/components/item3d';
import { Button, Card, OshiAvatar, s } from '@/components/ui';
import { readableTextColor } from '@/lib/colors';
import { itemById } from '@/lib/items';
import { yen } from '@/lib/logs';
import { countdownLabel, dayCountSince, daysUntil, formatJP, nextOccurrence, parseYMD, upcoming } from '@/lib/dates';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { KIND_LABELS } from '@/lib/types';

export default function OshiDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { data, all, setWidgetOshi } = useStore();

  if (!oshi) return null;

  const today = new Date();
  const mine = data.anniversaries.filter((a) => a.oshiId === oshi.id);
  const order = upcoming(mine, today).map((x) => x.anniversary.id);
  const sorted = [...mine].sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
  const start = mine.find((a) => a.kind === 'oshi-start');
  const nextMilestones = upcoming(all.filter((a) => a.milestone && a.oshiId === oshi.id), today).slice(0, 3);
  const fg = readableTextColor(itemById(oshi.decor?.background)?.colors?.[0] ?? oshi.colors[0] ?? '#FF6FA5');
  const members = (oshi.memberIds ?? []).map((m) => data.oshis.find((o) => o.id === m)).filter((o) => !!o);
  const groups = data.oshis.filter((g) => g.memberIds?.includes(oshi.id));
  const myLogs = (data.logs ?? []).filter((l) => l.oshiIds.includes(oshi.id));
  const spent = myLogs.reduce((sum, l) => sum + (l.amount ?? 0) / Math.max(1, l.oshiIds.length), 0);
  const isWidget = data.widgetOshiId === oshi.id;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen
        options={{
          title: oshi.name,
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push({ pathname: '/oshi/edit', params: { id: oshi.id } })}>
              <Text style={{ color: T.accent, fontWeight: '700' }}>編集</Text>
            </Pressable>
          ),
        }}
      />
      <Live3D>
      <DecorBackdrop colors={oshi.colors} decor={oshi.decor} style={{ borderRadius: 24, padding: 24, alignItems: 'center', gap: 10 }}>
        <DecoratedPhoto oshi={oshi} size={120} decor={oshi.decor} />
        <Text style={{ color: fg, fontSize: 24, fontWeight: '900' }}>{oshi.name}</Text>
        {start ? (
          <Text style={{ color: fg, fontWeight: '700' }}>
            {oshi.countText?.before || '推して'} {dayCountSince(start.date, today, !!data.countFromZero).toLocaleString()} {oshi.countText?.after || '日目'}
          </Text>
        ) : null}
        {groups.length ? (
          <Text style={{ color: fg, fontSize: 12, opacity: 0.9 }}>{groups.map((g) => g.name).join('・')} のメンバー</Text>
        ) : null}
      </DecorBackdrop>
      </Live3D>

      {oshi.likes?.length ? (
        <View style={{ gap: 8 }}>
          <Text style={s.h2}>好きなもの</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {oshi.likes.map((l, i) => (
              <View key={`${i}-${l}`} style={{ backgroundColor: T.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1.5, borderColor: oshi.colors[0] ?? T.accent }}>
                <Text style={{ color: T.text, fontWeight: '700' }}>♡ {l}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="🎨 画像を作る" kind="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/create', params: { oshiId: oshi.id } })} />
        <Button title="📝 推し活を記録" kind="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/log/edit', params: { oshiId: oshi.id } })} />
      </View>

      <Text style={s.h2}>SNS・新着</Text>
      <SnsButtons oshi={oshi} />
      <OshiFeed oshi={oshi} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="✂︎ 切り抜き" kind="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/oshi/cutout', params: { id: oshi.id } })} />
        <Button title="📖 ストーリー" kind="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/story/[oshiId]', params: { oshiId: oshi.id } })} />
      </View>
      <Button title={oshi.song ? `🎵 ${oshi.song.title}` : '🎵 テーマソングを設定'} kind="secondary" onPress={() => router.push({ pathname: '/oshi/song', params: { id: oshi.id } })} />

      {members.length ? (
        <>
          <Text style={s.h2}>メンバー</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {members.map((m) => (
              <Pressable key={m.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: m.id } })} style={{ alignItems: 'center', gap: 4, width: 72 }}>
                <OshiAvatar oshi={m} size={60} />
                <Text style={{ fontSize: 12, color: T.text }} numberOfLines={1}>
                  {m.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}

      <Button title="🎉 お祝い画像・壁紙を作る" onPress={() => router.push({ pathname: '/create', params: { oshiId: oshi.id, anniversaryId: order[0] ?? '' } })} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={s.h2}>記念日</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="記念日を追加" hitSlop={12} onPress={() => router.push({ pathname: '/anniversary/edit', params: { oshiId: oshi.id } })}>
          <Text style={{ color: T.accent, fontWeight: '700' }}>＋ 追加</Text>
        </Pressable>
      </View>
      {sorted.length === 0 ? (
        <Card style={{ gap: 10 }}>
          <Text style={s.sub}>誕生日やデビュー日を追加すると、カウントダウンと当日の通知が届きます。</Text>
          <Button title="記念日を追加" kind="secondary" onPress={() => router.push({ pathname: '/anniversary/edit', params: { oshiId: oshi.id } })} />
        </Card>
      ) : (
        <Card style={{ gap: 14 }}>
          {sorted.map((a) => {
            const d = daysUntil(a, today);
            const next = nextOccurrence(a, today);
            const base = parseYMD(a.date);
            return (
              <Pressable key={a.id} accessibilityRole="button" accessibilityHint="記念日を編集" onPress={() => router.push({ pathname: '/anniversary/edit', params: { oshiId: oshi.id, id: a.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700' }}>{a.title}</Text>
                  <Text style={s.sub}>
                    {KIND_LABELS[a.kind]} · {a.repeatYearly ? `毎年 ${base.m}月${base.d}日` : `${base.y}年${base.m}月${base.d}日`}
                    {next ? ` · 次は${formatJP(next)}` : ''}
                  </Text>
                </View>
                <Text style={{ color: d === null ? T.sub : T.accent, fontWeight: '800' }}>{d === null ? '終了' : countdownLabel(d)}</Text>
              </Pressable>
            );
          })}
        </Card>
      )}

      {nextMilestones.length > 0 ? (
        <>
          <Text style={s.h2}>次のキリ番</Text>
          <Card style={{ gap: 12 }}>
            {nextMilestones.map((x) => (
              <Pressable
                key={x.anniversary.id}
                accessibilityRole="button"
                accessibilityHint="お祝い画像を作る"
                onPress={() => router.push({ pathname: '/create', params: { oshiId: oshi.id, anniversaryId: x.anniversary.id } })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 18 }}>🎖️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: T.text, fontWeight: '700' }}>{x.anniversary.title}</Text>
                  <Text style={s.sub}>{formatJP(x.date)} · 自動でお知らせします</Text>
                </View>
                <Text style={{ color: T.accent, fontWeight: '800' }}>{countdownLabel(x.days)}</Text>
              </Pressable>
            ))}
          </Card>
        </>
      ) : start ? null : (
        <Text style={s.sub}>「推し始めた日」かデビュー日を登録すると、100日・1000日などのキリ番も自動でお祝いします。</Text>
      )}

      {myLogs.length ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/log')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 22 }}>📝</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>推し活 {myLogs.length} 回</Text>
              <Text style={s.sub}>これまでの推し活費 {yen(spent)}</Text>
            </View>
            <Text style={{ color: T.sub, fontSize: 20 }}>›</Text>
          </Card>
        </Pressable>
      ) : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: T.text, fontWeight: '700' }}>ウィジェットに表示</Text>
          <Text style={s.sub}>オフのときは、次の記念日が一番近い推しを表示します</Text>
        </View>
        <Switch accessibilityLabel="ウィジェットに表示" value={isWidget} onValueChange={(v) => setWidgetOshi(v ? oshi.id : undefined)} trackColor={{ true: T.accent }} />
      </Card>
    </ScrollView>
  );
}
