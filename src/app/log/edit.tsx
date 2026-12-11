import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { formatYMD, parseYMD, toLocalDate } from '@/lib/dates';
import { deleteFileQuietly, pickPhoto, storeLogPhoto } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { LOG_KINDS, type LogKind } from '@/lib/types';

export default function EditLog() {
  const { id, oshiId } = useLocalSearchParams<{ id?: string; oshiId?: string }>();
  const { data, saveLog, deleteLog } = useStore();
  const existing = data.logs?.find((l) => l.id === id);
  const [logId] = useState(existing?.id ?? newId());
  const [kind, setKind] = useState<LogKind>(existing?.kind ?? 'live');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [memo, setMemo] = useState(existing?.memo ?? '');
  const [amount, setAmount] = useState(existing?.amount ? String(existing.amount) : '');
  const [date, setDate] = useState<Date>(existing ? toLocalDate(parseYMD(existing.date)) : new Date());
  const [oshiIds, setOshiIds] = useState<string[]>(existing?.oshiIds ?? (oshiId ? [oshiId] : data.oshis.slice(0, 1).map((o) => o.id)));
  const [photoUri, setPhotoUri] = useState(existing?.photoUri);
  const [busy, setBusy] = useState(false);

  const choosePhoto = async () => {
    const uri = await pickPhoto(false);
    if (!uri) return;
    setBusy(true);
    try {
      if (photoUri && photoUri !== existing?.photoUri) deleteFileQuietly(photoUri);
      setPhotoUri(await storeLogPhoto(logId, uri));
    } catch {
      Alert.alert('写真を読み込めませんでした', '別の写真でお試しください。');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (existing?.photoUri && existing.photoUri !== photoUri) deleteFileQuietly(existing.photoUri);
    const n = Number(amount.replace(/[^0-9]/g, ''));
    saveLog({
      id: logId,
      oshiIds,
      kind,
      title: title.trim() || LOG_KINDS[kind].label,
      date: formatYMD(date),
      memo: memo.trim() || undefined,
      photoUri,
      amount: n > 0 ? n : undefined,
    });
    router.back();
  };

  const remove = () => {
    Alert.alert('この記録を削除しますか？', undefined, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteLog(logId);
          router.back();
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Label>なにをした？</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(LOG_KINDS) as LogKind[]).map((k) => (
            <Chip key={k} label={`${LOG_KINDS[k].icon} ${LOG_KINDS[k].label}`} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </View>
        <Field label="タイトル" value={title} onChangeText={setTitle} placeholder="例：冬ツアー東京2日目、アクスタ購入" maxLength={40} />
        <Label>だれの推し活？</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {data.oshis.map((o) => {
            const on = oshiIds.includes(o.id);
            return <Chip key={o.id} label={o.name} selected={on} onPress={() => setOshiIds(on ? oshiIds.filter((x) => x !== o.id) : [...oshiIds, o.id])} />;
          })}
        </View>
        <Field label="使った金額（円・任意）" value={amount} onChangeText={setAmount} keyboardType="number-pad" placeholder="例：9800" maxLength={9} />
        <Label>日付</Label>
        <Card style={{ alignItems: 'center', paddingVertical: 8 }}>
          <DateTimePicker value={date} mode="date" display="compact" locale="ja-JP" onValueChange={(_e, d) => d && setDate(d)} />
        </Card>
        <Label>写真（任意）</Label>
        <Pressable accessibilityRole="button" accessibilityLabel={photoUri ? '写真を変更' : '写真を追加'} onPress={choosePhoto} disabled={busy}>
          <Card style={{ alignItems: 'center', justifyContent: 'center', minHeight: 120, padding: photoUri ? 0 : 16, overflow: 'hidden' }}>
            {busy ? (
              <ActivityIndicator />
            ) : photoUri ? (
              <Image source={{ uri: photoUri }} style={{ width: '100%', height: 220 }} contentFit="cover" />
            ) : (
              <Text style={{ color: T.accent, fontWeight: '700' }}>＋ 写真を追加（チケット・グッズ・会場など）</Text>
            )}
          </Card>
        </Pressable>
        <Field label="メモ（任意）" value={memo} onChangeText={setMemo} placeholder="セトリ、感想、座席など" multiline style={[s.input, { minHeight: 96, textAlignVertical: 'top' }]} maxLength={1000} />
        <Button title="記録する" onPress={save} disabled={busy} />
        {existing ? <Button title="削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
