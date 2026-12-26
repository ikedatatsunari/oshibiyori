import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { newGachaState } from '@/lib/gacha/engine';
import { itemById, ITEMS, ownedItemIds } from '@/lib/items';
import { autoPlan, emptySlots, isPlaced, oshisWithPrizes, prizeOfArt, prizesOf, putAt, redrawTries, stepSlot } from '@/lib/room-decor';
import { applyRoomTheme, FLOORS, SLOTS, WALLS } from '@/lib/room3d';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { AppData, Oshi, Room3D, SlotItem } from '@/lib/types';

import { CutoutSticker, FramedPhoto } from './decor';
import { DecoTile } from './gacha/deco-art';
import { useGachaFonts, useGachaPick } from './gacha/hooks';
import { OshiChips } from './gacha/oshi-chips';
import { artKeyOf } from './gacha/prize-art';
import { PlacedMark, PrizeTile, TILE_FONT_MAX, tileWidth } from './gacha/prize-tile';

export type EditorTab = 'prize' | 'oshi' | 'goods' | 'item' | 'look';
const TABS: { id: EditorTab; label: string }[] = [
  { id: 'prize', label: 'ガチャ景品' },
  { id: 'oshi', label: '推し' },
  { id: 'goods', label: 'グッズ' },
  { id: 'item', label: 'アイテム' },
  { id: 'look', label: '壁・床' },
];
/** 「おまかせ」1回で飾る数 */
const AUTO_MAX = 6;
const GAP = 8;

/** はじめに開く棚：景品があれば景品、なければ推し */
export function firstTab(data: AppData, oshiId: string): EditorTab {
  return prizesOf(data.gacha ?? newGachaState(), oshiId).length ? 'prize' : 'oshi';
}

/**
 * 模様替えの下半分。上の部屋で場所を選び、ここで飾る物をタップするとすぐ置ける。
 * change は「いまの部屋 → 新しい部屋」の関数で渡す（画像にする間に別の物を置いても消えない）
 */
