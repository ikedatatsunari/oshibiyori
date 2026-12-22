import * as MediaLibrary from 'expo-media-library';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Button, Chip, Field, Label, s } from '@/components/ui';
import { pickPhoto, storeGoodsImage } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { TradeList } from '@/lib/types';

const NOTES = ['郵送のみ', '手渡し希望', '定形郵便', '同種優先', '複数交換歓迎', 'お値段交換も可'];

type Cell = { key: string; name: string; uri?: string; n?: number };

function Grid({ title, color, cells, w }: { title: string; color: string; cells: Cell[]; w: number }) {
  const cols = cells.length > 6 ? 4 : 3;
  const size = (w - 16 - (cols - 1) * 6) / cols;
  return (
    <View style={{ width: w, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff', borderWidth: 2, borderColor: color }}>
      <View style={{ backgroundColor: color, paddingVertical: 6, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '900', fontSize: 18, letterSpacing: 4 }}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 8 }}>
        {cells.length ? (
          cells.map((c) => (
            <View key={c.key} style={{ width: size, alignItems: 'center' }}>
              <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: '#F6F3F7', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {c.uri ? <Image source={{ uri: c.uri }} contentFit="contain" style={{ width: '92%', height: '92%' }} /> : <Text style={{ fontSize: size * 0.35 }}>❔</Text>}
                {c.n && c.n > 1 ? (
                  <View style={{ position: 'absolute', right: 3, bottom: 3, backgroundColor: color, borderRadius: 999, paddingHorizontal: 6 }}>
                    <Text style={{ color: '#fff', fontWeight: '900', fontSize: 11 }}>×{c.n}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: '#333', marginTop: 2 }}>
                {c.name}
              </Text>
            </View>
          ))
        ) : (
          <Text style={{ color: '#999', padding: 10 }}>なし</Text>
        )}
      </View>
    </View>
  );
}

export default function TradeScreen() {
  const { data, update } = useStore();
  const { width } = useWindowDimensions();
  const goods = data.goods ?? [];
  const t: TradeList = data.trade ?? { give: [], want: [], note: '郵送のみ', title: '' };
  // 変更は、画面に描いたときではなく、その場の最新の一覧に足す（続けて押したとき前の分が消えないように）
  const set = (p: Partial<TradeList> | ((cur: TradeList) => Partial<TradeList>)) =>
    update((d) => {
      const cur = d.trade ?? t;
      return { ...d, trade: { ...cur, ...(typeof p === 'function' ? p(cur) : p) } };
    });
  const [wantName, setWantName] = useState('');
  const ref = useRef<ComponentRef<typeof View>>(null);
  const W = width - 32;
  const half = (W - 30) / 2;

  const giveCells: Cell[] = t.give.flatMap((x) => {
    const g = goods.find((y) => y.id === x.id);
    return g ? [{ key: g.id, name: g.name, uri: g.imageUri, n: x.n }] : [];
  });
  const wantCells: Cell[] = t.want.map((x) => ({ key: x.key, name: x.name, uri: x.imageUri }));

  const toggleGive = (id: string, count: number) =>
    set(({ give }) => {
      const cur = give.find((x) => x.id === id);
      if (!cur) return { give: [...give, { id, n: Math.max(1, count - 1) }] };
      if (cur.n < count) return { give: give.map((x) => (x.id === id ? { ...x, n: x.n + 1 } : x)) };
      return { give: give.filter((x) => x.id !== id) };
    });

  const addWant = async (withPhoto: boolean) => {
    if (!wantName.trim()) return;
    const key = newId();
    let imageUri: string | undefined;
    if (withPhoto) {
      const uri = await pickPhoto(false);
      if (uri) imageUri = await storeGoodsImage(key, uri, false, 1200).catch(() => undefined);
    }
    const name = wantName.trim();
    set(({ want }) => ({ want: [...want, { key, name, imageUri }] }));
    setWantName('');
  };

  const capture = () => captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  const share = async () => {
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: '求・譲画像を共有' });
    } catch {
      Alert.alert('共有できませんでした', 'もう一度お試しください。');
    }
  };
  const save = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) return Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
      await MediaLibrary.Asset.create(await capture());
      Alert.alert('保存しました', 'Xに投稿するときに添付してください。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View ref={ref} collapsable={false} style={{ width: W, borderRadius: 22, overflow: 'hidden' }}>
        <LinearGradient colors={['#FFE6F0', '#EDE6FF']} style={{ padding: 10, gap: 10 }}>
          {t.title ? <Text style={{ textAlign: 'center', fontWeight: '900', fontSize: 16, color: '#333' }}>{t.title}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Grid title="譲" color="#FF5C9A" cells={giveCells} w={half} />
            <Text style={{ fontSize: 22, fontWeight: '900', color: '#888', marginTop: 40 }}>⇄</Text>
            <Grid title="求" color="#4A7DFF" cells={wantCells} w={half} />
          </View>
          {t.note ? (
            <View style={{ backgroundColor: '#ffffffcc', borderRadius: 12, padding: 8 }}>
              <Text style={{ fontSize: 12, color: '#333', textAlign: 'center', fontWeight: '700' }}>{t.note}</Text>
            </View>
          ) : null}
          <Text style={{ textAlign: 'right', fontSize: 9, color: '#0006' }}>推し日和で作成</Text>
        </LinearGradient>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title="Xなどに共有" onPress={share} disabled={!giveCells.length && !wantCells.length} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="画像で保存" kind="secondary" onPress={save} disabled={!giveCells.length && !wantCells.length} />
        </View>
      </View>

      <Field label="タイトル（任意）" value={t.title} onChangeText={(v) => set({ title: v })} placeholder="例：〇〇ライブ 缶バッジ交換" maxLength={30} />

      <Label>譲（タップするたびに出す数が増えます）</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {goods.map((g) => {
          const cur = t.give.find((x) => x.id === g.id);
          return (
            <Pressable key={g.id} accessibilityRole="button" onPress={() => toggleGive(g.id, g.count)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 10, borderRadius: 999, backgroundColor: cur ? '#FF5C9A' : T.card }}>
              <Image source={{ uri: g.imageUri }} style={{ width: 30, height: 30, borderRadius: 15 }} contentFit="cover" />
              <Text style={{ color: cur ? '#fff' : T.text, fontWeight: '700', fontSize: 12 }}>
                {g.name}
                {cur ? ` ×${cur.n}` : ` (${g.count})`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Label>求（ほしいもの）</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput value={wantName} onChangeText={setWantName} placeholder="例：〇〇 缶バッジ 衣装ver." style={{ flex: 1, backgroundColor: T.card, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: T.text }} />
        <Button title="＋" onPress={() => addWant(false)} disabled={!wantName.trim()} />
        <Button title="📷" kind="secondary" onPress={() => addWant(true)} disabled={!wantName.trim()} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {t.want.map((w) => (
          <Chip key={w.key} label={`${w.name} ✕`} selected onPress={() => set(({ want }) => ({ want: want.filter((x) => x.key !== w.key) }))} />
        ))}
      </View>

      <Label>条件</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {NOTES.map((n) => {
          const on = t.note.split('・').includes(n);
          return (
            <Chip
              key={n}
              label={n}
              selected={on}
              onPress={() =>
                set(({ note }) => {
                  const parts = note.split('・').filter(Boolean);
                  return { note: (parts.includes(n) ? parts.filter((x) => x !== n) : [...parts, n]).join('・') };
                })
              }
            />
          );
        })}
      </View>
      <Text style={{ color: T.sub, fontSize: 11 }}>個人情報（住所・本名）は画像に入れないでください。</Text>
    </ScrollView>
  );
}
