// マイホーム（3Dの部屋）の飾り付けトレイに、ガチャで集めた景品を並べる。
// 3Dでは画像しか貼れないので、はじめて置くときに景品を1枚の透過画像にして保存する（推しごと）。
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { ALL_ITEMS, type GachaItem } from '@/lib/gacha/catalog';
import { newGachaState, ownedFor } from '@/lib/gacha/engine';
import { storeGoodsImage } from '@/lib/photos';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { SlotItem } from '@/lib/types';

import { useGachaFonts, useGachaPick } from './hooks';
import { CARD_RATIO, GachaItemView } from './items';

const ART_W = 300;

export function GachaRoomTiles({ put, isSel }: { put: (it: SlotItem) => void; isSel: (it: SlotItem) => boolean }) {
  const { data, update } = useStore();
  useGachaFonts();
  // ガチャ・図鑑・交換所・祭壇と同じ「選んでいる推し」のグッズを出す
  const [oshi] = useGachaPick();
  const g = data.gacha ?? newGachaState();
  // その推しで当てたグッズだけ（推しごと）
  const owned = ownedFor(g, oshi?.id ?? 'ryusei');
  const mine = ALL_ITEMS.filter((i) => owned[i.id]).sort((a, b) => b.rarity - a.rarity);
  const [making, setMaking] = useState<GachaItem | null>(null);
  const host = useRef<ComponentRef<typeof View>>(null);
  const key = (it: GachaItem) => `${it.id}:${oshi?.id ?? 'ryusei'}`;

  const make = async () => {
    const it = making;
    if (!it) return;
    try {
      // 描画が落ち着くのを少し待つ（画像の読み込み）
      await new Promise((r) => setTimeout(r, 350));
      const tmp = await captureRef(host, { format: 'png', quality: 1, result: 'tmpfile' });
      const uri = await storeGoodsImage(`gacha-${it.id}-${oshi?.id ?? 'ryusei'}`, tmp, true, ART_W * 3);
      update((d) => {
        const cur = d.gacha ?? newGachaState();
        return { ...d, gacha: { ...cur, art: { ...(cur.art ?? {}), [key(it)]: uri } } };
      });
      put({ kind: 'gacha', ref: uri });
    } catch {
      Alert.alert('置けませんでした', 'もう一度お試しください。');
    } finally {
      setMaking(null);
    }
  };

  if (mine.length === 0) return null;
  return (
    <>
      {/* どの推しのグッズか（ガチャ・図鑑で選んでいる推し） */}
      <View accessibilityLabel={`${oshi?.name ?? '推し'}のグッズ`} style={{ width: 68, height: 62, borderRadius: 16, backgroundColor: `${T.accent}18`, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
        <Text numberOfLines={2} style={{ fontSize: 10, fontWeight: '800', color: T.text, textAlign: 'center' }}>
          {oshi?.name ?? '推し'}
        </Text>
        <Text style={{ fontSize: 9, color: T.sub }}>のグッズ</Text>
      </View>
      {mine.map((it) => {
        const art = g.art?.[key(it)];
        const slot: SlotItem | null = art ? { kind: 'gacha', ref: art } : null;
        return (
          <Pressable
            key={`gacha-${it.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${it.name}を置く`}
            disabled={!!making}
            onPress={() => (slot ? put(slot) : setMaking(it))}
            style={{ alignItems: 'center', gap: 3, width: 68 }}>
            <View style={{ width: 62, height: 62, borderRadius: 16, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: slot && isSel(slot) ? T.accent : 'transparent' }}>
              {making?.id === it.id ? <ActivityIndicator color={T.accent} /> : <GachaItemView item={it} oshi={oshi} w={40} bare={it.type !== 'frame'} />}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 10, color: T.text }}>
              {it.name}
            </Text>
          </Pressable>
        );
      })}
      {/* 3D用の画像にする間、景品を見せる（見えている状態で撮るほうが確実） */}
      <Modal visible={!!making} transparent animationType="fade">
        <View style={{ flex: 1, backgroundColor: '#000C', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          {making ? (
            <View ref={host} collapsable={false} onLayout={make} style={{ width: ART_W, height: ART_W * CARD_RATIO }}>
              <GachaItemView item={making} oshi={oshi} w={ART_W} bare={making.type !== 'frame'} />
            </View>
          ) : null}
          <Text style={{ color: '#FFF', fontWeight: '800' }}>部屋に飾っています…</Text>
        </View>
      </Modal>
    </>
  );
}
