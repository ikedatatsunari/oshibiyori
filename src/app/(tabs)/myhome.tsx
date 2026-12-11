import * as MediaLibrary from 'expo-media-library';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DecoCanvas } from '@/components/deco-canvas';
import { DecoEditor } from '@/components/deco-editor';
import { ItemPicker } from '@/components/item-picker';
import { TabHeader } from '@/components/tab-header';
import { RoomBackground } from '@/components/room';
import type { TemplateHandle } from '@/components/templates';
import { Button, Label, s } from '@/components/ui';
import { nextReward } from '@/lib/items';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { HomeState, Layer } from '@/lib/types';

const ASPECT = 0.8;

/** 旧形式（壁に推し・床に小物）から自由配置へ移す */
function defaultLayers(home: HomeState | undefined, oshiIds: string[]): Layer[] {
  const ids = home?.oshiIds?.length ? home.oshiIds : oshiIds.slice(0, 3);
  const props = home?.props?.length ? home.props : ['prop-plant'];
  const out: Layer[] = ids.map((id, i) => ({ key: newId() + i, kind: 'oshi', ref: id, x: (i + 1) / (ids.length + 1), y: 0.4, s: ids.length > 2 ? 1 : 1.25, r: (i - 1) * 5 }));
  props.slice(0, 6).forEach((p, i) => out.push({ key: newId() + 'p' + i, kind: 'item', ref: p, x: (i + 1) / (Math.min(6, props.length) + 1), y: 0.84, s: 0.8, r: 0 }));
  return out;
}

export default function MyHome() {
  const { data, update } = useStore();
  const { width } = useWindowDimensions();
  const [editing, setEditing] = useState(false);
  const ref = useRef<TemplateHandle>(null);
  const owned = data.login?.owned ?? [];
  const home: HomeState = data.home ?? { room: 'room-pink', oshiIds: [], props: [] };
  const layers = home.layers ?? defaultLayers(data.home, data.oshis.map((o) => o.id));
  const set = (patch: Partial<HomeState>) => update((d) => ({ ...d, home: { ...home, layers, ...patch } }));
  const next = nextReward(data.login);
  const w = width - 32;
  const h = w / ASPECT;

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

  const header = (
    <TabHeader
      title="マイホーム"
      right={
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setEditing((e) => !e)} style={{ backgroundColor: editing ? T.accent : T.accentSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
          <Text style={{ color: editing ? '#fff' : T.accent, fontWeight: '800' }}>{editing ? '完了' : '模様替え'}</Text>
        </Pressable>
      }
    />
  );

  if (editing) {
    return (
      <View style={s.screen}>
        {header}
        <DecoEditor
          layers={layers}
          onChange={(l) => set({ layers: l })}
          oshis={data.oshis}
          owned={owned}
          goods={data.goods}
          tabs={['oshi', 'sticker', 'prop', 'goods', 'frame']}
          aspect={ASPECT}
          background={(cw: number, ch: number) => <RoomBackground roomId={home.room} width={cw} height={ch} />}
          extra={
            <>
              <Label>お部屋</Label>
              <ItemPicker type="room" owned={owned} value={home.room ? [home.room] : []} onChange={(ids) => set({ room: ids[0] ?? 'room-pink' })} allowNone={false} />
            </>
          }
        />
      </View>
    );
  }

  return (
    <View style={s.screen}>
      {header}
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: 120 }]}>
      <View ref={ref} collapsable={false} style={{ borderRadius: 24, overflow: 'hidden', width: w, height: h }}>
        <DecoCanvas width={w} height={h} layers={layers} oshis={data.oshis} background={<RoomBackground roomId={home.room} width={w} height={h} />} />
      </View>
      {layers.length === 0 ? <Text style={[s.sub, { textAlign: 'center' }]}>右上の「模様替え」から推しやアイテムを自由に飾ろう</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="壁紙として保存" style={{ flex: 1 }} onPress={saveImage} />
        <Button title="アイテム" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/items')} />
      </View>
      <Text style={[s.sub, { textAlign: 'center' }]}>
        ログイン {data.login?.total ?? 0} 日目{next ? ` · あと${next.inDays}日で「${next.item.name}」` : ''}
      </Text>
      </ScrollView>
    </View>
  );
}
