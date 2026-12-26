import '@/lib/polyfills';

import * as Clipboard from 'expo-clipboard';
import * as Notifications from 'expo-notifications';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppLock } from '@/components/app-lock';
import { LoginBonusOverlay } from '@/components/login-bonus';
import { PlusSync } from '@/lib/iap';
import { PLUS_ON_SALE } from '@/lib/plus';
import { DIA_SHOP_ON_SALE, DiaSync } from '@/lib/gacha/shop';
import { FirstRunTutorial } from '@/components/tutorial';
import { StoreProvider, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { trailTap, useTrail } from '@/lib/trail';

import { takeLastCrash } from '../../modules/subject-cutout';

SplashScreen.preventAutoHideAsync();

function useNotificationRouting() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const d = last?.notification.request.content.data as { anniversaryId?: string; oshiId?: string } | undefined;
    if (d?.oshiId && d.anniversaryId) {
      router.push({ pathname: '/create', params: { oshiId: d.oshiId, anniversaryId: d.anniversaryId ?? '' } });
    }
  }, [last]);
}

// 前回ネイティブで落ちていたら、その記録を見せてコピーできるようにする（原因調査用）
function useLastCrashReport() {
  useEffect(() => {
    const log = takeLastCrash();
    if (!log) return;
    const head = log.split('\n').slice(0, 2).join('\n');
    Alert.alert('前回アプリが終了した原因の記録', `${head}\n\nコピーしてサポートに送ると、早く直せます。`, [
      { text: '閉じる', style: 'cancel' },
      { text: 'コピー', onPress: () => Clipboard.setStringAsync(log) },
    ]);
  }, []);
}

// 保存データを読めなかったことを知らせる（何も言わずに空の画面にしない）
function useLoadProblemNotice() {
  const { loadProblem } = useStore();
  useEffect(() => {
    if (loadProblem === 'read') Alert.alert('データを読み込めませんでした', 'アプリを再起動してください。');
    if (loadProblem === 'corrupt') Alert.alert('データが壊れていて読み込めませんでした', '初めから始めます。元のデータは端末に残してあります。');
  }, [loadProblem]);
}

function Root() {
  const { ready } = useStore();
  useTrail();
  useNotificationRouting();
  useLastCrashReport();
  useLoadProblemNotice();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: T.accent,
          headerTitleStyle: { color: T.text, fontWeight: '700' },
          headerStyle: { backgroundColor: T.bg },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: T.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: '推し日和' }} />
        <Stack.Screen name="oshi/edit" options={{ title: '推しを登録', presentation: 'modal' }} />
        <Stack.Screen name="oshi/[id]" options={{ title: '' }} />
        <Stack.Screen name="anniversary/edit" options={{ title: '記念日', presentation: 'modal' }} />
        <Stack.Screen name="create" options={{ title: '画像を作る' }} />
        <Stack.Screen name="import" options={{ title: '引っ越し', presentation: 'modal' }} />
        <Stack.Screen name="items" options={{ title: 'ログインボーナスとアイテム' }} />
        <Stack.Screen name="log/edit" options={{ title: '推し活を記録', presentation: 'modal' }} />
        <Stack.Screen name="oshi/cutout" options={{ title: '切り抜き', presentation: 'modal' }} />
        <Stack.Screen name="goods/index" options={{ title: 'グッズコレクション' }} />
        <Stack.Screen name="goods/itabag" options={{ title: "痛バ配置" }} />
        <Stack.Screen name="goods/trade" options={{ title: "求・譲画像" }} />
        <Stack.Screen name="kisekae" options={{ title: 'きせかえ' }} />
        <Stack.Screen name="about" options={{ title: '' }} />
        <Stack.Screen name="plus" options={{ title: "推し日和 Plus", presentation: "modal" }} />
        <Stack.Screen name="live/index" options={{ title: "ライブ・遠征" }} />
        <Stack.Screen name="live/[id]" options={{ title: "公演" }} />
        <Stack.Screen name="live/edit" options={{ title: "公演", presentation: "modal" }} />
        <Stack.Screen name="goods/edit" options={{ title: 'グッズを追加', presentation: 'modal' }} />
        <Stack.Screen name="todo/edit" options={{ title: 'イベント追加', presentation: 'modal' }} />
        <Stack.Screen name="story/edit" options={{ title: 'ストーリーを書く', presentation: 'modal' }} />
        <Stack.Screen name="story/[oshiId]" options={{ title: 'ストーリー' }} />
        <Stack.Screen name="oshi/song" options={{ title: "テーマソング", presentation: "modal" }} />
        <Stack.Screen name="oshi/links" options={{ title: 'SNS・公式サイト', presentation: 'modal' }} />
        <Stack.Screen name="gacha/index" options={{ headerShown: false, title: '推しカードガチャ' }} />
        <Stack.Screen name="gacha/altar" options={{ title: 'マイ祭壇', headerTintColor: '#BFE3FF' }} />
        {/* 眺める: 見出しなし・ふわっと切り替え。画面のはしからのスワイプでも戻れる */}
        <Stack.Screen name="view" options={{ headerShown: false, title: '眺める', animation: 'fade', fullScreenGestureEnabled: false, autoHideHomeIndicator: true, contentStyle: { backgroundColor: '#07040C' } }} />
        <Stack.Screen name="gacha/exchange" options={{ title: '交換所', headerTintColor: '#BFE3FF' }} />
      </Stack>
      <FirstRunTutorial />
      <LoginBonusOverlay />
      <AppLock />
      {/* 課金の受け取りは保存データの読み込みが終わってから（読み込みで付与が上書きされて消えるのを防ぐ） */}
      {PLUS_ON_SALE && ready ? <PlusSync /> : null}
      {DIA_SHOP_ON_SALE && ready ? <DiaSync /> : null}
    </>
  );
}

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={trailTap}>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </GestureHandlerRootView>
  );
}

// 予期しないエラーで真っ白にならないよう、やり直し画面を出す（データは端末に残る）
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: T.bg, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
      <Text style={{ fontSize: 40 }}>🙏</Text>
      <Text style={{ fontSize: 18, fontWeight: '800', color: T.text }}>うまく表示できませんでした</Text>
      <Text style={{ color: T.sub, textAlign: 'center' }}>登録したデータは消えていません。もう一度お試しください。</Text>
      <Text style={{ color: T.sub, fontSize: 11 }} numberOfLines={2}>
        {error.message}
      </Text>
      <Pressable accessibilityRole="button" onPress={retry} style={{ backgroundColor: T.accent, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 12 }}>
        <Text style={{ color: '#fff', fontWeight: '700' }}>やり直す</Text>
      </Pressable>
    </View>
  );
}
