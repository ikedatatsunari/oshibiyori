import * as MediaLibrary from 'expo-media-library';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DecoratedPhoto, Scatter } from '@/components/decor';
import type { TemplateHandle } from '@/components/templates';
import { ItemPicker } from '@/components/item-picker';
import { Button, Chip, Label, s } from '@/components/ui';
import { gradientColors, readableTextColor } from '@/lib/colors';
import { itemById, nextReward } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { HomeState } from '@/lib/types';

const MAX_OSHI = 3;
const MAX_PROPS = 6;

export default function MyHome() {
  const { data, update } = useStore();
  const [editing, setEditing] = useState(false);
  const ref = useRef<TemplateHandle>(null);
  const owned = data.login?.owned ?? [];
  const home: HomeState = data.home ?? { room: 'room-pink', oshiIds: data.oshis.slice(0, MAX_OSHI).map((o) => o.id), props: ['prop-plant'] };
  const set = (patch: Partial<HomeState>) => update((d) => ({ ...d, home: { ...home, ...patch } }));

  const room = itemById(home.room) ?? itemById('room-pink')!;
  const wall = gradientColors(room.colors ?? ['#FFE3EF', '#FFF7FB']);
  const dark = readableTextColor(wall[0]) === '#FFFFFF';
  const oshis = home.oshiIds.map((id) => data.oshis.find((o) => o.id === id)).filter((o) => !!o);
  const props = home.props.map((id) => itemById(id)).filter((i) => !!i);
  const size = oshis.length <= 1 ? 150 : oshis.length === 2 ? 120 : 96;
  const next = nextReward(data.login);

  const saveImage = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', '写真アプリから壁紙に設定できます。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setEditing((e) => !e)}>
              <Text style={{ color: T.accent, fontWeight: '700' }}>{editing ? '完了' : '模様替え'}</Text>
            </Pressable>
          ),
        }}
      />
      <View ref={ref} collapsable={false} style={{ borderRadius: 24, overflow: 'hidden', aspectRatio: 0.8 }}>
        <LinearGradient colors={wall} style={{ flex: 1 }}>
          <Scatter icons={room.id === 'room-night' ? ['⭐', '✦'] : room.id === 'room-sakura' ? ['🌸'] : room.id === 'room-stage' ? ['✨', '🎶'] : []} />
          {/* 壁に飾る推し */}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 18, paddingTop: 24 }}>
            {oshis.length === 0 ? (
              <Text style={{ color: dark ? '#fff' : T.sub }}>「模様替え」から推しを飾ろう</Text>
            ) : (
              oshis.map((o) => (
                <Pressable key={o.id} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: o.id } })} style={{ alignItems: 'center', gap: 6 }}>
                  <DecoratedPhoto oshi={o} size={size} decor={o.decor} round={false} />
                  <View style={{ backgroundColor: '#FFFFFFCC', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: T.text }} numberOfLines={1}>
                      {o.name}
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
          {/* 床とインテリア */}
          <View style={{ height: '26%', backgroundColor: dark ? '#00000033' : '#FFFFFF88', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingBottom: 14 }}>
            {props.map((p, i) => (
              <Text key={`${p.id}-${i}`} style={{ fontSize: i % 2 ? 34 : 42 }}>
                {p.icon}
              </Text>
            ))}
          </View>
        </LinearGradient>
      </View>

      {editing ? (
        <>
          <Label>お部屋</Label>
          <ItemPicker type="room" owned={owned} value={home.room ? [home.room] : []} onChange={(ids) => set({ room: ids[0] ?? 'room-pink' })} allowNone={false} />
          <Label>飾る推し（{MAX_OSHI}人まで）</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {data.oshis.map((o) => {
              const on = home.oshiIds.includes(o.id);
              return (
                <Chip
                  key={o.id}
                  label={o.name}
                  selected={on}
                  onPress={() => set({ oshiIds: on ? home.oshiIds.filter((x) => x !== o.id) : [...home.oshiIds, o.id].slice(-MAX_OSHI) })}
                />
              );
            })}
          </View>
          <Label>インテリア（{MAX_PROPS}つまで）</Label>
          <ItemPicker type="prop" owned={owned} value={home.props} onChange={(ids) => set({ props: ids })} multi={MAX_PROPS} />
          <Text style={s.sub}>推しのフレームやスタンプは、推しの画面の「飾り付け」で変えられます。</Text>
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="壁紙として保存" style={{ flex: 1 }} onPress={saveImage} />
            <Button title="アイテム" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/items')} />
          </View>
          <Text style={[s.sub, { textAlign: 'center' }]}>
            ログイン {data.login?.total ?? 0} 日目{next ? ` · あと${next.inDays}日で「${next.item.name}」` : ''}
          </Text>
        </>
      )}
    </ScrollView>
  );
}
