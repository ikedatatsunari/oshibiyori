import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Text, View } from 'react-native';

import { ColorPicker } from '@/components/color-picker';
import { Button, Field, Label, OshiAvatar, s } from '@/components/ui';
import { ensurePermission } from '@/lib/notifications';
import { deleteFileQuietly, pickPhoto, storeOshiPhoto } from '@/lib/photos';
import { newId, useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';

export default function EditOshi() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useOshi(id);
  const { saveOshi, deleteOshi, data } = useStore();
  const [name, setName] = useState(existing?.name ?? '');
  const [colors, setColors] = useState<string[]>(existing?.colors ?? []);
  const [photo, setPhoto] = useState<{ photoUri?: string; widgetPhotoUri?: string }>({
    photoUri: existing?.photoUri,
    widgetPhotoUri: existing?.widgetPhotoUri,
  });
  const [busy, setBusy] = useState(false);
  const oshiId = existing?.id ?? id ?? newId();

  const choosePhoto = async () => {
    const uri = await pickPhoto();
    if (!uri) return;
    setBusy(true);
    try {
      const stored = await storeOshiPhoto(oshiId, uri);
      setPhoto(stored);
    } catch {
      Alert.alert('写真を読み込めませんでした', '別の写真でお試しください。');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (existing && existing.photoUri !== photo.photoUri) {
      deleteFileQuietly(existing.photoUri);
      deleteFileQuietly(existing.widgetPhotoUri);
    }
    saveOshi({
      id: oshiId,
      name: name.trim(),
      colors: colors.length ? colors : ['#FF6FA5'],
      photoUri: photo.photoUri,
      widgetPhotoUri: photo.widgetPhotoUri,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    if (!existing) {
      // 初回登録の直後に通知の許可を求める（記念日の当日通知に必要）
      if (data.oshis.length === 0) await ensurePermission().catch(() => false);
      router.replace({ pathname: '/oshi/[id]', params: { id: oshiId } });
    } else {
      router.back();
    }
  };

  const remove = () => {
    Alert.alert(`${existing?.name}を削除しますか？`, '登録した記念日も一緒に削除されます。', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteOshi(oshiId);
          router.dismissTo('/');
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Pressable onPress={choosePhoto} disabled={busy}>
            <OshiAvatar oshi={{ name, colors, photoUri: photo.photoUri }} size={112} />
            {busy ? <ActivityIndicator style={{ position: 'absolute', top: 44, left: 44 }} /> : null}
          </Pressable>
          <Pressable onPress={choosePhoto} disabled={busy}>
            <Text style={{ color: T.accent, fontWeight: '700' }}>{photo.photoUri ? '写真を変更' : '写真を選ぶ'}</Text>
          </Pressable>
          <Text style={[s.sub, { fontSize: 11 }]}>写真は端末の中だけに保存され、外部に送信されません</Text>
        </View>
        <Field label="推しの名前" value={name} onChangeText={setName} placeholder="例：ひかり" maxLength={30} />
        <ColorPicker value={colors} onChange={setColors} />
        <Label>プレビュー</Label>
        <View style={{ flexDirection: 'row', height: 40, borderRadius: 12, overflow: 'hidden' }}>
          {(colors.length ? colors : ['#FF6FA5']).map((c, i) => (
            <View key={i} style={{ flex: 1, backgroundColor: c }} />
          ))}
        </View>
        <Button title={existing ? '保存する' : '登録する'} onPress={save} disabled={!name.trim() || busy} />
        {existing ? <Button title="この推しを削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
