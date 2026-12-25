// 飾る景品を選ぶときの1マス（マイホームの模様替え・マイ祭壇で共通）
import { memo } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { GACHA_RARITIES, type GachaItem } from '@/lib/gacha/catalog';
import { T } from '@/lib/theme';

import { CARD_RATIO, GachaItemView, RarityTag, type GachaOshi } from './items';

/** 文字を大きくする設定でも、マスからはみ出さない上限 */
export const TILE_FONT_MAX = 1.3;

export const PrizeTile = memo(function PrizeTile({
  item,
  oshi,
  w,
  selected,
  placed,
  busy,
  dark,
  onPress,
}: {
  item: GachaItem;
  oshi?: GachaOshi;
  w: number;
  /** いま選んでいる場所に飾ってある */
  selected?: boolean;
  /** どこかに飾ってある */
  placed?: boolean;
  /** 画像にしている途中 */
  busy?: boolean;
  dark?: boolean;
  onPress: (item: GachaItem) => void;
}) {
  const h = w * 1.12;
  const art = (h - 12) / CARD_RATIO;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, busy: !!busy }}
      accessibilityLabel={`${item.name}（${GACHA_RARITIES[item.rarity].label}）を飾る${placed ? '、飾っています' : ''}`}
      onPress={() => onPress(item)}
      style={({ pressed }) => ({ width: w, gap: 3, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <View style={{ width: w, height: h, borderRadius: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: dark ? '#FFFFFF14' : T.bg, borderWidth: 2.5, borderColor: selected ? T.accent : dark ? '#FFFFFF1F' : T.line }}>
        <View style={{ opacity: busy ? 0.35 : 1 }}>
          <GachaItemView item={item} oshi={oshi} w={art} bare={item.type !== 'frame'} />
        </View>
        <View style={{ position: 'absolute', left: 4, top: 3 }}>
          <RarityTag r={item.rarity} size={9} />
        </View>
        {placed ? <PlacedMark /> : null}
        {busy ? <ActivityIndicator color={T.accent} style={{ position: 'absolute' }} /> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={TILE_FONT_MAX} style={{ fontSize: 11, fontWeight: '600', textAlign: 'center', color: dark ? '#FFFFFFDD' : T.text }}>
        {item.name}
      </Text>
    </Pressable>
  );
});

/** 飾っている物につける ✓ */
export function PlacedMark() {
  return (
    <View style={{ position: 'absolute', right: 4, top: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: T.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Text allowFontScaling={false} style={{ color: '#FFF', fontSize: 11, fontWeight: '900' }}>
        ✓
      </Text>
    </View>
  );
}

/** 幅いっぱいに、同じ大きさのマスを並べるときの1マスの幅 */
export function tileWidth(width: number, gap: number, want: number): number {
  const n = Math.max(3, Math.floor((width + gap) / (want + gap)));
  return Math.floor((width - gap * (n - 1)) / n);
}
