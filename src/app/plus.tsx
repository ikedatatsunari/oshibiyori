import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { ItemImg } from '@/components/decor';
import { Button, s } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { usePlusShop } from '@/lib/iap';
import { PLUS_FEATURES, PLUS_MONTHLY, PLUS_ON_SALE, PLUS_YEARLY, yearlyDeal } from '@/lib/plus';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

const TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export default function PlusScreen() {
  return PLUS_ON_SALE ? <PlusShop /> : <PlusComingSoon />;
}

/** 販売開始前: 機能の予告だけ（購入ボタンなし） */
function PlusComingSoon() {
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]}>
      <LinearGradient colors={['#FF8DB8', '#B69CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 22, alignItems: 'center', gap: 6 }}>
        <ItemImg name="crown" size={64} />
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900' }}>推し日和 Plus</Text>
        <View style={{ backgroundColor: '#FFFFFF33', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>ただいま制作中</Text>
        </View>
        <Text style={{ color: '#fff', textAlign: 'center' }}>次のバージョンで登場予定です。{'\n'}7日間の無料体験もご用意します。</Text>
      </LinearGradient>
      <Text style={s.h2}>予定している機能</Text>
      <View style={{ gap: 12 }}>
        {PLUS_FEATURES.map((f) => (
          <View key={f.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Text style={{ fontSize: 28 }}>{f.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: T.text }}>{f.title}</Text>
              <Text style={{ color: T.sub, fontSize: 12 }}>{f.body}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={[s.sub, { textAlign: 'center' }]}>今あるほかの機能は、これからもずっと無料で使えます。</Text>
      <Button title="もどる" kind="secondary" onPress={() => router.back()} />
    </ScrollView>
  );
}

function PlusShop() {
  const { data } = useStore();
  const shop = usePlusShop();
  const [pick, setPick] = useState(PLUS_YEARLY);
  // App Store から商品が取れないまま待たせ続けない
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(t);
  }, []);
  const monthly = shop.plans.find((p) => p.id === PLUS_MONTHLY);
  const chosen = shop.plans.find((p) => p.id === pick) ?? shop.plans[0];

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]}>
      <LinearGradient colors={['#FF8DB8', '#B69CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 22, alignItems: 'center', gap: 6 }}>
        <ItemImg name="crown" size={64} />
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900' }}>推し日和 Plus</Text>
        <Text style={{ color: '#fff', textAlign: 'center' }}>推しを何人でも登録して、{'\n'}みんなの記念日をまとめて見守れます。</Text>
      </LinearGradient>

      <View style={{ gap: 12 }}>
        {PLUS_FEATURES.map((f) => (
          <View key={f.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Text style={{ fontSize: 28 }}>{f.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', color: T.text }}>{f.title}</Text>
              <Text style={{ color: T.sub, fontSize: 12 }}>{f.body}</Text>
            </View>
          </View>
        ))}
      </View>

      {data.plus ? (
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 18, fontWeight: '900', color: T.accent }}>Plus をご利用中です 💖</Text>
          <Button title="購読の管理" kind="secondary" onPress={() => WebBrowser.openBrowserAsync('https://apps.apple.com/account/subscriptions')} />
        </View>
      ) : !shop.available ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
          {slow ? null : <ActivityIndicator />}
          <Text style={[s.sub, { textAlign: 'center' }]}>{slow ? 'いまプランを読み込めませんでした。通信のよい場所で、時間をおいてもう一度開いてください。' : 'App Store に接続しています…'}</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {shop.plans.map((p) => {
            const yearly = p.id === PLUS_YEARLY;
            const on = pick === p.id;
            const deal = yearly && p.currency === 'JPY' ? yearlyDeal(monthly?.amount, p.amount) : null;
            const note = deal ? `（月あたり約${deal.perMonth.toLocaleString('ja-JP')}円${deal.savedMonths > 0 ? `・${deal.savedMonths}か月分おトク` : ''}）` : '';
            return (
              <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPick(p.id)} style={{ borderRadius: 18, borderWidth: 2.5, borderColor: on ? T.accent : '#0001', backgroundColor: T.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 20 }}>{on ? '🔘' : '⚪️'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '900', color: T.text, fontSize: 16 }}>{yearly ? '年額プラン（1年ごとに自動更新）' : '月額プラン（1か月ごとに自動更新）'}</Text>
                  <Text style={{ color: T.sub, fontSize: 12 }}>{yearly ? `${p.price}／年${note}` : `${p.price}／月`}</Text>
                  {p.trial ? <Text style={{ color: T.accent, fontSize: 12, fontWeight: '700' }}>はじめの{p.trial}は無料</Text> : null}
                </View>
                {yearly ? (
                  <View style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>おすすめ</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          <Button
            title={shop.busy ? '処理中…' : chosen?.trial ? `${chosen.trial}無料で試す` : `${chosen?.id === PLUS_YEARLY ? '年額' : '月額'}プランで始める`}
            onPress={() => chosen && shop.buy(chosen.id)}
            disabled={shop.busy || !chosen}
          />
          <Text style={{ color: T.sub, fontSize: 11, lineHeight: 16 }}>
            {chosen?.trial
              ? `無料期間（${chosen.trial}）が終わると、選んだプランの料金（${chosen.price}）が自動で請求され、その後も期間ごとに自動で更新されます。無料期間が終わる24時間前までに解約すれば請求されません。`
              : `購読は自動で更新され、期間ごとに選んだプランの料金（${chosen?.price ?? ''}）が請求されます。次の更新の24時間前までに解約すれば、次の請求はありません。`}
            お支払いは Apple アカウントに請求されます。解約は設定アプリ → Apple アカウント → サブスクリプションからいつでもできます。
          </Text>
        </View>
      )}
      {shop.message ? <Text style={{ color: T.accent, textAlign: 'center', fontWeight: '700' }}>{shop.message}</Text> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
        <Pressable accessibilityRole="button" onPress={shop.restore} disabled={shop.busy}>
          <Text style={{ color: T.sub, fontSize: 12, textDecorationLine: 'underline' }}>購入を復元</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(TERMS)}>
          <Text style={{ color: T.sub, fontSize: 12, textDecorationLine: 'underline' }}>利用規約</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy`)}>
          <Text style={{ color: T.sub, fontSize: 12, textDecorationLine: 'underline' }}>プライバシー</Text>
        </Pressable>
      </View>
      <Button title="閉じる" kind="secondary" onPress={() => router.back()} />
    </ScrollView>
  );
}
