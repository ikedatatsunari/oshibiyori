import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { CutoutSticker } from '@/components/decor';
import { Button, Card, Chip, Field, Label, s } from '@/components/ui';
import { goodsFullNote, goodsFullTitle, goodsLeft, goodsLimit, goodsLimitLabel, saveGoods } from '@/lib/goods';
import { confirmDeleteGoods } from '@/lib/goods-delete';
import { deleteFileQuietly, pickPhoto, storeGoodsImage, takePhoto } from '@/lib/photos';
import { PLUS_GOODS, PLUS_ON_SALE } from '@/lib/plus';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { GoodsItem } from '@/lib/types';
import { canCutout, cutoutSubject } from '../../../modules/subject-cutout';

const PRESETS = ['アクスタ', '缶バッジ', 'ぬい', 'ブロマイド', 'チェキ', 'アクキー', 'タオル', 'うちわ', 'CD', 'ペンライト'];

export default function GoodsEdit() {
  const { ready } = useStore();
  // 保存データを読み終える前には上限を判定しない
  return ready ? <GoodsEditGate /> : null;
}

function GoodsEditGate() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data } = useStore();
  // 開いたときに一度だけ判定する（10個目を保存した直後や、削除した直後に、画面が切り替わって見えないように）
  const [blocked] = useState(() => !data.goods?.some((g) => g.id === id) && goodsLeft(data) === 0);
  return blocked ? <GoodsLimitNotice /> : <GoodsEditForm />;
}

/** グッズの上限に達したときの案内（登録済みのグッズはそのまま。追加だけ止める） */
function GoodsLimitNotice() {
  const { data } = useStore();
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { alignItems: 'stretch', paddingTop: 32, gap: 16 }]}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 56 }}>🛍️</Text>
        <Text style={{ fontSize: 20, fontWeight: '900', color: T.text, textAlign: 'center' }}>{data.plus ? `グッズの登録は${PLUS_GOODS}個まで` : `グッズの登録は無料で${goodsLimit(data)}個まで`}</Text>
        <Text style={[s.sub, { textAlign: 'center', lineHeight: 20 }]}>
          {goodsFullNote(data.goods?.length ?? 0, goodsLimit(data))}
        </Text>
      </View>
      <Card style={{ gap: 6 }}>
        <Text style={{ color: T.text, fontSize: 13 }}>・登録済みのグッズは、そのまま見たり、直したり、飾ったりできます</Text>
        <Text style={{ color: T.text, fontSize: 13 }}>・同じグッズは「個数」を増やしても1個と数えます</Text>
        <Text style={{ color: T.text, fontSize: 13 }}>・ガチャで当てたグッズは数に入りません</Text>
        {PLUS_ON_SALE && !data.plus ? <Text style={{ color: T.text, fontSize: 13 }}>・推し日和 Plus なら、グッズを{PLUS_GOODS}個まで登録できます</Text> : null}
      </Card>
      <Button title="登録したグッズを見る" onPress={() => router.dismissTo({ pathname: '/goods', params: { view: 'list' } })} />
      {PLUS_ON_SALE && !data.plus ? <Button title="Plus を見る" kind="secondary" onPress={() => router.replace('/plus')} /> : null}
      <Button title="もどる" kind="secondary" onPress={() => router.back()} />
    </ScrollView>
  );
}

function GoodsEditForm() {
  const { id, preset } = useLocalSearchParams<{ id?: string; preset?: string }>();
  const { data, update } = useStore();
  // 開いたときのグッズ。削除して閉じるまでの間に、追加の画面に変わって見えないように持っておく
  const [prev] = useState(() => data.goods?.find((g) => g.id === id));
  const [name, setName] = useState(prev?.name ?? preset ?? '');
  const [count, setCount] = useState(prev?.count ?? 1);
  const [oshiIds, setOshiIds] = useState<string[]>(prev?.oshiIds ?? (data.homeOshiId ? [data.homeOshiId] : []));
  const [img, setImg] = useState<{ uri: string; cutout: boolean; width: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const left = goodsLeft(data);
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
      let saved = false;
      update((d) => {
        const next = saveGoods(d, item);
        saved = next !== d;
        return next;
      });
      if (!saved) {
        // 入力している間に Plus が終わったなど。入力はこの画面に残す
        deleteFileQuietly(imageUri);
        Alert.alert('グッズを追加できませんでした', `${goodsFullTitle(data)}。${goodsFullNote(data.goods?.length ?? 0, goodsLimit(data))}`);
        return;
      }
      router.back();
    } catch {
      Alert.alert('保存できませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const remove = () => prev && confirmDeleteGoods(prev, update, () => router.back());

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {prev ? (
        <Stack.Screen
          options={{
            title: 'グッズを編集',
            headerRight: () => (
              <Pressable accessibilityRole="button" hitSlop={12} onPress={remove} disabled={busy}>
                <Text style={{ color: T.danger, fontWeight: '800' }}>削除</Text>
              </Pressable>
            ),
          }}
        />
      ) : null}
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

      {!prev ? <Text style={[s.sub, { textAlign: 'center' }]}>あと{left}個登録できます（{goodsLimitLabel(data)}）</Text> : null}
      <Button title="保存" onPress={save} disabled={busy || !name.trim() || !shown} />
      {prev ? <Button title="このグッズを削除" kind="danger" onPress={remove} disabled={busy} /> : null}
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
