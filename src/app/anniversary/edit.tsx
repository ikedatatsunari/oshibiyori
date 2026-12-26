import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Switch, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { formatYMD, parseYMD, toLocalDate } from '@/lib/dates';
import { newId, useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { KIND_LABELS, type AnniversaryKind } from '@/lib/types';

const KINDS: AnniversaryKind[] = ['birthday', 'debut', 'oshi-start', 'event'];

export default function EditAnniversary() {
  const { oshiId, id, first, home } = useLocalSearchParams<{ oshiId: string; id?: string; first?: string; home?: string }>();
  const { data, saveAnniversary, deleteAnniversary, setWidgetOshi } = useStore();
  const oshi = useOshi(oshiId);
  const existing = data.anniversaries.find((a) => a.id === id);

  const [kind, setKind] = useState<AnniversaryKind>(existing?.kind ?? 'birthday');
  const [title, setTitle] = useState(existing?.title ?? KIND_LABELS.birthday);
  const [titleEdited, setTitleEdited] = useState(!!existing);
  const [date, setDate] = useState<Date>(existing ? toLocalDate(parseYMD(existing.date)) : new Date());
  const [repeat, setRepeat] = useState(existing?.repeatYearly ?? true);

  const pickKind = (k: AnniversaryKind) => {
    setKind(k);
    if (!titleEdited) setTitle(KIND_LABELS[k]);
    setRepeat(k !== 'event');
  };

  // 保存を2回押しても同じ記念日を2つ作らない
  const [aid] = useState(() => existing?.id ?? newId());

  const save = () => {
    const ymd = formatYMD(date);
    saveAnniversary({
      id: aid,
      oshiId: oshiId!,
      kind,
      title: title.trim() || KIND_LABELS[kind],
      date: ymd,
      repeatYearly: repeat,
      // 生まれ年不明（龍青の誕生日など）は、年を変えない限りそのまま（年齢を出さない）
      noYear: existing?.noYear && ymd.slice(0, 4) === existing.date.slice(0, 4) ? true : undefined,
    });
    if (first === '1') {
      // はじめての記念日: ウィジェットにこの推しを出し、追加方法を案内する
      setWidgetOshi(oshiId!);
      // 龍青と入れ替えたときは、自分の推しに変わったホームを見せる
      if (home === '1') router.dismissTo('/');
      else router.replace({ pathname: '/oshi/[id]', params: { id: oshiId! } });
      setTimeout(
        () =>
          Alert.alert(
            '「あと何日」をホーム画面に出そう',
            'ホーム画面の何もないところを長押し →「編集」→「ウィジェットを追加」→「推し日和」を選ぶと、毎日カウントダウンが見られます。',
            [{ text: 'OK' }],
          ),
        700,
      );
      return;
    }
    router.back();
  };

  const remove = () => {
    Alert.alert('この記念日を削除しますか？', undefined, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteAnniversary(existing!.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>{oshi?.name}の記念日</Text>
        <Label>種類</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {KINDS.map((k) => (
            <Chip key={k} label={KIND_LABELS[k]} selected={kind === k} onPress={() => pickKind(k)} />
          ))}
        </View>
        <Field
          label="名前"
          value={title}
          onChangeText={(t) => {
            setTitle(t);
            setTitleEdited(true);
          }}
          placeholder="例：生誕祭、1stライブ"
          maxLength={24}
        />
        <Label>日付</Label>
        <Card style={{ alignItems: 'center', paddingVertical: 8 }}>
          <DateTimePicker
            value={date}
            mode="date"
            display="spinner"
            locale="ja-JP"
            minimumDate={new Date(1900, 0, 1)}
            maximumDate={new Date(2100, 11, 31)}
            onValueChange={(_e, d) => d && setDate(d)}
          />
        </Card>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: T.text, fontWeight: '700' }}>毎年くり返す</Text>
            <Text style={s.sub}>誕生日・記念日はオン、ライブなど1回きりの予定はオフ</Text>
          </View>
          <Switch accessibilityLabel="毎年くり返す" value={repeat} onValueChange={setRepeat} trackColor={{ true: T.accent }} />
        </Card>
        <Button title="保存する" onPress={save} />
        {existing ? <Button title="削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
