// 案内の最後：推しグッズのSSR確定ガチャ（1人1回・無料）と、そのあとのショップの紹介
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA } from '@/lib/chara';
import { formatYMD } from '@/lib/dates';
import { GACHA_ITEMS, GACHA_RARITIES, gachaItemById } from '@/lib/gacha/catalog';
import { collectionProgress, DIA_PRODUCTS, diamonds, firstBonus, formatRate, newGachaState, oddsTable, PASS_DAILY, PASS_DAYS, STARTER_FLOOR, TEN_COST, type DiaProduct } from '@/lib/gacha/engine';
import { DIA_SHOP_ON_SALE, useDiaShop } from '@/lib/gacha/shop';
import { useStore } from '@/lib/store';
import type { Oshi } from '@/lib/types';

import { ItemImg } from '../decor';
import { useArmed } from '../gacha/equip-dock';
import { HoloCard } from '../gacha/holo';
import { CARD_RATIO, GACHA_IMAGES, GachaItemView, RarityTag } from '../gacha/items';
import { OddsBlock } from '../gacha/odds';
import { holoFor } from '../gacha/open-sequence';
import { SoftRays } from '../gacha/card-frame';
import { ShopSheet } from '../gacha/shop-sheet';
import { useGachaFonts } from '../gacha/hooks';
import { Actions, Bubble, fill, FONT_MAX, GlowButton, PlainButton } from './parts';

const RAYS = Array.from({ length: 14 }, (_, i) => (i * 360) / 14);
/** 見本に並べる景品（どれも確定ガチャから出る） */
const FAN = ['badge-gold', 'frame-stars', 'uchiwa-love'];

/** ガチャの章の背景。案内の土台が、ふわっと切り替えて出す */
export function GachaBack() {
  return (
    <View pointerEvents="none" style={fill}>
      <Image source={GACHA_IMAGES.bg} style={fill} contentFit="cover" />
      <LinearGradient colors={['#020815AA', '#02081533', '#020815F2']} locations={[0, 0.4, 1]} style={fill} />
    </View>
  );
}

