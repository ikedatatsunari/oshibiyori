import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { Button, Chip, Field, Label, s } from '@/components/ui';
import { DEFAULT_ITEMS } from '@/lib/lives';
import { FREE_LIVES } from '@/lib/plus';
import { newId, useStore } from '@/lib/store';
import type { Live } from '@/lib/types';

function defaultDate() {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  d.setHours(18, 0, 0, 0);
  return d;
}

export default function LiveEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, update } = useStore();
  const prev = data.lives?.find((l) => l.id === id);
  const [title, setTitle] = useState(prev?.title ?? '');
  const [venue, setVenue] = useState(prev?.venue ?? '');
  const [date, setDate] = useState(prev ? new Date(prev.date) : defaultDate());
  const [seat, setSeat] = useState(prev?.seat ?? '');
  const [comp, setComp] = useState(prev?.companions.join('、') ?? '');
  const [oshiIds, setOshiIds] = useState<string[]>(prev?.oshiIds ?? (data.homeOshiId ? [data.homeOshiId] : []));

  const save = () => {
    if (!title.trim()) return;
    if (!prev && !data.plus && (data.lives?.length ?? 0) >= FREE_LIVES) {
      Alert.alert(`無料版で登録できるのは${FREE_LIVES}公演までです`, 'Plus なら何公演でも記録できます。', [
        { text: 'あとで', style: 'cancel' },
        { text: 'Plus を見る', onPress: () => router.push('/plus') },
      ]);
      return;
    }
    const companions = comp.split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean).slice(0, 8);
    const live: Live = prev
      ? { ...prev, title: title.trim(), venue: venue.trim(), date: date.toISOString(), seat: seat.trim() || undefined, companions, oshiIds }
      : { id: newId(), title: title.trim(), venue: venue.trim(), date: date.toISOString(), seat: seat.trim() || undefined, companions, oshiIds, setlist: [], plan: [], items: DEFAULT_ITEMS.map((t, i) => ({ key: `d${i}`, text: t, done: false })), expenses: [] };
    update((d) => ({ ...d, lives: prev ? (d.lives ?? []).map((l) => (l.id === live.id ? live : l)) : [...(d.lives ?? []), live] }));
    if (prev) router.back();
    else router.replace({ pathname: '/live/[id]', params: { id: live.id } });
  };

  const remove = () =>
    prev &&
    Alert.alert('この公演を削除しますか？', '記録・遠征・精算もすべて消えます。', [
      { text: 'やめる', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          update((d) => ({ ...d, lives: (d.lives ?? []).filter((l) => l.id !== prev.id) }));
          router.dismissTo('/live');
        },
      },
    ]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Field label="公演名" value={title} onChangeText={setTitle} placeholder="例：〇〇 LIVE TOUR 2027 大阪公演" maxLength={60} />
      <Field label="会場" value={venue} onChangeText={setVenue} placeholder="例：大阪城ホール" maxLength={40} />
      <Label>開演</Label>
      <View style={{ alignItems: 'flex-start' }}>
        <DateTimePicker value={date} mode="datetime" display="spinner" minuteInterval={5} locale="ja-JP" onValueChange={(_e, d) => d && setDate(d)} />
      </View>
      <Field label="座席（任意）" value={seat} onChangeText={setSeat} placeholder="例：アリーナB3ブロック 12列" maxLength={40} />
      <Field label="同行者（任意・読点区切り）" value={comp} onChangeText={setComp} placeholder="例：みき、さや" maxLength={80} />
      {data.oshis.length ? (
        <>
          <Label>推し</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.oshis.map((o) => (
              <Chip key={o.id} label={o.name} selected={oshiIds.includes(o.id)} onPress={() => setOshiIds((x) => (x.includes(o.id) ? x.filter((y) => y !== o.id) : [...x, o.id]))} />
            ))}
          </View>
        </>
      ) : null}
      <Text style={s.sub}>前日の夜に、持ち物の残りをお知らせします。</Text>
      <Button title="保存" onPress={save} disabled={!title.trim()} />
      {prev ? <Button title="削除" kind="danger" onPress={remove} /> : null}
    </ScrollView>
  );
}