export function Room3DEditor({
  room,
  change,
  make,
  selected,
  onSelect,
  tab,
  onTab,
  bottom,
}: {
  room: Room3D;
  /** keep: 元に戻すときの1回分に、前の変更とまとめる */
  change: (fn: (r: Room3D) => Room3D, keep?: boolean) => void;
  /** 景品を画像にする（usePrizeArt） */
  make: (item: GachaItem, oshi?: Oshi) => Promise<string | null>;
  selected: string;
  onSelect: (id: string) => void;
  tab: EditorTab;
  onTab: (t: EditorTab) => void;
  /** ホームバーのぶんの余白 */
  bottom: number;
}) {
  const { data } = useStore();
  useGachaFonts();
  const { width } = useWindowDimensions();
  const [gachaPick] = useGachaPick();
  // 部屋で見る推しは、ガチャで引く推しの選択とは別に持つ（飾っている間に引く推しが変わらないように）
  const [oshiPick, setOshiPick] = useState<string | undefined>(undefined);
  const g = data.gacha ?? newGachaState();
  const oshis = data.oshis;
  const goods = data.goods ?? [];
  const ownedIds = new Set(ownedItemIds(data));
  const prizeOshi = oshis.find((o) => o.id === oshiPick) ?? gachaPick;
  const oshiId = prizeOshi?.id ?? 'ryusei';
  const prizes = prizesOf(g, oshiId);
  const [busy, setBusy] = useState<string[]>([]);
  const [auto, setAuto] = useState<{ n: number; of: number } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // 絵の描き方や推しの写真が変わっていたら、部屋に飾ってある景品も新しい絵にする（開いたときに1回）
  const refreshed = useRef(false);
  useEffect(() => {
    if (refreshed.current) return;
    refreshed.current = true;
    for (const uri of new Set(Object.values(room.slots).flatMap((v) => (v?.kind === 'gacha' ? [v.ref] : [])))) {
      const from = prizeOfArt(data.gacha?.art, uri);
      const item = gachaItemById(from?.itemId);
      const oshi = oshis.find((o) => o.id === from?.oshiId);
      // 入れ替えた推しの絵への作り直しは、マイホーム（RedrawPrizes）が回数を数えて行う
      if (from && redrawTries(from.key) === undefined && item && oshi && artKeyOf(data, item, oshi) !== from.key) make(item, oshi);
    }
  }, [room, data, oshis, make]);

  const cur = room.slots[selected];
  const slot = SLOTS.find((s) => s.id === selected) ?? SLOTS[0];
  const empties = emptySlots(room).length;

  const put = (it: SlotItem | undefined) => {
    Haptics.selectionAsync().catch(() => {});
    change((r) => putAt(r, selected, it));
  };
  const same = (it: SlotItem) => cur?.kind === it.kind && cur.ref === it.ref;

  const artOf = (it: GachaItem) => g.art?.[artKeyOf(data, it, prizeOshi)];
  const putPrize = async (it: GachaItem) => {
    const have = artOf(it);
    if (have) return put({ kind: 'gacha', ref: have });
    if (busy.includes(it.id)) return;
    const at = selected;
    setBusy((b) => [...b, it.id]);
    const uri = await make(it, prizeOshi);
    if (!live.current) return;
    setBusy((b) => b.filter((x) => x !== it.id));
    if (!uri) return Alert.alert('飾れませんでした', 'もう一度お試しください。');
    Haptics.selectionAsync().catch(() => {});
    change((r) => putAt(r, at, { kind: 'gacha', ref: uri }));
  };
  // memo したマスに、いつも同じ関数を渡す
  const putRef = useRef(putPrize);
  useEffect(() => {
    putRef.current = putPrize;
  });
  const onPrize = useCallback((it: GachaItem) => void putRef.current(it), []);

  const placedPrize = (it: GachaItem) => {
    const a = artOf(it);
    return !!a && isPlaced(room, { kind: 'gacha', ref: a });
  };
  const rest = prizes.filter((it) => !placedPrize(it));

  const autoFill = async () => {
    const plan = autoPlan(room, rest, AUTO_MAX);
    if (!plan.length || auto) return;
    let done = 0;
    setAuto({ n: 0, of: plan.length });
    for (const p of plan) {
      const uri = await make(p.item, prizeOshi);
      if (!live.current) return;
      if (uri) {
        const first = done === 0;
        // 写している間に自分で物を置いた場所は、そのままにする
        change((r) => (r.slots[p.slotId] ? r : putAt(r, p.slotId, { kind: 'gacha', ref: uri })), !first);
        done++;
        setAuto({ n: done, of: plan.length });
      }
    }
    setAuto(null);
    if (done) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Alert.alert('飾れませんでした', 'もう一度お試しください。');
  };

  const inner = width - 32;
  const tw = tileWidth(inner, GAP, 78);

  const nameOf = (it: SlotItem): string => {
    if (it.kind === 'goods') return goods.find((x) => x.id === it.ref)?.name ?? 'グッズ';
    if (it.kind === 'item') return `${itemById(it.ref)?.name ?? 'アイテム'}${ownedIds.has(it.ref) ? '' : '（見本。外したあとはガチャで）'}`;
    if (it.kind === 'gacha') return gachaItemById(prizeOfArt(g.art, it.ref)?.itemId)?.name ?? 'ガチャ景品';
    const o = oshis.find((x) => x.id === it.ref);
    return `${o?.name ?? '推し'}の${it.kind === 'cutout' ? '切り抜き' : '写真'}`;
  };

  const tile = (key: string, it: SlotItem, label: string, icon: ReactNode, spoken = label) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: same(it) }}
      accessibilityLabel={`${spoken}を飾る${isPlaced(room, it) ? '、飾っています' : ''}`}
      onPress={() => put(it)}
      style={({ pressed }) => ({ width: tw, gap: 3, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <View style={{ width: tw, height: tw, borderRadius: 14, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2.5, borderColor: same(it) ? T.accent : T.line }}>
        {icon}
        {isPlaced(room, it) ? <PlacedMark /> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={TILE_FONT_MAX} style={{ fontSize: 11, fontWeight: '600', color: T.text, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
  const pic = tw - 18;

  let body: ReactNode;
  if (tab === 'prize') {
    body = prizes.length ? (
      prizes.map((it) => {
        const a = artOf(it);
        return <PrizeTile key={it.id} item={it} oshi={prizeOshi} w={tw} selected={!!a && same({ kind: 'gacha', ref: a })} placed={placedPrize(it)} busy={busy.includes(it.id)} onPress={onPrize} />;
      })
    ) : (
      <Empty text={`${prizeOshi?.name ?? '推し'}の景品はまだありません。ガチャで当てると、ここから飾れます。`} button="ガチャを見る" onPress={() => router.push('/gacha')} />
    );
  } else if (tab === 'oshi') {
    const list = oshis.flatMap((o: Oshi) => [
      ...(o.cutoutUri ? [tile(`c-${o.id}`, { kind: 'cutout', ref: o.id }, o.name, <CutoutSticker uri={o.cutoutUri} size={pic} outline={2} shadow={false} />, `${o.name}の切り抜き`)] : []),
      ...(o.photoUri ? [tile(`o-${o.id}`, { kind: 'oshi', ref: o.id }, o.name, <FramedPhoto oshi={o} size={pic - 4} frameId={o.decor?.frame} round={false} />, `${o.name}の写真`)] : []),
    ]);
    body = list.length ? list : <Empty text="推しに写真を付けると、ここから飾れます。" />;
  } else if (tab === 'goods') {
    body = goods.length ? (
      goods.map((x) => tile(`g-${x.id}`, { kind: 'goods', ref: x.id }, x.name, <CutoutSticker uri={x.imageUri} size={pic} outline={x.cutout ? 2 : 0} shadow={false} />))
    ) : (
      <Empty text="手持ちのグッズを写真に撮ると、部屋に飾れます。" button="グッズを追加" onPress={() => router.push('/goods/edit')} />
    );
  } else {
    const owned = ownedItemIds(data);
    const items = ITEMS.filter((i) => (i.type === 'sticker' || i.type === 'prop') && owned.includes(i.id) && i.img);
    body = items.length ? items.map((i) => tile(`i-${i.id}`, { kind: 'item', ref: i.id }, i.name, <DecoTile item={i} size={pic - 4} />)) : <Empty text="ガチャの「きせかえ」で、飾れるアイテムが増えます。" />;
  }

  const chips = oshisWithPrizes(g, oshis, oshiId);
  const autoOff = !!auto || !rest.length || !empties;

  return (
      <View style={{ flex: 1, backgroundColor: T.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, gap: 8, shadowColor: '#C9608F', shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: -4 } }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 4, flexGrow: 1, justifyContent: 'space-between' }} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onTab(t.id)} hitSlop={{ top: 6, bottom: 4 }} style={{ paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 3, borderBottomColor: on ? T.accent : 'transparent' }}>
                <Text maxFontSizeMultiplier={1.5} style={{ fontSize: 14, fontWeight: on ? '900' : '700', color: on ? T.accent : T.sub }}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {tab === 'look' ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 16, gap: 10 }}>
            <Head>お部屋</Head>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {ITEMS.filter((i) => i.type === 'room' && ownedItemIds(data).includes(i.id)).map((i) => (
                <Pressable key={i.id} accessibilityRole="button" accessibilityState={{ selected: room.theme === i.id }} accessibilityLabel={`お部屋を${i.name}にする`} onPress={() => change((r) => applyRoomTheme(r, i.id))} style={{ alignItems: 'center', gap: 3, width: 80 }}>
                  <View style={{ borderRadius: 12, borderWidth: 3, borderColor: room.theme === i.id ? T.accent : 'transparent', padding: 2 }}>
                    <DecoTile item={i} size={70} />
                  </View>
                  <Text numberOfLines={2} maxFontSizeMultiplier={TILE_FONT_MAX} style={{ textAlign: 'center', fontSize: 11, fontWeight: room.theme === i.id ? '800' : '600', color: room.theme === i.id ? T.accent : T.text }}>
                    {i.name}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: T.sub, fontSize: 11 }}>お部屋はガチャの「きせかえ」で増やせます</Text>
            <Head>壁の色</Head>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {WALLS.map((c) => (
                <Swatch key={c.color} color={c.color} label={c.label} kind="壁" on={room.wall === c.color} onPress={() => change((r) => ({ ...r, wall: c.color, theme: undefined }))} />
              ))}
            </View>
            <Head>床</Head>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {FLOORS.map((f) => (
                <Swatch key={f.id} color={f.color} label={f.label} kind="床" on={room.floor === f.id} onPress={() => change((r) => ({ ...r, floor: f.id, theme: undefined }))} />
              ))}
            </View>
          </ScrollView>
        ) : (
          <>
            {/* いま選んでいる場所。部屋の○をタップしても、左右の矢印でも替えられる */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, backgroundColor: T.accentSoft, borderRadius: 14, paddingHorizontal: 4, minHeight: 46 }}>
              <Arrow label="前の置き場所" text="‹" onPress={() => onSelect(stepSlot(selected, -1))} />
              <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, paddingVertical: 5 }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontSize: 13, fontWeight: '900', color: T.text }}>
                  {slot.label}
                </Text>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontSize: 11, color: T.sub, fontWeight: '600' }}>
                  {cur ? nameOf(cur) : '空いています。下から選んで飾れます'}
                </Text>
              </View>
              {cur ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${slot.label}の${nameOf(cur)}を外す`} onPress={() => put(undefined)} hitSlop={6} style={{ backgroundColor: T.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
                  <Text maxFontSizeMultiplier={1.4} style={{ color: T.accent, fontWeight: '800', fontSize: 12 }}>
                    外す
                  </Text>
                </Pressable>
              ) : null}
              <Arrow label="次の置き場所" text="›" onPress={() => onSelect(stepSlot(selected, 1))} />
            </View>
            {tab === 'prize' && prizes.length + chips.length > 1 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8 }}>
                <View style={{ flex: 1 }}>
                  {chips.length > 1 ? (
                    <OshiChips light oshis={chips} value={oshiId} onChange={setOshiPick} />
                  ) : (
                    <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontSize: 12, fontWeight: '700', color: T.sub }}>
                      {prizeOshi?.name ?? '推し'}の景品 {prizes.length}種類
                    </Text>
                  )}
                </View>
                {prizes.length ? (
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: autoOff }} accessibilityLabel="空いている場所に、景品をおまかせで飾る" disabled={autoOff} onPress={autoFill} style={({ pressed }) => ({ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, opacity: auto ? 1 : autoOff ? 0.35 : pressed ? 0.75 : 1 })}>
                    <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                      {auto ? `飾っています ${auto.n}/${auto.of}` : 'おまかせ'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <ScrollView key={`${tab}-${tab === 'prize' ? oshiId : ''}`} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: bottom + 16, flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
              {body}
            </ScrollView>
          </>
        )}
      </View>
  );
}

function Head({ children }: { children: ReactNode }) {
  return (
    <Text maxFontSizeMultiplier={1.5} style={{ fontSize: 13, fontWeight: '800', color: T.text }}>
      {children}
    </Text>
  );
}

function Arrow({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text allowFontScaling={false} style={{ fontSize: 26, lineHeight: 30, fontWeight: '700', color: T.accent }}>
        {text}
      </Text>
    </Pressable>
  );
}

function Swatch({ color, label, kind, on, onPress }: { color: string; label: string; kind: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${kind}を${label}にする`} onPress={onPress} style={{ alignItems: 'center', gap: 3, minWidth: 52 }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: on ? T.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color, borderWidth: 1, borderColor: '#0002' }} />
      </View>
      <Text maxFontSizeMultiplier={TILE_FONT_MAX} style={{ fontSize: 11, fontWeight: on ? '800' : '600', color: on ? T.accent : T.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Empty({ text, button, onPress }: { text: string; button?: string; onPress?: () => void }) {
  return (
    <View style={{ width: '100%', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 12 }}>
      <Text maxFontSizeMultiplier={1.6} style={{ color: T.sub, fontSize: 13, lineHeight: 20, textAlign: 'center' }}>
        {text}
      </Text>
      {button ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 }}>
          <Text maxFontSizeMultiplier={1.5} style={{ color: '#FFF', fontWeight: '800' }}>
            {button}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
