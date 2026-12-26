import * as MediaLibrary from 'expo-media-library';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DecoCanvas } from '@/components/deco-canvas';
import { DecoEditor } from '@/components/deco-editor';
import { CutoutSticker } from '@/components/decor';
import { Button, Chip, s } from '@/components/ui';
import { goodsFullNote, goodsLeft } from '@/lib/goods';
import { ownedItemIds } from '@/lib/items';
import { FREE_GOODS } from '@/lib/plus';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { GoodsItem, Layer } from '@/lib/types';

const ASPECT = 0.75;

/** ボードの背景（ドット柄のパステル） */
function BoardBg({ w, h }: { w: number; h: number }) {
  const dots = [];
  for (let y = 12; y < h; y += 28) for (let x = (y / 28) % 2 ? 26 : 12; x < w; x += 28) dots.push(<View key={`${x}-${y}`} style={{ position: 'absolute', left: x, top: y, width: 4, height: 4, borderRadius: 2, backgroundColor: '#ffffff99' }} />);
  return (
    <LinearGradient colors={['#FFD6E8', '#E9D9FF', '#D6EEFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', width: w, height: h }}>
      {dots}
    </LinearGradient>
  );
}

/** まだボードに無いグッズを格子状に並べて追加する */
function autoLayout(goods: GoodsItem[], cur: Layer[]): Layer[] {
  const placed = new Set(cur.map((l) => l.ref));
  const add = goods.filter((g) => !placed.has(g.id));
  const all = [...cur];
  add.forEach((g, i) => {
    const n = cur.length + i;
    all.push({ key: newId() + i, kind: 'goods', ref: g.id, x: 0.2 + (n % 3) * 0.3, y: 0.16 + (Math.floor(n / 3) % 5) * 0.2, s: 0.95, r: ((n * 37) % 15) - 7 });
  });
  return all;
}

export default function GoodsScreen() {
  const { data, update } = useStore();
  const { width } = useWindowDimensions();
  // 上限の案内から「登録したグッズを見る」で来たときは、削除しやすいように一覧を開く
  const mode = useLocalSearchParams<{ view?: string }>().view === 'list' ? 'list' : 'board';
  const setMode = (view: 'board' | 'list') => router.setParams({ view });
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<string | undefined>();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const goods = data.goods ?? [];
  const board = autoLayout(goods, (data.goodsBoard ?? []).filter((l) => l.kind !== 'goods' || goods.some((g) => g.id === l.ref)));
  const setBoard = (l: Layer[]) => update((d) => ({ ...d, goodsBoard: l }));
  const left = goodsLeft(data);
  const total = goods.reduce((n, g) => n + g.count, 0);
  const w = width - 32;
  const h = w / ASPECT;
  const shownList = filter ? goods.filter((g) => g.oshiIds.includes(filter)) : goods;

  const saveImage = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', 'Xやインスタでグッズ自慢に使えます。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    }
  };

  const header = (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => (editing ? setEditing(false) : router.push('/goods/edit'))}>
            <Text style={{ color: T.accent, fontWeight: '800' }}>{editing ? '完了' : '＋ 追加'}</Text>
          </Pressable>
        ),
      }}
    />
  );

  if (editing) {
    return (
      <View style={s.screen}>
        {header}
        <DecoEditor
          layers={board}
          onChange={setBoard}
          oshis={data.oshis}
          owned={ownedItemIds(data)}
          goods={goods}
          aspect={ASPECT}
          tabs={['goods', 'oshi', 'sticker']}
          canvasRef={ref}
          background={(cw, ch) => <BoardBg w={cw} h={ch} />}
        />
      </View>
    );
  }

  return (
    <View style={s.screen}>
      {header}
      <FlatList
        data={mode === 'list' ? shownList : []}
        keyExtractor={(g) => g.id}
        numColumns={3}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 60 }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <Text style={{ fontSize: 34, fontWeight: '900', color: T.accent }}>{total}</Text>
              <Text style={{ color: T.sub, marginBottom: 6 }}>点・{goods.length}種類</Text>
            </View>
            {goods.length && left !== Infinity ? (
              <Text style={[s.sub, { fontSize: 12 }]}>
                {left > 0 ? `あと${left}個登録できます（無料版は${FREE_GOODS}個まで）` : `グッズの登録は無料で${FREE_GOODS}個までです。${goodsFullNote(goods.length)}`}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="🧸 ボード" selected={mode === 'board'} onPress={() => setMode('board')} />
              <Chip label="📋 一覧" selected={mode === 'list'} onPress={() => setMode('list')} />
            </View>
            {goods.length ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Pressable accessibilityRole="button" onPress={() => router.push('/goods/itabag')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.card, borderRadius: 16, padding: 12 }}>
                  <Text style={{ fontSize: 22 }}>👜</Text>
                  <Text style={{ fontWeight: '800', color: T.text, fontSize: 13 }}>痛バ配置</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => router.push('/goods/trade')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: T.card, borderRadius: 16, padding: 12 }}>
                  <Text style={{ fontSize: 22 }}>🔁</Text>
                  <Text style={{ fontWeight: '800', color: T.text, fontSize: 13 }}>求・譲画像</Text>
                </Pressable>
              </View>
            ) : null}
            {goods.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
                <Text style={{ fontSize: 64 }}>🛍️</Text>
                <Text style={[s.sub, { textAlign: 'center' }]}>グッズを撮ると背景が消えてステッカーに。{'\n'}並べて飾って、画像で保存できます。</Text>
                <Button title="📷 最初のグッズを撮る" onPress={() => router.push('/goods/edit')} />
              </View>
            ) : mode === 'board' ? (
              <View style={{ gap: 12 }}>
                <View ref={ref} collapsable={false} style={{ width: w, height: h, borderRadius: 24, overflow: 'hidden' }}>
                  <DecoCanvas width={w} height={h} layers={board} oshis={data.oshis} background={<BoardBg w={w} h={h} />} />
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Button title="✨ 飾る" onPress={() => setEditing(true)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button title="💾 画像で保存" kind="secondary" onPress={saveImage} />
                  </View>
                </View>
              </View>
            ) : data.oshis.length > 1 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="すべて" selected={!filter} onPress={() => setFilter(undefined)} />
                {data.oshis.map((o) => (
                  <Chip key={o.id} label={o.name} selected={filter === o.id} onPress={() => setFilter(o.id)} />
                ))}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: g }) => {
          const size = (w - 20) / 3;
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={`${g.name} ${g.count}個`} onPress={() => router.push({ pathname: '/goods/edit', params: { id: g.id } })} style={{ width: size, alignItems: 'center', gap: 4, backgroundColor: T.card, borderRadius: 18, paddingVertical: 10 }}>
              <CutoutSticker uri={g.imageUri} size={size - 24} outline={g.cutout ? 3 : 0} />
              <Text numberOfLines={1} style={{ fontWeight: '700', color: T.text, fontSize: 12 }}>
                {g.name}
              </Text>
              <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 }}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>×{g.count}</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
