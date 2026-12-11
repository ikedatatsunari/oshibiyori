import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { TabHeader } from '@/components/tab-header';
import { Card, OshiAvatar, s } from '@/components/ui';
import { diffDays, formatJP, occurrencesInMonth, startOfDay, yearsAt } from '@/lib/dates';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { Anniversary } from '@/lib/types';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

function detail(a: Anniversary, on: Date): string {
  if (a.milestone || !a.repeatYearly || a.noYear) return '';
  const n = yearsAt(a.date, on);
  if (n <= 0) return '';
  return a.kind === 'birthday' ? `（${n}歳）` : `（${n}周年）`;
}

export default function Calendar() {
  const { data, all } = useStore();
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const [selected, setSelected] = useState<number | null>(cursor.y === today.getFullYear() ? today.getDate() : null);
  const oshiById = useMemo(() => new Map(data.oshis.map((o) => [o.id, o])), [data.oshis]);
  const byDay = useMemo(() => occurrencesInMonth(all, cursor.y, cursor.m), [all, cursor]);

  const first = new Date(cursor.y, cursor.m - 1, 1);
  const daysInMonth = new Date(cursor.y, cursor.m, 0).getDate();
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const move = (delta: number) => {
    const d = new Date(cursor.y, cursor.m - 1 + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() + 1 });
    setSelected(null);
  };

  const isToday = (day: number) => cursor.y === today.getFullYear() && cursor.m === today.getMonth() + 1 && day === today.getDate();
  const selectedDate = selected ? new Date(cursor.y, cursor.m - 1, selected) : null;
  const selectedItems = selected ? (byDay.get(selected) ?? []) : [];
  const monthList = [...byDay.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 0, paddingBottom: 120 }]}>
      <View style={{ marginHorizontal: -16 }}>
        <TabHeader
          title="カレンダー"
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="やることを追加" onPress={() => router.push('/todo/edit')}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>＋ 締切</Text>
            </Pressable>
          }
        />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="前の月" hitSlop={12} onPress={() => move(-1)}>
          <Text style={{ color: T.accent, fontSize: 22, fontWeight: '800' }}>‹</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityHint="今月に戻る" onPress={() => { setCursor({ y: today.getFullYear(), m: today.getMonth() + 1 }); setSelected(today.getDate()); }}>
          <Text style={s.h1}>{cursor.y}年{cursor.m}月</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="次の月" hitSlop={12} onPress={() => move(1)}>
          <Text style={{ color: T.accent, fontSize: 22, fontWeight: '800' }}>›</Text>
        </Pressable>
      </View>

      <Card style={{ padding: 10 }}>
        <View style={{ flexDirection: 'row' }}>
          {WEEK.map((w, i) => (
            <Text key={w} style={{ flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: i === 0 ? '#E0507A' : i === 6 ? '#4F7BE0' : T.sub }}>
              {w}
            </Text>
          ))}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <View key={row} style={{ flexDirection: 'row' }}>
            {cells.slice(row * 7, row * 7 + 7).map((day, i) => {
              if (!day) return <View key={i} style={{ flex: 1, height: 52 }} />;
              const items = byDay.get(day) ?? [];
              const sel = selected === day;
              const dots = [...new Set(items.map((a) => oshiById.get(a.oshiId)?.colors[0] ?? T.accent))].slice(0, 3);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${cursor.m}月${day}日${items.length ? `、記念日${items.length}件` : ''}`}
                  onPress={() => setSelected(day)}
                  style={{ flex: 1, height: 52, alignItems: 'center', paddingTop: 6 }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: sel ? T.accent : isToday(day) ? T.accentSoft : 'transparent',
                    }}>
                    <Text style={{ fontWeight: items.length ? '900' : '500', color: sel ? '#fff' : T.text }}>{day}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 2, marginTop: 3 }}>
                    {dots.map((c) => (
                      <View key={c} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c, borderWidth: c.toUpperCase() === '#FFFFFF' ? 0.5 : 0, borderColor: T.line }} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>

      {selectedDate ? (
        <>
          <Text style={s.h2}>{formatJP(selectedDate)}</Text>
          {selectedItems.length === 0 ? (
            <Text style={s.sub}>この日の記念日はありません</Text>
          ) : (
            selectedItems.map((a) => <Row key={a.id} a={a} on={selectedDate} today={today} oshi={oshiById.get(a.oshiId)} />)
          )}
        </>
      ) : null}

      {monthList.length > 0 && !selected ? (
        <>
          <Text style={s.h2}>{cursor.m}月の記念日</Text>
          {monthList.flatMap(([day, items]) =>
            items.map((a) => {
              const on = new Date(cursor.y, cursor.m - 1, day);
              return <Row key={`${day}-${a.id}`} a={a} on={on} today={today} oshi={oshiById.get(a.oshiId)} />;
            }),
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

function Row({ a, on, today, oshi }: { a: Anniversary; on: Date; today: Date; oshi?: import('@/lib/types').Oshi }) {
  const days = diffDays(today, on);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="お祝い画像を作る"
      onPress={() => oshi && router.push({ pathname: '/create', params: { oshiId: oshi.id, anniversaryId: a.id } })}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {oshi ? <OshiAvatar oshi={oshi} size={40} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={{ color: T.text, fontWeight: '700' }} numberOfLines={1}>
            {a.milestone ? '🎖️ ' : ''}
            {oshi?.name}の{a.title}
            {detail(a, on)}
          </Text>
          <Text style={s.sub}>{formatJP(on)}</Text>
        </View>
        <Text style={{ color: days < 0 ? T.sub : T.accent, fontWeight: '800' }}>
          {days === 0 ? '今日！' : days > 0 ? `あと${days}日` : `${-days}日前`}
        </Text>
      </Card>
    </Pressable>
  );
}
