import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { newId } from '@/lib/store';
import { ITEMS, RARITY, type ItemType } from '@/lib/items';
import { T } from '@/lib/theme';
import type { GoodsItem, Layer, Oshi } from '@/lib/types';

import { DecoCanvas } from './deco-canvas';
import { CutoutSticker, FramedPhoto } from './decor';
import { DecoTile } from './gacha/deco-art';
import { Chip } from './ui';

type Tab = 'goods' | 'oshi' | 'sticker' | 'prop' | 'frame';

/** キャンバス＋選択中の操作＋アイテムトレイ */
export function DecoEditor({
  layers,
  onChange,
  oshis,
  owned,
  background,
  aspect = 1,
  tabs = ['oshi', 'sticker', 'prop', 'frame'],
  canvasRef,
  extra,
  goods = [],
  onDeleteGoods,
}: {
  layers: Layer[];
  onChange: (l: Layer[]) => void;
  oshis: Oshi[];
  owned: string[];
  /** キャンバスの大きさを受け取って背景を描く */
  background?: (w: number, h: number) => ReactNode;
  aspect?: number;
  tabs?: Tab[];
  canvasRef?: Ref<ComponentRef<typeof View>>;
  /** トレイの下に出す追加の設定 */
  extra?: ReactNode;
  goods?: GoodsItem[];
  /** 選んだグッズ自体を消す（ボードから外すだけとは別） */
  onDeleteGoods?: (g: GoodsItem) => void;
}) {
  const { width, height: winH } = useWindowDimensions();
  // キャンバスは画面の上半分ほどに収める（下の道具はスクロール）
  const maxH = winH * 0.5;
  const w = Math.min(width - 32, maxH * aspect);
  const h = w / aspect;
  const [selected, setSelected] = useState<string | undefined>();
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const sel = layers.find((l) => l.key === selected);
  const selGoods = sel?.kind === 'goods' ? goods.find((g) => g.id === sel.ref) : undefined;
  const placed = new Set(layers.filter((l) => l.kind === 'goods').map((l) => l.ref));
  const has = new Set(owned);

  const add = (l: Omit<Layer, 'key' | 'x' | 'y' | 's' | 'r'>) => {
    const key = newId();
    // 少しずつずらして重ならないように置く
    const n = layers.length % 5;
    onChange([...layers, { key, x: 0.5 + (n - 2) * 0.06, y: 0.45 + (n % 3) * 0.05, s: l.kind === 'oshi' || l.kind === 'cutout' ? 1.3 : l.kind === 'goods' ? 1 : 0.8, r: (n - 2) * 6, ...l }]);
    setSelected(key);
  };
  const patchSel = (p: Partial<Layer>) => sel && onChange(layers.map((l) => (l.key === sel.key ? { ...l, ...p } : l)));
  const itemTab = (type: ItemType) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
      {ITEMS.filter((i) => i.type === type).map((i) => {
        const ok = has.has(i.id);
        return (
          <Pressable
            key={i.id}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ok }}
            accessibilityLabel={ok ? `${i.name}を置く` : `${i.name}、未入手。ガチャのきせかえで当たります`}
            disabled={!ok}
            onPress={() => (type === 'frame' ? sel?.kind === 'oshi' && patchSel({ frame: i.id }) : add({ kind: 'item', ref: i.id }))}
            style={{ alignItems: 'center', width: 70, opacity: ok ? 1 : 0.35 }}>
            <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: type === 'frame' && sel?.frame === i.id ? T.accent : RARITY[i.rarity].colors[1] + '66' }}>
              {ok ? <DecoTile item={i} size={58} /> : <Text style={{ fontSize: 22 }}>🔒</Text>}
            </View>
            <Text style={{ fontSize: 10, color: T.text }} numberOfLines={1}>
              {ok ? i.name : 'ガチャ'}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={{ flex: 1, gap: 10, paddingTop: 12 }}>
      <View ref={canvasRef} collapsable={false} style={{ borderRadius: 24, overflow: 'hidden', width: w, height: h, alignSelf: 'center' }}>
        <DecoCanvas width={w} height={h} layers={layers} oshis={oshis} editable selected={selected} onSelect={setSelected} onChange={onChange} background={background?.(w, h)} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', minHeight: 36, paddingHorizontal: 16 }}>
        {sel ? (
          <>
            <Tool label="まっすぐ" onPress={() => patchSel({ r: 0 })} />
            <Tool label="ボードから外す" onPress={() => { onChange(layers.filter((l) => l.key !== sel.key)); setSelected(undefined); }} />
            {selGoods && onDeleteGoods ? <Tool label="グッズを削除" danger onPress={() => onDeleteGoods(selGoods)} /> : null}
          </>
        ) : (
          <Text style={{ color: T.sub, fontSize: 12, textAlign: 'center' }}>指でなぞって移動・長押ししてからなぞると回転（上下で大きさ）・2本指で拡大と回転</Text>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {tabs.map((t) => (
          <Chip key={t} label={{ goods: 'グッズ', oshi: '推しの写真', sticker: 'スタンプ', prop: 'インテリア', frame: 'フレーム' }[t]} selected={tab === t} onPress={() => setTab(t)} />
        ))}
      </View>
      {tab === 'oshi' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4 }}>
          {oshis.map((o) => (
            <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`${o.name}の写真を置く`} onPress={() => add({ kind: 'oshi', ref: o.id, frame: o.decor?.frame })} style={{ alignItems: 'center', gap: 4, width: 70 }}>
              <FramedPhoto oshi={o} size={60} frameId={o.decor?.frame} round={false} />
              <Text style={{ fontSize: 11, color: T.text }} numberOfLines={1}>
                {o.name}
              </Text>
            </Pressable>
          ))}
          {oshis
            .filter((o) => o.cutoutUri)
            .map((o) => (
              <Pressable key={`c-${o.id}`} accessibilityRole="button" accessibilityLabel={`${o.name}の切り抜きを置く`} onPress={() => add({ kind: 'cutout', ref: o.id })} style={{ alignItems: 'center', gap: 4, width: 70 }}>
                <View style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
                  <CutoutSticker uri={o.cutoutUri!} size={58} outline={2} />
                </View>
                <Text style={{ fontSize: 11, color: T.text }} numberOfLines={1}>
                  ✂︎{o.name}
                </Text>
              </Pressable>
            ))}
        </ScrollView>
      ) : null}
      {tab === 'goods' ? (
        goods.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 4 }}>
            {goods.map((g) => (
              <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.name}を置く${placed.has(g.id) ? '' : '、いまはボードにありません'}`} onPress={() => add({ kind: 'goods', ref: g.id })} style={{ alignItems: 'center', gap: 4, width: 70 }}>
                <View style={{ width: 60, height: 60, alignItems: 'center', justifyContent: 'center' }}>
                  <CutoutSticker uri={g.imageUri} size={58} outline={g.cutout ? 2 : 0} />
                </View>
                <Text style={{ fontSize: 11, color: T.text }} numberOfLines={1}>
                  {g.name}
                </Text>
                {placed.has(g.id) ? null : <Text style={{ fontSize: 10, color: T.accent, fontWeight: '800' }}>＋ 戻す</Text>}
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <Text style={{ color: T.sub, fontSize: 12 }}>まだグッズがありません。右上の「＋ 追加」から撮影してください</Text>
        )
      ) : null}
      {tab === 'sticker' ? itemTab('sticker') : null}
      {tab === 'prop' ? itemTab('prop') : null}
      {tab === 'frame' ? (
        <View style={{ gap: 6 }}>
          {sel?.kind === 'oshi' ? null : <Text style={{ color: T.sub, fontSize: 12 }}>推しの写真を選んでからフレームをタップすると付け替えられます</Text>}
          {itemTab('frame')}
        </View>
      ) : null}
      {extra}
      </ScrollView>
    </View>
  );
}

function Tool({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: danger ? '#FFF0F0' : T.accentSoft }}>
      <Text style={{ color: danger ? T.danger : T.accent, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

