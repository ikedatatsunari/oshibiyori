import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { Button, Card, ColorDots, s } from '@/components/ui';
import { CHARA } from '@/lib/chara';
import { ensurePermission } from '@/lib/notifications';
import { importOshibana, type ImportResult } from '@/lib/oshibana-import';
import { capIncluded, oshisLeft } from '@/lib/oshi-limit';
import { PLUS_MAX_OSHIS, PLUS_ON_SALE, oshiLimit } from '@/lib/plus';
import { storeOshiPhoto } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { KIND_LABELS } from '@/lib/types';

const SUPPORT_NOTE = '読み込めなかった場合は、下の「ファイルの形をコピー」を押して、お問い合わせ先に貼り付けて送ってください。名前・日付などの中身は含まれません。';

export default function ImportScreen() {
  const { saveOshi, saveAnniversary, data } = useStore();
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  // 無料版の上限まで。すでに登録している推しはそのまま（減らさない）
  const room = oshisLeft(data.oshis, data.plus ? data.plusOshis : undefined, CHARA.id);
  const limit = oshiLimit(data.plus ? data.plusOshis : undefined);

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'public.zip-archive', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    setBusy(true);
    try {
      const bytes = await new File(res.assets[0].uri).bytes();
      const r = importOshibana(bytes);
      // 上限を超える分は、最初から選択を外しておく（上から順に残す）
      const flags = capIncluded(r.oshis.map((o) => o.include), room);
      setResult({ ...r, oshis: r.oshis.map((o, i) => ({ ...o, include: flags[i] })) });
    } catch {
      Alert.alert('ファイルを開けませんでした', 'Oshibana で書き出した zip ファイルを選んでください。');
    } finally {
      setBusy(false);
    }
  };

  const update = (fn: (r: ImportResult) => void) => {
    if (!result) return;
    // 写真のバイト列はそのまま共有し、編集する部分だけ複製する
    const next: ImportResult = { ...result, oshis: result.oshis.map((o) => ({ ...o, anniversaries: o.anniversaries.map((a) => ({ ...a })) })) };
    fn(next);
    setResult(next);
  };

  const run = async () => {
    if (!result) return;
    setBusy(true);
    let count = 0;
    try {
      // 念のためここでも上限で切る（画面の表示と食い違っても上限を超えて登録しない）
      const flags = capIncluded(result.oshis.map((x) => x.include), room);
      for (const o of result.oshis.filter((_, i) => flags[i])) {
        const id = newId();
        let photo: { photoUri?: string; widgetPhotoUri?: string } = {};
        if (o.photo) {
          try {
            const ext = o.photo.path.split('.').pop() ?? 'jpg';
            const tmp = new File(Paths.cache, `import-${id}.${ext}`);
            await tmp.write(o.photo.bytes);
            photo = await storeOshiPhoto(id, tmp.uri);
          } catch {
            // 写真だけ失敗しても推しは取り込む
          }
        }
        saveOshi({ id, name: o.name.trim() || '名前未設定', colors: o.colors.length ? o.colors : ['#FF6FA5'], ...photo, createdAt: new Date().toISOString() });
        for (const a of o.anniversaries.filter((x) => x.include)) {
          saveAnniversary({ id: newId(), oshiId: id, kind: a.kind, title: a.title, date: a.date, repeatYearly: a.repeatYearly });
        }
        count++;
      }
      if (data.oshis.length === 0) await ensurePermission().catch(() => false);
      Alert.alert('引っ越しが完了しました', `${count}人の推しを取り込みました。`);
      router.dismissTo('/');
    } finally {
      setBusy(false);
    }
  };

  const copyShape = async () => {
    if (!result) return;
    await Clipboard.setStringAsync(result.shape);
    Alert.alert('コピーしました', '名前や日付などの中身は含まれていません。');
  };

  const selected = result?.oshis.filter((o) => o.include).length ?? 0;
  const over = selected > room;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {!result ? (
        <>
          <Text style={s.h1}>Oshibana から引っ越す</Text>
          <Card style={{ gap: 8 }}>
            <Text style={s.h2}>手順</Text>
            <Text style={s.sub}>1. Oshibana の設定からデータを書き出し、「ファイル」アプリに保存します</Text>
            <Text style={s.sub}>2. 下のボタンを押して、保存した zip ファイルを選びます</Text>
            <Text style={s.sub}>3. 取り込む内容を確認して「取り込む」を押します</Text>
          </Card>
          <Text style={[s.sub, { fontSize: 11 }]}>ファイルはこの端末の中だけで読み込まれ、外部には送信されません。</Text>
          {busy ? <ActivityIndicator /> : <Button title="書き出したファイルを選ぶ" onPress={pick} />}
        </>
      ) : (
        <>
          <Text style={s.h1}>取り込む内容の確認</Text>
          {result.warnings.map((w, i) => (
            <Text key={i} style={{ color: T.danger, fontSize: 13 }}>
              ・{w}
            </Text>
          ))}
          {result.oshis.map((o, oi) => (
            <Card key={o.sourceId} style={{ gap: 10, opacity: o.include ? 1 : 0.5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TextInput
                  value={o.name}
                  onChangeText={(t) => update((r) => (r.oshis[oi].name = t))}
                  style={[s.input, { flex: 1, paddingVertical: 8 }]}
                />
                <Switch value={o.include} onValueChange={(v) => update((r) => (r.oshis[oi].include = v))} trackColor={{ true: T.accent }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ColorDots colors={o.colors} size={14} />
                <Text style={s.sub}>{o.colors.length ? '' : '推しカラーなし（あとで設定できます）'}</Text>
                <Text style={s.sub}>{o.photo ? '写真あり' : '写真なし'}</Text>
              </View>
              {o.anniversaries.length === 0 ? <Text style={s.sub}>記念日は見つかりませんでした</Text> : null}
              {o.anniversaries.map((a, ai) => (
                <Pressable key={ai} onPress={() => update((r) => (r.oshis[oi].anniversaries[ai].include = !a.include))} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontSize: 18, color: a.include ? T.accent : T.sub }}>{a.include ? '☑' : '☐'}</Text>
                  <Text style={{ flex: 1, color: T.text }}>
                    {a.title}（{KIND_LABELS[a.kind]}）
                  </Text>
                  <Text style={s.sub}>{a.date.replace(/-/g, '/')}</Text>
                </Pressable>
              ))}
            </Card>
          ))}
          {result.oshis.length > room ? (
            <Card style={{ gap: 8 }}>
              <Text style={{ color: T.text, fontWeight: '800' }}>
                {room > 0 ? `いまのプランでは、あと${room}人まで取り込めます` : `いまのプランで登録できる推し（${limit}人）に達しています`}
              </Text>
              <Text style={s.sub}>
                {room > 0 ? '取り込む推しを選んでください。' : ''}
                {PLUS_ON_SALE && limit < PLUS_MAX_OSHIS ? 'Plus のプランを上げると、もっと取り込めます。' : ''}
                すでに登録している推しは、そのまま残ります。
              </Text>
              {PLUS_ON_SALE && limit < PLUS_MAX_OSHIS ? <Button title="Plus を見る" kind="secondary" onPress={() => router.push('/plus')} /> : null}
            </Card>
          ) : null}
          {result.oshis.length > 0 ? (
            <Button
              title={over ? `選べるのは${room}人までです` : `${selected}人を取り込む`}
              onPress={run}
              disabled={busy || selected === 0 || over}
            />
          ) : null}
          <Text style={[s.sub, { fontSize: 12 }]}>{SUPPORT_NOTE}</Text>
          <Button title="ファイルの形をコピー" kind="secondary" onPress={copyShape} />
          <Button title="別のファイルを選ぶ" kind="secondary" onPress={() => setResult(null)} />
        </>
      )}
    </ScrollView>
  );
}
