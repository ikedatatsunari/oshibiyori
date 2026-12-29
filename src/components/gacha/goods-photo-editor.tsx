// 推しグッズ1つの写真を選ぶ画面。取り込んだ写真から選び、グッズの上で位置と大きさを合わせる。
// 決めるまではこの画面の中だけで見せ、「この写真にする」で全部の画面（図鑑・祭壇・痛バ・マイホーム）に出る
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GOODS_ASSETS } from '@/components/goods3d-assets';
import type { GachaItem } from '@/lib/gacha/catalog';
import { fitGoods, goodsArtId, photoSlot } from '@/lib/goods3d';
import { addPhotos, FIRST_CROP, GOODS_PHOTO_MAX, moveCrop, ownPhoto, photoCounts, photoRoom, unusedPhotos, zoomCrop, ZOOM_MAX, type Crop, type GoodsPhoto, type PhotoUse } from '@/lib/goods-photo';
import { choosePhoto, deletePhotos } from '@/lib/goods-photo-ops';
import { deleteFileQuietly, pickPhotos, storeGoodsPhoto, sweepGoodsPhotos } from '@/lib/photos';
import { newGachaState } from '@/lib/gacha/engine';
import { prizesOf } from '@/lib/room-decor';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { trail } from '@/lib/trail';
import type { AppData, Oshi } from '@/lib/types';

import { GoodsArt } from './goods-art';
import { GachaItemView, OshiPhoto } from './items';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const FONT = 1.3;
const COLS = 4;
const GAP = 8;

/** 「写真を変える」のボタン（グッズの拡大表示の下） */
export function PhotoButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={({ pressed }) => ({ minHeight: 34, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 18, borderWidth: 1, borderColor: '#BFE3FF', backgroundColor: '#FFFFFF14', opacity: pressed ? 0.7 : 1 })}>
      <Text maxFontSizeMultiplier={1.15} style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>写真を変える</Text>
    </Pressable>
  );
}

