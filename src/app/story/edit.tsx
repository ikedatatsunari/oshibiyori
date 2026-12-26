import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { formatYMD, parseYMD, toLocalDate } from '@/lib/dates';
import { deleteFileQuietly, pickPhoto, storeLogPhoto } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';

const PROMPTS = ['推しと出会った日', 'はじめて現場に行った日', '推しに救われた日', '忘れられない一言', '推しの好きなところ'];

export default function EditStory() {
  const { id, oshiId } = useLocalSearchParams<{ id?: string; oshiId?: string }>();
  const { data, update } = useStore();
  const existing = data.stories?.find((c) => c.id === id);
  const [cid] = useState(existing?.id ?? newId());
  const known = (x?: string) => (x && data.oshis.some((o) => o.id === x) ? x : undefined);
  const [who, setWho] = useState(existing?.oshiId ?? known(oshiId) ?? known(data.homeOshiId) ?? data.oshis[0]?.id);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [date, setDate] = useState<Date>(existing ? toLocalDate(parseYMD(existing.date)) : new Date());
  const [photoUri, setPhotoUri] = useState(existing?.photoUri);
  const [busy, setBusy] = useState(false);

  const choosePhoto = async () => {
    const uri = await pickPhoto(false);
    if (!uri) return;
    setBusy(true);
    try {
      if (photoUri && photoUri !== existing?.photoUri) deleteFileQuietly(photoUri);
      setPhotoUri(await storeLogPhoto(cid, uri));
    } catch {
      Alert.alert('写真を読み込めませんでした');
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (!who) return;
    if (existing?.photoUri && existing.photoUri !== photoUri) deleteFileQuietly(existing.photoUri);
    const ch = { id: cid, oshiId: who, title: title.trim() || '無題', body: body.trim(), date: formatYMD(date), photoUri };
    update((d) => {
      const list = d.stories ?? [];
      return { ...d, stories: list.some((x) => x.id === cid) ? list.map((x) => (x.id === cid ? ch : x)) : [...list, ch] };
    });
    router.back();
  };

  const remove = () =>
    Alert.alert('この話を削除しますか？', undefined, [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteFileQuietly(existing?.photoUri);
          update((d) => ({ ...d, stories: (d.stories ?? []).filter((x) => x.id !== cid) }));
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <Label>だれとの物語？</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {data.oshis.map((o) => (
            <Chip key={o.id} label={o.name} selected={who === o.id} onPress={() => setWho(o.id)} />
          ))}
        </View>
        <Field label="タイトル" value={title} onChangeText={setTitle} placeholder="例：はじめて名前を呼ばれた日" maxLength={40} />
        {!existing ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {PROMPTS.map((p) => (
              <Chip key={p} label={`💡 ${p}`} selected={title === p} onPress={() => setTitle(p)} />
            ))}
          </ScrollView>
        ) : null}
        <Label>本文</Label>
        <TextInput
          accessibilityLabel="本文"
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="あの日のこと、気持ち、推しの言葉…自由に書いてください"
          placeholderTextColor="#B9AFC2"
          maxLength={5000}
          style={[s.input, { minHeight: 220, textAlignVertical: 'top', fontFamily: 'HiraMinProN-W3', fontSize: 16, lineHeight: 28, backgroundColor: '#FFFDF7' }]}
        />
        <Text style={[s.sub, { textAlign: 'right' }]}>{body.length} / 5000</Text>
        <Label>日付</Label>
        <Card style={{ alignItems: 'center', paddingVertical: 8 }}>
          <DateTimePicker value={date} mode="date" display="compact" locale="ja-JP" onValueChange={(_e, d) => d && setDate(d)} />
        </Card>
        <Label>写真（任意）</Label>
        <Pressable accessibilityRole="button" onPress={choosePhoto} disabled={busy}>
          <Card style={{ alignItems: 'center', justifyContent: 'center', minHeight: 100, padding: photoUri ? 0 : 16, overflow: 'hidden' }}>
            {busy ? <ActivityIndicator /> : photoUri ? <Image source={{ uri: photoUri }} style={{ width: '100%', height: 200 }} contentFit="cover" /> : <Text style={{ color: T.accent, fontWeight: '700' }}>＋ 写真を添える</Text>}
          </Card>
        </Pressable>
        <Button title="保存する" onPress={save} disabled={!who || busy} />
        {existing ? <Button title="この話を削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