export function GiftStep({ still, oshi, opening, onBack, onPull, onNext, onRegister }: { still: boolean; oshi?: Oshi; /** 開封の画面が開くところ。引いたあとの姿に変えず、そのまま重ねてもらう */ opening: boolean; onBack?: () => void; onPull: () => void; onNext: () => void; onRegister?: () => void }) {
  const { data } = useStore();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useGachaFonts();
  const [odds, setOdds] = useState(false);
  const [h, setH] = useState(0);
  const won = opening ? undefined : gachaItemById(data.tutorial?.gift?.item);
  const mine = !!oshi && oshi.id !== CHARA.id;
  const table = oddsTable(GACHA_ITEMS, STARTER_FLOOR);
  const cw = Math.min(width * 0.44, 210, (h - 26) / CARD_RATIO);
  const line = won ? 'それはもう渡したやつ。\n飾ってやって。' : mine ? 'ここまで聞いてくれたし、\nこれは俺から。1回引いて。' : '今引くと、俺のグッズだよ。\n先に推しを登録しとく？';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, minHeight: 0 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {cw > 50 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', left: width / 2, top: h / 2 }}>
              <SoftRays x={0} y={0} len={cw * 1.5} width={cw * 0.3} colors={['#FFE9A3']} angles={RAYS} opacity={0.4} />
            </View>
            {won ? (
              <HoloCard w={cw} h={cw * CARD_RATIO} rarity={won.rarity} holo={holoFor(won.type)} idle={!still}>
                <GachaItemView item={won} oshi={oshi} w={cw} />
              </HoloCard>
            ) : (
              <View style={{ width: cw, height: cw * CARD_RATIO }}>
                {[0, 2, 1].map((i) => {
                  const it = gachaItemById(FAN[i])!;
                  const side = i - 1;
                  return (
                    <View key={it.id} style={{ position: 'absolute', transform: [{ translateX: side * cw * 0.54 }, { translateY: Math.abs(side) * cw * 0.1 }, { rotate: `${side * 11}deg` }, { scale: side ? 0.82 : 1 }] }}>
                      <GachaItemView item={it} oshi={oshi} w={cw} still />
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 14, gap: 14 }}>
        <Bubble still={still} line={line} />
        {won ? null : (
          <View style={{ alignItems: 'center', gap: 5 }}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 21, textShadowColor: '#000000AA', textShadowRadius: 6 }}>
              推しグッズ SSR以上確定ガチャ
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`提供割合を見る。${table.map((t) => `${t.label} ${formatRate(t.rate)}`).join('、')}`} hitSlop={8} onPress={() => setOdds(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>無料・1回だけ</Text>
              {table.map((t) => (
                <View key={t.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <RarityTag r={t.rarity} size={11} />
                  <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>{formatRate(t.rate)}</Text>
                </View>
              ))}
              <Text maxFontSizeMultiplier={1.2} style={{ color: '#BFE3FF', fontWeight: '700', fontSize: 13, textDecorationLine: 'underline' }}>提供割合</Text>
            </Pressable>
          </View>
        )}
        <Actions onBack={onBack}>
          {won ? <GlowButton title="つぎへ" onPress={onNext} /> : mine || !onRegister ? <GlowButton title="SSR確定ガチャを引く" onPress={onPull} /> : <GlowButton title="推しを登録する" onPress={onRegister} />}
        </Actions>
        {!won && !mine && onRegister ? <PlainButton title={`${CHARA.shortName}のグッズを引く`} onPress={onPull} /> : null}
      </View>
      {odds ? <Odds onClose={() => setOdds(false)} /> : null}
    </View>
  );
}

/** 提供割合。画面（Modal）を開け閉めせず、案内の中に重ねる */
function Odds({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View accessibilityViewIsModal style={[fill, { top: -8, backgroundColor: '#0A1633', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: '#FFFFFF33' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: '#FFF', fontWeight: '900', fontSize: 17 }}>提供割合</Text>
        <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
          <Text style={{ color: '#BFE3FF', fontWeight: '800', fontSize: 16 }}>とじる</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}>
        <OddsBlock pool={GACHA_ITEMS} floor={STARTER_FLOOR} title="SSR以上確定ガチャ（案内のプレゼント）" note={`「推し活グッズ 第1弾」の${GACHA_RARITIES.slice(STARTER_FLOOR).map((x) => x.label).join('・')}から1つ出ます。無料で、1人1回だけです。チケット・ダイヤ・毎日の無料1回は使わず、SSR以上確定までの回数も変わりません。`} />
      </ScrollView>
    </View>
  );
}

export function OfferStep({ still, oshi, onHome, onGacha }: { still: boolean; oshi?: Oshi; onHome: () => void; onGacha: () => void }) {
  const { data } = useStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [shop, setShop] = useState(false);
  const { price } = useDiaShop();
  // 開封の画面が閉じきる前にショップを開かない（iOS の画面の開け閉めを重ねない）
  const armed = useArmed('offer', 700);
  const g = data.gacha ?? newGachaState();
  const today = formatYMD(new Date());
  const won = gachaItemById(data.tutorial?.gift?.item);
  const { have, all } = collectionProgress(g, GACHA_ITEMS, oshi?.id);
  const pass = DIA_PRODUCTS.find((p) => p.pass)!;
  const pack = DIA_PRODUCTS[0];
  const passOn = !!g.passUntil && g.passUntil >= today;
  const bonus = firstBonus(g, pack);
  const ten = g.tickets >= TEN_COST;
  const cw = Math.min(104, width * 0.27, height * 0.12);
  const open = () => armed && setShop(true);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView bounces={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18, paddingTop: 6, paddingBottom: 14, gap: 14 }}>
        <Bubble still={still} line={won?.rarity === 3 ? 'えっ、UR。\n……すごいな、それ。' : 'お、いいの出たね。\nどこに飾ろうか。'} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {won ? <GachaItemView item={won} oshi={oshi} w={cw} still /> : null}
          <View style={{ flex: 1, gap: 7 }}>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 16 }}>
              {oshi?.name ?? '推し'}のグッズ {have}/{all}種
            </Text>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#FFFFFF2E', overflow: 'hidden' }}>
              <LinearGradient colors={['#FFF6C9', '#F2C75C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 8, borderRadius: 4, width: `${(have / all) * 100}%` }} />
            </View>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFFDD', fontSize: 13, lineHeight: 19 }}>
              いま：チケット{g.tickets}枚・ダイヤ{diamonds(g).toLocaleString('ja-JP')}
              {ten ? '\nチケットだけで、10回開封できます' : ''}
            </Text>
          </View>
        </View>
        {DIA_SHOP_ON_SALE ? (
          <View style={{ gap: 10 }}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 15 }}>もっと集めたいときは</Text>
            {passOn ? null : <OfferRow p={pass} title={`推し活パス（${PASS_DAYS}日）`} text={`すぐにダイヤ${pass.paid}。さらに${PASS_DAYS}日間、開いた日に${PASS_DAILY}ずつ`} price={price(pass.sku)} icon="crown" onPress={open} />}
            <OfferRow p={pack} title={bonus ? 'はじめてのダイヤは2倍' : pack.label} text={bonus ? `ダイヤ${pack.paid}に、初回だけ＋${bonus}（合計${pack.paid + bonus}）` : 'ガチャ1回分'} price={price(pack.sku)} icon="gem_stone" onPress={open} />
            <Text maxFontSizeMultiplier={1.2} style={{ color: '#FFFFFFA8', fontSize: 11, lineHeight: 16 }}>
              買わなくても、毎日1回の無料ガチャとログインボーナスで集められます。
            </Text>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: insets.bottom + 14, gap: 12 }}>
        {DIA_SHOP_ON_SALE ? <GlowButton title="ショップを見る" disabled={!armed} onPress={open} /> : <GlowButton title="ホームへ" onPress={onHome} />}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PlainButton title={ten ? 'チケットで引く' : 'ガチャを見る'} onPress={onGacha} style={{ flex: 1 }} />
          {DIA_SHOP_ON_SALE ? <PlainButton title="ホームへ" onPress={onHome} style={{ flex: 1 }} /> : null}
        </View>
      </View>
      <ShopSheet visible={shop} onClose={() => setShop(false)} />
    </View>
  );
}

/** 商品1つ。押すとショップが開く（ここでは買わない。年齢の確認と月の上限はショップが行う） */
function OfferRow({ p, title, text, price, icon, onPress }: { p: DiaProduct; title: string; text: string; price?: string; icon: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}、${price ?? '値段はショップで表示します'}。${text}。ショップを開く`} onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
      <LinearGradient colors={p.pass ? ['#FF7AB6', '#C49CFF', '#6CC4FF'] : ['#FFF6C9', '#F2C75C', '#B8841F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 1.6 }}>
        <View style={{ borderRadius: 16.5, backgroundColor: '#140C2AE6', padding: 11, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <ItemImg name={icon} size={42} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 15 }}>{title}</Text>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFFCC', fontSize: 12, lineHeight: 17 }}>{text}</Text>
          </View>
          <Text maxFontSizeMultiplier={1.15} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: price ? 16 : 12 }}>{price ?? 'ショップで表示'}</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}
