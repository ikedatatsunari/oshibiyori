import { useFonts } from 'expo-font';
import * as MediaLibrary from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { FONTS, fontStyle, TEMPLATES, TemplateView, type TemplateHandle, type TemplateKind } from '@/components/templates';
import { TEXT_COLORS, TextLayers, type TextLayer } from '@/components/text-layers';
import { Button, Chip, Label, s } from '@/components/ui';
import { upcoming } from '@/lib/dates';
import { EXTRA_FONTS } from '@/lib/fonts';
import { useOshi, useStore } from '@/lib/store';

export default function Create() {
  const params = useLocalSearchParams<{ oshiId: string; anniversaryId?: string }>();
  const oshi = useOshi(params.oshiId);
  const { data, all } = useStore();
  // 登録した記念日＋直近のキリ番（通知から来たキリ番も含める）
  const today0 = new Date();
  const nextMs = upcoming(all.filter((a) => a.milestone && a.oshiId === params.oshiId), today0).slice(0, 2).map((x) => x.anniversary);
  const fromParam = all.find((a) => a.id === params.anniversaryId && a.milestone);
  const mine = [
    ...data.anniversaries.filter((a) => a.oshiId === params.oshiId),
    ...nextMs,
    ...(fromParam && !nextMs.includes(fromParam) ? [fromParam] : []),
  ];
  const [annId, setAnnId] = useState<string | undefined>(params.anniversaryId || mine[0]?.id);
  const [kind, setKind] = useState<TemplateKind>('celebrate');
  const [font, setFont] = useState('default');
  // 追加フォントはこの画面を開いたときに読み込む（読み込み前は標準フォントで表示）
  const [fontsReady] = useFonts(EXTRA_FONTS);
  const [busy, setBusy] = useState(false);
  const ref = useRef<TemplateHandle>(null);
  // テンプレの上に直接打ち込む文字
  const [texts, setTexts] = useState<TextLayer[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const { width } = useWindowDimensions();

  if (!oshi) return null;
  const cur = texts.find((x) => x.id === sel);
  const patch = (p: Partial<TextLayer>) => setTexts((l) => l.map((x) => (x.id === sel ? { ...x, ...p } : x)));
  const anniversary = mine.find((a) => a.id === annId);
  const size = TEMPLATES.find((t) => t.kind === kind)!.size;
  const scale = Math.min(1, (width - 32) / size.w);

  const capture = async () => {
    // 選択枠や入力欄が写らないよう外してから、元サイズ×端末の解像度で書き出す
    setSel(null);
    setEditing(null);
    setTexts((l) => l.filter((x) => x.text.trim()));
    await new Promise((r) => setTimeout(r, 80));
    return captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  };

  const save = async () => {
    setBusy(true);
    try {
      // 写真への「追加のみ」の許可。ライブラリ全体の閲覧許可は求めない
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = await capture();
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', kind === 'wallpaper' ? '写真アプリから壁紙に設定できます。' : '写真アプリに保存しました。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      // キャンセル時も含め何もしない
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Label>テンプレート</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TEMPLATES.map((t) => (
          <Chip key={t.kind} label={t.label} selected={kind === t.kind} onPress={() => setKind(t.kind)} />
        ))}
      </ScrollView>
      <Label>フォント</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FONTS.map((f) => (
          <Chip key={f.id} label={f.label} selected={font === f.id} onPress={() => setFont(f.id)} />
        ))}
      </ScrollView>
      {mine.length > 0 ? (
        <>
          <Label>記念日</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {mine.map((a) => (
              <Chip key={a.id} label={a.title} selected={annId === a.id} onPress={() => setAnnId(a.id)} />
            ))}
          </ScrollView>
        </>
      ) : (
        <Text style={s.sub}>記念日を登録すると、日付やカウントダウンが自動で入ります。</Text>
      )}

      <View style={{ alignItems: 'center' }}>
        <View style={{ width: size.w * scale, height: size.h * scale, borderRadius: 16, overflow: 'hidden' }}>
          <View style={{ width: size.w, height: size.h, transform: [{ scale }], transformOrigin: 'top left' }}>
            <TemplateView ref={ref} kind={kind} oshi={oshi} anniversary={anniversary} today={new Date()} font={fontsReady ? font : 'default'}>
              <TextLayers
                width={size.w}
                height={size.h}
                layers={texts}
                selected={sel}
                editing={editing}
                font={fontStyle(fontsReady ? font : 'default')}
                onChange={setTexts}
                onSelect={setSel}
                onEdit={setEditing}
              />
            </TemplateView>
          </View>
        </View>
      </View>
      {cur ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {TEXT_COLORS.map((c) => (
              <Pressable key={c} accessibilityRole="button" accessibilityLabel="文字の色" onPress={() => patch({ color: c })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: cur.color === c ? 3 : 1, borderColor: cur.color === c ? '#FF5C9A' : '#0002' }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="A−" selected={false} onPress={() => patch({ size: Math.max(10, cur.size - 4) })} />
            <Chip label="A＋" selected={false} onPress={() => patch({ size: Math.min(90, cur.size + 4) })} />
            <Chip label="フチ" selected={cur.stroke} onPress={() => patch({ stroke: !cur.stroke })} />
            <Chip label="✎ 文字を直す" selected={false} onPress={() => setEditing(cur.id)} />
            <Chip label="🗑 消す" selected={false} onPress={() => { setTexts((l) => l.filter((x) => x.id !== cur.id)); setSel(null); setEditing(null); }} />
            <Chip label="完了" selected onPress={() => { setSel(null); setEditing(null); }} />
          </View>
        </View>
      ) : (
        <Text style={[s.sub, { textAlign: 'center' }]}>画像の好きな場所をタップすると、直接文字を入れられます</Text>
      )}

      <Button title="写真に保存" onPress={save} disabled={busy} />
      <Button title="Xなどに共有" kind="secondary" onPress={share} disabled={busy} />
      <Button title="🎀 推しを飾り付けする" kind="secondary" onPress={() => router.push({ pathname: '/oshi/decorate', params: { id: oshi.id } })} />
    </ScrollView>
  );
}
