import * as Notifications from 'expo-notifications';
import { router, Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { GiftModal } from '@/components/gift-modal';
import { FirstRunTutorial } from '@/components/tutorial';
import { StoreProvider, useStore } from '@/lib/store';
import { T } from '@/lib/theme';

SplashScreen.preventAutoHideAsync();

function useNotificationRouting() {
  const last = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const d = last?.notification.request.content.data as { anniversaryId?: string; oshiId?: string } | undefined;
    if (d?.oshiId) {
      router.push({ pathname: '/create', params: { oshiId: d.oshiId, anniversaryId: d.anniversaryId ?? '' } });
    }
  }, [last]);
}

function Root() {
  const { ready } = useStore();
  useNotificationRouting();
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
        <Stack.Screen
          name="index"
          options={{
            title: '推し日和',
            headerRight: () => (
              <Pressable accessibilityRole="button" accessibilityLabel="カレンダー" hitSlop={12} onPress={() => router.push('/calendar')}>
                <Text style={{ fontSize: 22 }}>📅</Text>
              </Pressable>
            ),
          }}
        />
        <Stack.Screen name="calendar" options={{ title: 'カレンダー' }} />
        <Stack.Screen name="myhome" options={{ title: 'マイホーム' }} />
        <Stack.Screen name="items" options={{ title: 'アイテム' }} />
        <Stack.Screen name="settings" options={{ title: '着せ替え' }} />
        <Stack.Screen name="log/index" options={{ title: '推し活ログ' }} />
        <Stack.Screen name="log/edit" options={{ title: '推し活を記録', presentation: 'modal' }} />
        <Stack.Screen name="oshi/decorate" options={{ title: '飾り付け', presentation: 'modal' }} />
        <Stack.Screen name="oshi/edit" options={{ title: '推しを登録', presentation: 'modal' }} />
        <Stack.Screen name="oshi/[id]" options={{ title: '' }} />
        <Stack.Screen name="anniversary/edit" options={{ title: '記念日', presentation: 'modal' }} />
        <Stack.Screen name="create" options={{ title: '画像を作る' }} />
        <Stack.Screen name="import" options={{ title: '引っ越し', presentation: 'modal' }} />
      </Stack>
      <FirstRunTutorial />
      <GiftModal />
    </>
  );
}

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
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