export function GoodsPhotoEditor({ item, oshi, onClose }: { item: GachaItem; oshi: Oshi; onClose: () => void }) {
  const { data, ready, loadProblem, update, saveNow } = useStore();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const g = data.gacha;
  const photos = g?.photos ?? [];
  const [draft, setDraft] = useState<PhotoUse | null>(() => {
    const now = ownPhoto(g, oshi.id, item.id);
    return now ? { ...now.crop, id: now.photo.id } : null;
  });
  const [tidy, setTidy] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const photo = draft ? photos.find((p) => p.id === draft.id) : undefined;
  const live = data.oshis.map((o) => o.id);
  const counts = photoCounts(g, live);
  const unused = unusedPhotos(g, live);

  // 記録に載っていない写真のファイルを片付ける（データを読めなかったときは、消さない）
  const sweep = useRef(ready && !loadProblem ? photos : null);
  useEffect(() => {
    if (sweep.current) sweepGoodsPhotos(sweep.current);
  }, []);

  /** 変更を書き終えてから、いらなくなったファイルを消す */
  const apply = (fn: (d: AppData) => { data: AppData; files: string[] }) => {
    let files: string[] = [];
    update((d) => {
      const r = fn(d);
      files = r.files;
      return r.data;
    });
    if (files.length) saveNow().then(() => setTimeout(() => files.forEach(deleteFileQuietly), 3000)).catch(() => {});
  };

  /* 見本：グッズの絵の中の、写真が入る枠の大きさ */
  const pw = width - 40;
  const ph = Math.min(height * 0.38, pw * 1.15);
  const art = goodsArtId(item);
  const { unit } = fitGoods(GOODS_ASSETS[art].box, pw, ph);
  const slot = photoSlot(art);
  const sw = ('r' in slot ? slot.r * 2 : slot.w) * unit;
  const sh = ('r' in slot ? slot.r * 2 : slot.h) * unit;
  const aspect = photo ? photo.w / photo.h : 1;
  const from = useRef<Crop>(FIRST_CROP);
  const last = useRef({ x: 0, y: 0 });
  const change = (fn: (c: Crop) => Crop) => setDraft((d) => (d ? { ...d, ...fn(d) } : d));
  const pan = usePanGesture({
    runOnJS: true,
    onBegin: () => {
      last.current = { x: 0, y: 0 };
    },
    onUpdate: (e) => {
      const dx = e.translationX - last.current.x;
      const dy = e.translationY - last.current.y;
      last.current = { x: e.translationX, y: e.translationY };
      change((c) => moveCrop(aspect, sw / sh, c, dx / sw, dy / sh));
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      if (draft) from.current = draft;
    },
    onUpdate: (e) => change((c) => zoomCrop(aspect, sw / sh, c, from.current.zoom * e.scale)),
  });
  const gesture = useSimultaneousGestures(pan, pinch);

  const pick = (p: GoodsPhoto) => {
    Haptics.selectionAsync().catch(() => {});
    if (draft?.id !== p.id) setDraft({ id: p.id, ...FIRST_CROP });
  };
  const save = () => {
    trail('グッズの写真を決めた');
    apply((d) => choosePhoto(d, oshi.id, item.id, draft));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose();
  };
  const removeUnused = () =>
    Alert.alert(`使っていない写真${unused.length}枚を消しますか？`, 'アプリに取り込んだ分だけが消えます。iPhoneの写真アプリの写真は、そのまま残ります。', [
      { text: 'やめる', style: 'cancel' },
      {
        text: '消す',
        style: 'destructive',
        onPress: () => {
          if (draft && unused.some((p) => p.id === draft.id)) setDraft(null);
          apply((d) => deletePhotos(d, unused.map((p) => p.id)));
        },
      },
    ]);
  const removeOne = (p: GoodsPhoto) => {
    const n = counts[p.id] ?? 0;
    Alert.alert('この写真を消しますか？', `${n ? `${n}個のグッズで使っています。消すと、そのグッズは推しの写真に戻ります。\n` : ''}iPhoneの写真アプリの写真は、そのまま残ります。`, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '消す',
        style: 'destructive',
        onPress: () => {
          if (draft?.id === p.id) setDraft(null);
          apply((d) => deletePhotos(d, [p.id]));
        },
      },
    ]);
  };
  const add = async () => {
    const room = photoRoom(g);
    if (!room) {
      Alert.alert(`写真は${GOODS_PHOTO_MAX}枚まで取り込めます`, unused.length ? `使っていない写真が${unused.length}枚あります。消すと、新しい写真を取り込めます。` : 'すべての写真をグッズに使っています。いらない写真を消すと、新しい写真を取り込めます。', [
        { text: '閉じる', style: 'cancel' },
        unused.length ? { text: `使っていない写真を消す`, onPress: removeUnused } : { text: '写真を選んで消す', onPress: () => setTidy(true) },
      ]);
      return;
    }
    try {
      const uris = await pickPhotos(room);
      if (!uris.length) return;
      trail('グッズの写真を取り込む');
      const made: GoodsPhoto[] = [];
      // 1枚ずつ小さくする（まとめて開くとメモリが足りなくなるため）
      for (const [i, uri] of uris.entries()) {
        setBusy(uris.length > 1 ? `写真を取り込んでいます ${i + 1}/${uris.length}` : '写真を取り込んでいます');
        const p = await storeGoodsPhoto(uri);
        if (p) made.push(p);
      }
      apply((d) => {
        const r = addPhotos(d.gacha ?? newGachaState(), made);
        return { data: { ...d, gacha: r.gacha }, files: r.rest.flatMap((p) => [p.uri, p.small]) };
      });
      setTidy(false);
      if (made[0]) setDraft({ id: made[0].id, ...FIRST_CROP });
      if (made.length < uris.length) Alert.alert(`${uris.length - made.length}枚は読み込めませんでした`, '別の写真を選んでください。');
    } catch {
      Alert.alert('写真を取り込めませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(null);
    }
  };

  const tile = Math.floor((width - 32 - GAP * (COLS - 1)) / COLS);
  const box = (on: boolean) => ({ width: tile, height: tile, borderRadius: 12, overflow: 'hidden', borderWidth: 3, borderColor: on ? T.accent : '#FFFFFF26', backgroundColor: '#FFFFFF14' }) as const;

  return (
    <View style={[fill, { backgroundColor: '#0A1633', paddingTop: insets.top }]} accessibilityViewIsModal>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text maxFontSizeMultiplier={FONT} style={{ color: '#FFF', fontWeight: '900', fontSize: 17 }}>写真を変える</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={FONT} style={{ color: '#BFE3FF', fontWeight: '700', fontSize: 12 }}>{`${oshi.name}・${item.name}`}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={{ paddingVertical: 8 }}>
          <Text maxFontSizeMultiplier={FONT} style={{ color: '#BFE3FF', fontWeight: '800' }}>やめる</Text>
        </Pressable>
      </View>

      <GestureDetector gesture={gesture}>
        <View collapsable={false} accessible accessibilityLabel={`${item.name}の見本`} style={{ height: ph + 12, alignItems: 'center', justifyContent: 'center' }}>
          <GoodsArt item={item} oshi={oshi} own={draft && photo ? { photo, crop: draft } : null} w={pw} h={ph} shadow />
        </View>
      </GestureDetector>
      <View style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 16 }}>
        {draft ? (
          <>
            <Step label="−" a11y="写真を小さくする" off={draft.zoom <= 1} onPress={() => change((c) => zoomCrop(aspect, sw / sh, c, c.zoom - 0.2))} />
            <Text maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, color: '#FFFFFFCC', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>なぞると位置、2本指で大きさ</Text>
            <Step label="＋" a11y="写真を大きくする" off={draft.zoom >= ZOOM_MAX} onPress={() => change((c) => zoomCrop(aspect, sw / sh, c, c.zoom + 0.2))} />
          </>
        ) : (
          <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFFFFFCC', fontSize: 12, fontWeight: '700' }}>いまは推しの写真です。下から選ぶと替わります</Text>
        )}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8, gap: 10 }}>
        <Text maxFontSizeMultiplier={FONT} style={{ flex: 1, color: '#FFF', fontWeight: '800', fontSize: 13 }}>
          取り込んだ写真　<Text style={{ color: photoRoom(g) ? '#BFE3FF' : '#FFD36B' }}>{photos.length}/{GOODS_PHOTO_MAX}枚</Text>
        </Text>
        {photos.length ? (
          <Pressable accessibilityRole="button" onPress={() => setTidy((v) => !v)} hitSlop={10}>
            <Text maxFontSizeMultiplier={FONT} style={{ color: '#BFE3FF', fontWeight: '800', fontSize: 13 }}>{tidy ? '選ぶにもどる' : '整理する'}</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>
        {tidy ? (
          <View style={{ gap: 8 }}>
            <Text maxFontSizeMultiplier={FONT} style={{ color: '#FFFFFFCC', fontSize: 12, lineHeight: 18 }}>消したい写真をタップしてください。</Text>
            {unused.length ? (
              <Pressable accessibilityRole="button" onPress={removeUnused} style={{ alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: '#FFFFFF55', paddingHorizontal: 14, paddingVertical: 8 }}>
                <Text maxFontSizeMultiplier={FONT} style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>使っていない写真をまとめて消す（{unused.length}枚）</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
          {tidy ? null : (
            <>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: !draft }} accessibilityLabel="元の写真（推しの写真）に戻す" onPress={() => setDraft(null)} style={box(!draft)}>
                <OshiPhoto oshi={oshi} top size={tile} />
                <Tag text="元の写真" />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="写真を取り込む" disabled={!!busy} onPress={add} style={[box(false), { alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed', borderColor: '#BFE3FF99' }]}>
                <Text allowFontScaling={false} style={{ color: '#BFE3FF', fontSize: 26, fontWeight: '800', marginTop: -4 }}>＋</Text>
                <Text allowFontScaling={false} style={{ color: '#BFE3FF', fontSize: 10, fontWeight: '800' }}>取り込む</Text>
              </Pressable>
            </>
          )}
          {photos.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: !tidy && draft?.id === p.id }}
              accessibilityLabel={`写真${i + 1}${counts[p.id] ? `、${counts[p.id]}個のグッズで使用中` : ''}${tidy ? 'を消す' : ''}`}
              onPress={() => (tidy ? removeOne(p) : pick(p))}
              style={box(!tidy && draft?.id === p.id)}>
              <Image source={{ uri: p.small }} style={fill} contentFit="cover" contentPosition="top center" recyclingKey={p.id} />
              {counts[p.id] ? <Tag text={`${counts[p.id]}個で使用中`} /> : null}
              {tidy ? (
                <View style={{ position: 'absolute', right: 3, top: 3, width: 22, height: 22, borderRadius: 11, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center' }}>
                  <Text allowFontScaling={false} style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>×</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 10 }}>
        <Pressable accessibilityRole="button" disabled={!!busy} onPress={save} style={({ pressed }) => ({ borderRadius: 999, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: T.accent, opacity: pressed ? 0.7 : 1 })}>
          <Text maxFontSizeMultiplier={FONT} style={{ color: '#FFF', fontWeight: '900', fontSize: 15 }}>{draft ? 'この写真にする' : '元の写真にする'}</Text>
        </Pressable>
      </View>
      {busy ? (
        <View style={[fill, { backgroundColor: '#020815CC', alignItems: 'center', justifyContent: 'center', gap: 14 }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color="#FFF" size="large" />
          <Text style={{ color: '#FFF', fontWeight: '800' }}>{busy}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Tag({ text }: { text: string }) {
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#000A', paddingVertical: 2 }}>
      <Text allowFontScaling={false} numberOfLines={1} style={{ color: '#FFF', fontSize: 9, fontWeight: '800', textAlign: 'center' }}>{text}</Text>
    </View>
  );
}

function Step({ label, a11y, off, onPress }: { label: string; a11y: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress} hitSlop={6} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF1F', alignItems: 'center', justifyContent: 'center', opacity: off ? 0.35 : 1 }}>
      <Text allowFontScaling={false} style={{ color: '#FFF', fontSize: 20, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** 持っているグッズの一覧から、写真を変えるグッズを選ぶ（祭壇・痛バの画面から開く） */
export function GoodsPhotoList({ oshi, only, onClose }: { oshi: Oshi; /** 痛バから開いたときは缶バッジだけ */ only?: GachaItem['type']; onClose: () => void }) {
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const [item, setItem] = useState<GachaItem | null>(null);
  const items = prizesOf(data.gacha ?? newGachaState(), oshi.id).filter((i) => i.type !== 'deco' && (!only || i.type === only));
  const w = Math.floor((width - 32 - GAP * 3) / 4);
  return (
    <Modal visible animationType="slide" onRequestClose={() => (item ? setItem(null) : onClose())}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#0A1633' }}>
        <ListHead title={`${oshi.name}の${only === 'badge' ? '缶バッジ' : 'グッズ'}`} onClose={onClose} />
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
          <Text maxFontSizeMultiplier={FONT} style={{ color: '#BFE3FF', fontSize: 12, lineHeight: 18 }}>
            {items.length ? '写真を変えたいグッズをタップしてください。' : 'この推しで当てたグッズが、まだありません。ガチャで当てると、写真を変えられます。'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
            {items.map((it) => (
              <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={`${it.name}の写真を変える`} onPress={() => setItem(it)}>
                <GachaItemView item={it} oshi={oshi} w={w} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
        {item ? <GoodsPhotoEditor key={item.id} item={item} oshi={oshi} onClose={() => setItem(null)} /> : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

function ListHead({ title, onClose }: { title: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 6 }}>
      <Text numberOfLines={1} maxFontSizeMultiplier={FONT} style={{ flex: 1, color: '#FFF', fontWeight: '900', fontSize: 18 }}>{title}</Text>
      <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
        <Text maxFontSizeMultiplier={FONT} style={{ color: '#BFE3FF', fontWeight: '800' }}>とじる</Text>
      </Pressable>
    </View>
  );
}
