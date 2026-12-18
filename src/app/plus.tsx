import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { ItemImg } from '@/components/decor';
import { Button, s } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { usePlusShop } from '@/lib/iap';
import { PLUS_FEATURES, PLUS_ON_SALE, PLUS_YEARLY } from '@/lib/plus';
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]}>
      <LinearGradient colors={['#FF8DB8', '#B69CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 24, padding: 22, alignItems: 'center', gap: 6 }}>
        <ItemImg name="crown" size={64} />
        <Text style={{ color: '#fff', fontSize: 26, fontWeight: '900' }}>推し日和 Plus</Text>
        <Text style={{ color: '#fff', textAlign: 'center' }}>遠征もライブもグッズ交換も、{'\n'}推し活ぜんぶをこのアプリで。</Text>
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
          <ActivityIndicator />
          <Text style={s.sub}>App Store に接続しています…</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {shop.plans.map((p) => {
            const yearly = p.id === PLUS_YEARLY;
            const on = pick === p.id;
            return (
              <Pressable key={p.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setPick(p.id)} style={{ borderRadius: 18, borderWidth: 2.5, borderColor: on ? T.accent : '#0001', backgroundColor: T.card, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Text style={{ fontSize: 20 }}>{on ? '🔘' : '⚪️'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '900', color: T.text, fontSize: 16 }}>{yearly ? '年額プラン' : '月額プラン'}</Text>
                  <Text style={{ color: T.sub, fontSize: 12 }}>{yearly ? `${p.price}／年（月あたり200円・2か月分おトク）` : `${p.price}／月`}</Text>
                </View>
                {yearly ? (
                  <View style={{ backgroundColor: T.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>おすすめ</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          <Button title={shop.busy ? '処理中…' : '7日間無料で試す'} onPress={() => shop.buy(pick)} disabled={shop.busy} />
          <Text style={{ color: T.sub, fontSize: 11, lineHeight: 16 }}>
            無料期間が終わると、選んだプランの料金が自動で請求されます。期間終了の24時間前までに解約すれば請求されません。解約は設定アプリ → Apple アカウント → サブスクリプションからいつでもできます。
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
