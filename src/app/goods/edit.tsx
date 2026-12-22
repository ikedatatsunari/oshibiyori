import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { CutoutSticker } from '@/components/decor';
import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { deleteFileQuietly, pickPhoto, storeGoodsImage, takePhoto } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { GoodsItem } from '@/lib/types';
import { canCutout, cutoutSubject } from '../../../modules/subject-cutout';

const PRESETS = ['アクスタ', '缶バッジ', 'ぬい', 'ブロマイド', 'チェキ', 'アクキー', 'タオル', 'うちわ', 'CD', 'ペンライト'];

export default function GoodsEdit() {
  const { id, preset } = useLocalSearchParams<{ id?: string; preset?: string }>();
  const { data, update } = useStore();
  const prev = data.goods?.find((g) => g.id === id);
  const [name, setName] = useState(prev?.name ?? preset ?? '');
  const [count, setCount] = useState(prev?.count ?? 1);
  const [oshiIds, setOshiIds] = useState<string[]>(prev?.oshiIds ?? (data.homeOshiId ? [data.homeOshiId] : []));
  const [img, setImg] = useState<{ uri: string; cutout: boolean; width: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = img?.uri ?? prev?.imageUri;
  const shownCut = img ? img.cutout : (prev?.cutout ?? false);

  const choose = async (camera: boolean) => {
    const uri = camera ? await takePhoto() : await pickPhoto(false);
    if (!uri) return;
    setBusy(true);
    try {
      if (canCutout()) {
        const r = await cutoutSubject(uri);
        setImg({ uri: r.uri, cutout: true, width: r.width });
      } else {
        setImg({ uri, cutout: false, width: 1200 });
      }
    } catch {
      // 切り抜けないときは元の写真をそのまま使う
      setImg({ uri, cutout: false, width: 1200 });
      Alert.alert('切り抜けませんでした', 'グッズが大きく写った写真だと切り抜きやすくなります。今回は写真のまま登録できます。');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!name.trim() || !shown) return;
    setBusy(true);
    try {
      const gid = prev?.id ?? newId();
      let imageUri = prev?.imageUri ?? '';
      if (img) {
        imageUri = await storeGoodsImage(gid, img.uri, img.cutout, img.width);
        if (prev) deleteFileQuietly(prev.imageUri);
      }
      const item: GoodsItem = { id: gid, name: name.trim(), count, imageUri, cutout: shownCut, oshiIds, createdAt: prev?.createdAt ?? new Date().toISOString() };
      update((d) => ({ ...d, goods: prev ? (d.goods ?? []).map((g) => (g.id === gid ? item : g)) : [item, ...(d.goods ?? [])] }));
      router.back();
    } catch {
      Alert.alert('保存できませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    prev &&
    Alert.alert('このグッズを削除しますか？', undefined, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteFileQuietly(prev.imageUri);
          update((d) => ({
            ...d,
            goods: (d.goods ?? []).filter((g) => g.id !== prev.id),
            goodsBoard: (d.goodsBoard ?? []).filter((l) => l.ref !== prev.id),
            // 痛バ・譲の一覧に置いたままにしない
            itabag: d.itabag ? { ...d.itabag, slots: d.itabag.slots.map((x) => (x === prev.id ? null : x)) } : d.itabag,
            trade: d.trade ? { ...d.trade, give: d.trade.give.filter((x) => x.id !== prev.id) } : d.trade,
          }));
          router.back();
        },
      },
    ]);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Card style={{ alignItems: 'center', justifyContent: 'center', minHeight: 260, backgroundColor: '#F4EEF5' }}>
        {busy ? <ActivityIndicator size="large" /> : shown ? <CutoutSticker uri={shown} size={220} outline={shownCut ? 4 : 0} /> : <Text style={{ fontSize: 60 }}>📸</Text>}
        {!shown && !busy ? <Text style={[s.sub, { textAlign: 'center' }]}>撮るだけで背景を消して{'\n'}ステッカーにします</Text> : null}
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title="📷 撮影" onPress={() => choose(true)} disabled={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="🖼️ 写真から" kind="secondary" onPress={() => choose(false)} disabled={busy} />
        </View>
      </View>

      <Field label="グッズの名前" value={name} onChangeText={setName} placeholder="例：アクスタ 2026夏" maxLength={30} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PRESETS.map((p) => (
          <Chip key={p} label={p} selected={name === p} onPress={() => setName(p)} />
        ))}
      </View>

      <Label>個数</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Step label="−" onPress={() => setCount((c) => Math.max(1, c - 1))} />
        <Text style={{ fontSize: 28, fontWeight: '800', color: T.text, minWidth: 48, textAlign: 'center' }}>{count}</Text>
        <Step label="＋" onPress={() => setCount((c) => Math.min(999, c + 1))} />
      </View>

      {data.oshis.length ? (
        <>
          <Label>どの推しのグッズ？</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.oshis.map((o) => (
              <Chip key={o.id} label={o.name} selected={oshiIds.includes(o.id)} onPress={() => setOshiIds((ids) => (ids.includes(o.id) ? ids.filter((x) => x !== o.id) : [...ids, o.id]))} />
            ))}
          </View>
        </>
      ) : null}

      <Button title="保存" onPress={save} disabled={busy || !name.trim() || !shown} />
      {prev ? <Button title="削除" kind="danger" onPress={remove} /> : null}
    </ScrollView>
  );
}

function Step({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label === '＋' ? '増やす' : '減らす'} onPress={onPress} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: T.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 24, color: T.accent, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
