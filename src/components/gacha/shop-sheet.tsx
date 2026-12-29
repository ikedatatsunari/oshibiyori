// ダイヤショップ（推し活パス・ダイヤ6種・年齢確認・月の上限・購入履歴）
import * as WebBrowser from 'expo-web-browser';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { SITE_URL } from '@/lib/config';
import { formatYMD } from '@/lib/dates';
import {
  canBuy,
  DIA_PRODUCTS,
  firstBonus,
  MONTHLY_LIMIT,
  monthSpent,
  newGachaState,
  PASS_DAILY,
  purchaseDay,
  PASS_DAYS,
  type AgeGroup,
  type DiaProduct,
} from '@/lib/gacha/engine';
import { DIA_SHOP_ON_SALE, useDiaShop } from '@/lib/gacha/shop';
import { useStore } from '@/lib/store';

const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;

export function DiaIcon({ size = 14 }: { size?: number }) {
  return <Text style={{ fontSize: size }}>💎</Text>;
}

export function ShopSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data, update } = useStore();
  const g = data.gacha ?? newGachaState();
  const shop = useDiaShop();
  const today = formatYMD(new Date());
  const [askAge, setAskAge] = useState<DiaProduct | null>(null);
  const [history, setHistory] = useState(false);
  /** 価格は App Store から取れたものだけ出す。取れないときは「読み込み中」「—」 */
  const priceText = (p: DiaProduct) => shop.price(p.sku) ?? (DIA_SHOP_ON_SALE && shop.loading ? '読み込み中' : '—');
  const limit = g.age ? MONTHLY_LIMIT[g.age] : undefined;
  const spent = monthSpent(g, today.slice(0, 7));

  // シートを閉じたら「購入中」を解く
  const { done } = shop;
  useEffect(() => {
    if (!visible) done();
  }, [visible, done]);

  /** age は年齢を選んだ直後に渡す（画面の状態にはまだ入っていないため） */
  const tryBuy = (p: DiaProduct, age?: AgeGroup) => {
    if (!DIA_SHOP_ON_SALE) {
      Alert.alert('準備中です', 'ダイヤの販売は次のアップデートで始まります。');
      return;
    }
    if (shop.busy) return;
    if (!shop.ready) {
      Alert.alert('App Store につながりません', '通信状況を確かめて、もう一度お試しください。');
      return;
    }
    if (!shop.available(p.sku)) {
      // App Store から商品が取れていないときは買わせない（「購入を完了できませんでした」にしない）
      Alert.alert(
        shop.loading ? '読み込み中です' : '商品を読み込めませんでした',
        shop.loading ? '少し待ってから、もう一度お試しください。' : '通信状況を確かめて、もう一度お試しください。',
      );
      if (!shop.loading) shop.retry();
      return;
    }
    const ageNow = age ?? g.age;
    const st = canBuy({ ...g, age: ageNow }, p, today);
    if (st === 'need-age') return setAskAge(p);
    if (st === 'limit') {
      const max = ageNow ? MONTHLY_LIMIT[ageNow] : undefined;
      Alert.alert('今月の購入上限です', `${ageNow === 'u16' ? '16歳未満' : '18歳未満'}の方は、1か月に${yen(max ?? 0)}までです。来月またご利用ください。`);
      return;
    }
    if (st === 'pass-active') {
      Alert.alert('推し活パスは有効期間中です', `${g.passUntil?.slice(5).replace('-', '/')}まで毎日受け取れます。`);
      return;
    }
    shop.buy(p.sku);
  };

  const setAge = (a: AgeGroup) => {
    update((d) => ({ ...d, gacha: { ...(d.gacha ?? newGachaState()), age: a } }));
    const p = askAge;
    setAskAge(null);
    // 選んだ年齢で判定する（ここで古い状態を見ると、年齢の確認がもう一度出てしまう）
    if (p) setTimeout(() => tryBuy(p, a), 300);
  };

  const pass = DIA_PRODUCTS.find((p) => p.pass)!;
  const packs = DIA_PRODUCTS.filter((p) => !p.pass);
  const passOn = !!g.passUntil && g.passUntil >= today;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0A1633' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <Text style={{ flex: 1, color: '#FFF', fontWeight: '900', fontSize: 18 }}>ダイヤショップ</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <Text style={{ color: '#BFE3FF', fontWeight: '800' }}>とじる</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 14, paddingBottom: 40 }}>
          {/* 所持 */}
          <View style={{ backgroundColor: '#FFFFFF12', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <DiaIcon size={22} />
            <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 22, flex: 1 }}>{((g.paid ?? 0) + (g.free ?? 0)).toLocaleString('ja-JP')}</Text>
            <Text style={{ color: '#BFE3FF', fontSize: 12 }}>
              有償 {(g.paid ?? 0).toLocaleString('ja-JP')}／無償 {(g.free ?? 0).toLocaleString('ja-JP')}
            </Text>
          </View>
          {!DIA_SHOP_ON_SALE ? (
            <View style={{ backgroundColor: '#FFD36B22', borderRadius: 12, padding: 10 }}>
              <Text style={{ color: '#FFE9A3', fontSize: 12, lineHeight: 18 }}>ダイヤの販売は準備中です。ログインボーナスや毎日の無料1回で、いまも無料で遊べます。</Text>
            </View>
          ) : !shop.loading && DIA_PRODUCTS.some((p) => !shop.available(p.sku)) ? (
            <Pressable accessibilityRole="button" onPress={shop.retry} style={{ backgroundColor: '#FFD36B22', borderRadius: 12, padding: 10 }}>
              <Text style={{ color: '#FFE9A3', fontSize: 12, lineHeight: 18 }}>商品を読み込めませんでした。通信状況を確かめて、ここを押すともう一度読み込みます。</Text>
            </Pressable>
          ) : null}

          {/* 推し活パス */}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !shop.available(pass.sku) }} onPress={() => tryBuy(pass)} style={({ pressed }) => ({ opacity: shop.available(pass.sku) ? 1 : 0.55, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <LinearGradient colors={['#FF7AB6', '#C49CFF', '#6CC4FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 1.5 }}>
              <View style={{ borderRadius: 15, backgroundColor: '#140C2ACC', padding: 14, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 17, flex: 1 }}>推し活パス（{PASS_DAYS}日）</Text>
                  <Text style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 16 }}>{priceText(pass)}</Text>
                </View>
                <Text style={{ color: '#FFFFFFCC', fontSize: 12, lineHeight: 18 }}>
                  すぐに💎{pass.paid}＋{PASS_DAYS}日間、アプリを開いた日に💎{PASS_DAILY}（毎日開くと合計💎{(pass.paid + PASS_DAILY * PASS_DAYS).toLocaleString('ja-JP')}）。開かなかった日の分は受け取れません。
                </Text>
                {passOn ? <Text style={{ color: '#8EF0C4', fontSize: 12, fontWeight: '800' }}>有効期間中（{g.passUntil?.slice(5).replace('-', '/')}まで）</Text> : null}
              </View>
            </LinearGradient>
          </Pressable>

          {/* ダイヤ */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {packs.map((p) => {
              const bonus = firstBonus(g, p);
              return (
                <Pressable key={p.sku} accessibilityRole="button" accessibilityLabel={`${p.label}、${priceText(p)}${bonus ? '、初回は2倍' : ''}`} accessibilityState={{ disabled: !shop.available(p.sku) }} onPress={() => tryBuy(p)} style={({ pressed }) => ({ width: '48%', flexGrow: 1, opacity: shop.available(p.sku) ? 1 : 0.55, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  <View style={{ backgroundColor: '#FFFFFF10', borderRadius: 14, borderWidth: 1, borderColor: '#FFFFFF26', padding: 12, alignItems: 'center', gap: 4 }}>
                    <Text style={{ fontSize: 26 + DIA_PRODUCTS.indexOf(p) * 2 }}>💎</Text>
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 16 }}>{p.paid.toLocaleString('ja-JP')}</Text>
                    {bonus ? <Text style={{ color: '#FF9CC2', fontWeight: '800', fontSize: 11 }}>初回 +{bonus.toLocaleString('ja-JP')}（2倍）</Text> : <Text style={{ fontSize: 11 }}> </Text>}
                    <View style={{ backgroundColor: '#FFE9A3', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4, marginTop: 2 }}>
                      <Text style={{ color: '#4A2E00', fontWeight: '900' }}>{priceText(p)}</Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {shop.error ? <Text style={{ color: '#FF9CC2', fontSize: 12 }}>{shop.error}</Text> : null}

          {/* 上限と履歴 */}
          <Text style={{ color: '#FFFFFF99', fontSize: 11, lineHeight: 17 }}>
            {limit !== undefined ? `今月の購入：${yen(spent)}／上限 ${yen(limit)}\n` : ''}
            16歳未満は1か月5,000円、18歳未満は1か月10,000円までです。ダイヤは無償分から先に使います。購入したダイヤの払い戻しはできません。
          </Text>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
            <Link label="購入履歴" onPress={() => setHistory((h) => !h)} />
            <Link label="資金決済法に基づく表示" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/shikin.html`)} />
            <Link label="特定商取引法に基づく表記" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/tokusho.html`)} />
          </View>
          {history ? (
            <View style={{ gap: 6 }}>
              {(g.purchases ?? []).length === 0 ? <Text style={{ color: '#FFFFFF88', fontSize: 12 }}>まだ購入はありません。</Text> : null}
              {(g.purchases ?? []).map((p, i) => (
                <View key={i} style={{ flexDirection: 'row' }}>
                  <Text style={{ color: '#FFFFFFAA', fontSize: 12, flex: 1 }}>
                    {purchaseDay(p)}　{DIA_PRODUCTS.find((x) => x.sku === p.sku)?.label}
                  </Text>
                  <Text style={{ color: '#FFFFFFAA', fontSize: 12 }}>{yen(p.yen)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>

        {/* 年齢の確認（はじめて買うとき） */}
        {askAge ? (
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000B', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <View style={{ backgroundColor: '#FFF', borderRadius: 18, padding: 18, gap: 10, width: '100%' }}>
              <Text style={{ fontWeight: '900', fontSize: 17, color: '#0A1633' }}>年齢を教えてください</Text>
              <Text style={{ color: '#4B5563', fontSize: 12, lineHeight: 18 }}>未成年の方の使いすぎを防ぐため、年齢に合わせて1か月の購入上限を設けています。</Text>
              {(
                [
                  ['u16', '16歳未満（月5,000円まで）'],
                  ['u18', '16〜17歳（月10,000円まで）'],
                  ['adult', '18歳以上'],
                ] as const
              ).map(([k, label]) => (
                <Pressable key={k} accessibilityRole="button" onPress={() => setAge(k)} style={{ borderRadius: 12, borderWidth: 1.5, borderColor: '#3FB4FF', paddingVertical: 12, alignItems: 'center' }}>
                  <Text style={{ color: '#0A1633', fontWeight: '800' }}>{label}</Text>
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={() => setAskAge(null)} style={{ alignItems: 'center', paddingTop: 4 }}>
                <Text style={{ color: '#6B7280' }}>やめる</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress}>
      <Text style={{ color: '#BFE3FF', fontSize: 12, textDecorationLine: 'underline' }}>{label}</Text>
    </Pressable>
  );
}
