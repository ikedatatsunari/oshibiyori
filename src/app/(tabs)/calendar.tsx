import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { TabHeader } from '@/components/tab-header';
import { Card, OshiAvatar, s } from '@/components/ui';
import { diffDays, formatJP, occurrencesInMonth, startOfDay, yearsAt } from '@/lib/dates';
import { ensurePermission } from '@/lib/notifications';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { dueOnDay, todosInMonth } from '@/lib/todos';
import type { Anniversary, Oshi, Todo } from '@/lib/types';

const WEEK = ['日', '月', '火', '水', '木', '金', '土'];

function detail(a: Anniversary, on: Date): string {
  if (a.milestone || !a.repeatYearly || a.noYear) return '';
  const n = yearsAt(a.date, on);
  if (n <= 0) return '';
  return a.kind === 'birthday' ? `（${n}歳）` : `（${n}周年）`;
}

export default function Calendar() {
  const { data, all, update } = useStore();
  const [draft, setDraft] = useState('');
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() + 1 });
  const [selected, setSelected] = useState<number | null>(cursor.y === today.getFullYear() ? today.getDate() : null);
  const oshiById = useMemo(() => new Map(data.oshis.map((o) => [o.id, o])), [data.oshis]);
  const byDay = useMemo(() => occurrencesInMonth(all, cursor.y, cursor.m), [all, cursor]);
  const todoByDay = useMemo(() => todosInMonth(data.todos, cursor.y, cursor.m), [data.todos, cursor]);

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
  const selectedTodos = selected ? (todoByDay.get(selected) ?? []) : [];

  // 日付の中で直接入力した予定を、その日の 23:59 締切で追加する（時間はタップして変えられる）
  const addOnDay = () => {
    const title = draft.trim();
    if (!title || !selected) return;
    const t: Todo = { id: newId(), title, due: dueOnDay(cursor.y, cursor.m, selected).toISOString(), oshiId: data.homeOshiId ?? data.oshis[0]?.id, done: false };
    update((d) => ({ ...d, todos: [...(d.todos ?? []), t] }));
    setDraft('');
    ensurePermission().catch(() => false);
  };
  const toggle = (id: string) => update((d) => ({ ...d, todos: (d.todos ?? []).map((x) => (x.id === id ? { ...x, done: !x.done } : x)) }));
  const addParams = selected ? { date: `${cursor.y}-${cursor.m}-${selected}` } : {};
  const monthList = [...byDay.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 0, paddingBottom: 120 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View style={{ marginHorizontal: -16 }}>
        <TabHeader
          title="カレンダー"
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="イベントを追加" onPress={() => router.push({ pathname: '/todo/edit', params: addParams })}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>＋ イベント追加</Text>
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
              const todos = todoByDay.get(day) ?? [];
              const sel = selected === day;
              const dots = [...new Set(items.map((a) => oshiById.get(a.oshiId)?.colors[0] ?? T.accent))].slice(0, 3);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${cursor.m}月${day}日${items.length ? `、記念日${items.length}件` : ''}${todos.length ? `、イベント${todos.length}件` : ''}`}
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
                    {todos.length ? <View style={{ width: 6, height: 6, borderRadius: 1.5, backgroundColor: todos.every((x) => x.done) ? T.line : T.text }} /> : null}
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
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={addOnDay}
              returnKeyType="done"
              maxLength={40}
              placeholder="この日に予定を入れる（例：FC先行の申込）"
              placeholderTextColor={T.sub}
              accessibilityLabel={`${cursor.m}月${selected}日の予定を入力`}
              style={{ flex: 1, fontSize: 15, color: T.text, paddingVertical: 8 }}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="この日に追加" disabled={!draft.trim()} onPress={addOnDay} hitSlop={8}>
              <Text style={{ color: draft.trim() ? T.accent : T.line, fontWeight: '800' }}>追加</Text>
            </Pressable>
          </Card>
          {selectedTodos.map((x) => (
            <TodoRow key={x.id} t={x} oshi={x.oshiId ? oshiById.get(x.oshiId) : undefined} onToggle={() => toggle(x.id)} />
          ))}
          {selectedItems.map((a) => (
            <Row key={a.id} a={a} on={selectedDate} today={today} oshi={oshiById.get(a.oshiId)} />
          ))}
          {selectedItems.length === 0 && selectedTodos.length === 0 ? <Text style={s.sub}>この日の記念日・イベントはまだありません</Text> : null}
        </>
      ) : null}

      {todoByDay.size > 0 && !selected ? (
        <>
          <Text style={s.h2}>{cursor.m}月のイベント</Text>
          {[...todoByDay.values()].flat().map((x) => (
            <TodoRow key={x.id} t={x} oshi={x.oshiId ? oshiById.get(x.oshiId) : undefined} onToggle={() => toggle(x.id)} />
          ))}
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

function TodoRow({ t, oshi, onToggle }: { t: Todo; oshi?: Oshi; onToggle: () => void }) {
  const d = new Date(t.due);
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`${t.title}を${t.done ? '未完了に戻す' : '完了にする'}`} hitSlop={10} onPress={onToggle}>
        <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: T.accent, backgroundColor: t.done ? T.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {t.done ? <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityHint="時間や内容を変える" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/todo/edit', params: { id: t.id } })}>
        <Text style={{ color: t.done ? T.sub : T.text, fontWeight: '700', textDecorationLine: t.done ? 'line-through' : 'none' }} numberOfLines={1}>
          📌 {t.title}
        </Text>
        <Text style={s.sub}>
          {d.getMonth() + 1}/{d.getDate()} {d.getHours()}:{String(d.getMinutes()).padStart(2, '0')}まで{oshi ? `・${oshi.name}` : ''}
        </Text>
      </Pressable>
      <Text style={{ color: T.sub, fontSize: 18 }}>›</Text>
    </Card>
  );
}

function Row({ a, on, today, oshi }: { a: Anniversary; on: Date; today: Date; oshi?: Oshi }) {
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
