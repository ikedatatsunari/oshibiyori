import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { ensurePermission } from '@/lib/notifications';
import { newId, useStore } from '@/lib/store';

const PRESETS = ['FC先行の申込', 'チケット入金', '一般発売', 'グッズ事後通販', '配信アーカイブ期限', 'CD予約'];

function defaultDue(date?: string): Date {
  if (date) {
    const [y, m, day] = date.split('-').map(Number);
    if (y && m && day) return new Date(y, m - 1, day, 23, 59, 0, 0);
  }
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(23, 59, 0, 0);
  return d;
}

export default function EditTodo() {
  const { id, oshiId, date } = useLocalSearchParams<{ id?: string; oshiId?: string; date?: string }>();
  const { data, update } = useStore();
  const existing = data.todos?.find((t) => t.id === id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [due, setDue] = useState<Date>(existing ? new Date(existing.due) : defaultDue(date));
  const [who, setWho] = useState<string | undefined>(existing?.oshiId ?? oshiId ?? data.homeOshiId ?? data.oshis[0]?.id);

  // 保存を2回押しても同じやることを2つ作らない
  const [tid] = useState(() => existing?.id ?? newId());

  const save = async () => {
    const t = { id: tid, title: title.trim() || 'やること', due: due.toISOString(), oshiId: who, done: existing?.done ?? false };
    update((d) => {
      const list = d.todos ?? [];
      return { ...d, todos: list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t] };
    });
    await ensurePermission().catch(() => false);
    router.back();
  };

  const remove = () =>
    Alert.alert('このやることを削除しますか？', undefined, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          update((d) => ({ ...d, todos: (d.todos ?? []).filter((x) => x.id !== existing!.id) }));
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Field label="イベント・やること" value={title} onChangeText={setTitle} placeholder="例：3rdライブのFC先行の申込" maxLength={40} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map((p) => (
            <Chip key={p} label={p} selected={title === p} onPress={() => setTitle(p)} />
          ))}
        </View>
        <Label>日時（締切）</Label>
        <Card style={{ alignItems: 'center', paddingVertical: 8 }}>
          <DateTimePicker value={due} mode="datetime" display="spinner" locale="ja-JP" minuteInterval={5} onValueChange={(_e, d) => d && setDue(d)} />
        </Card>
        <Label>だれの推し活？</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {data.oshis.map((o) => (
            <Chip key={o.id} label={o.name} selected={who === o.id} onPress={() => setWho(who === o.id ? undefined : o.id)} />
          ))}
        </View>
        <Card>
          <Label>前日と3時間前に通知でお知らせします。カレンダーにも表示されます</Label>
        </Card>
        <Button title="保存する" onPress={save} />
        {existing ? <Button title="削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
