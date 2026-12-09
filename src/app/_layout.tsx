import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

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
        <Stack.Screen name="index" options={{ title: '推し記念日' }} />
        <Stack.Screen name="oshi/edit" options={{ title: '推しを登録', presentation: 'modal' }} />
        <Stack.Screen name="oshi/[id]" options={{ title: '' }} />
        <Stack.Screen name="anniversary/edit" options={{ title: '記念日', presentation: 'modal' }} />
        <Stack.Screen name="create" options={{ title: '画像を作る' }} />
        <Stack.Screen name="import" options={{ title: '引っ越し', presentation: 'modal' }} />
      </Stack>
    </>
  );
}

export default function Layout() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}
