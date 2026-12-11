import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';

import { CutoutSticker } from '@/components/decor';
import { Button, Card, s } from '@/components/ui';
import { deleteFileQuietly, pickPhoto, storeCutout } from '@/lib/photos';
import { useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { canCutout, cutoutSubject } from '../../../modules/subject-cutout';

export default function CutoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const oshi = useOshi(id);
  const { saveOshi } = useStore();
  const [result, setResult] = useState<{ uri: string; width: number } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!oshi) return null;
  const available = canCutout();

  const choose = async () => {
    const uri = await pickPhoto(false);
    if (!uri) return;
    setBusy(true);
    try {
      const r = await cutoutSubject(uri);
      setResult({ uri: r.uri, width: r.width });
    } catch (e) {
      Alert.alert('切り抜けませんでした', e instanceof Error ? e.message : '人やキャラがはっきり写った写真でお試しください。');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const stored = await storeCutout(oshi.id, result.uri, result.width);
      deleteFileQuietly(oshi.cutoutUri);
      deleteFileQuietly(oshi.widgetCutoutUri);
      saveOshi({ ...oshi, ...stored });
      router.back();
    } catch {
      Alert.alert('保存できませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h1}>{oshi.name}を切り抜く</Text>
      <Text style={s.sub}>写真を選ぶと、人やキャラだけを自動で切り抜きます。ホームで窓から飛び出したり、ステッカーとして飾れます。写真は端末の中だけで処理します。</Text>
      {!available ? (
        <Card>
          <Text style={{ color: T.danger }}>自動切り抜きは iOS 17 以上の iPhone で使えます。</Text>
        </Card>
      ) : null}
      <Card style={{ alignItems: 'center', justifyContent: 'center', minHeight: 320, backgroundColor: '#F4EEF5' }}>
        {busy ? (
          <ActivityIndicator size="large" />
        ) : result || oshi.cutoutUri ? (
          <CutoutSticker uri={result?.uri ?? oshi.cutoutUri!} size={280} />
        ) : (
          <Text style={s.sub}>まだ切り抜きがありません</Text>
        )}
      </Card>
      <View style={{ gap: 10 }}>
        <Button title={result || oshi.cutoutUri ? '別の写真で切り抜く' : '写真を選んで切り抜く'} kind={result ? 'secondary' : 'primary'} onPress={choose} disabled={busy || !available} />
        {result ? <Button title="この切り抜きを使う" onPress={save} disabled={busy} /> : null}
        {oshi.cutoutUri && !result ? (
          <Button
            title="切り抜きを外す"
            kind="danger"
            onPress={() => {
              deleteFileQuietly(oshi.cutoutUri);
              deleteFileQuietly(oshi.widgetCutoutUri);
              saveOshi({ ...oshi, cutoutUri: undefined, widgetCutoutUri: undefined });
              router.back();
            }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
