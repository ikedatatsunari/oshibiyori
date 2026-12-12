import * as MediaLibrary from 'expo-media-library';
import { router } from 'expo-router';
import { lazy, Suspense, useEffect, useRef, useState, Component, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { DecoCanvas } from '@/components/deco-canvas';
import { DecoEditor } from '@/components/deco-editor';
import type { Room3DHandle } from '@/components/room3d';
import { Room3DEditor } from '@/components/room3d-editor';
import { useHomeSong } from '@/components/song-chip';
import { ItemPicker } from '@/components/item-picker';
import { TabHeader } from '@/components/tab-header';
import { RoomBackground } from '@/components/room';
import type { TemplateHandle } from '@/components/templates';
import { Button, Label, s } from '@/components/ui';
import { nextReward } from '@/lib/items';
import { defaultRoom, pruneRoom } from '@/lib/room3d';
import { useSongPlaying } from '@/lib/song-player';
import { markBroken, markOk, markProbing, readGlError, readGlState, saveGlError } from '@/lib/gl-guard';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { HomeState, Layer } from '@/lib/types';

const ASPECT = 0.8;

/** 3Dの部品の読み込み自体が失敗したときも、アプリを落とさず2Dに戻す */
class LoadBoundary extends Component<{ onFail: (msg: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFail(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// 3D（three.js / expo-gl）は使うときだけ読み込む
const Room3DView = lazy(() => import('@/components/room3d').then((m) => ({ default: m.Room3DView })));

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
  // 3Dは自分でオンにしたときだけ。前回3Dで落ちた端末では2Dに戻す
  const [gl, setGl] = useState<'checking' | 'ready' | 'broken'>('checking');
  useEffect(() => {
    if (home.view3d !== true || gl !== 'checking') return;
    let live = true;
    readGlState().then(async (st) => {
      if (st === 'broken') {
        if (live) setGl('broken');
        return;
      }
      await markProbing();
      if (live) setGl('ready');
    });
    return () => {
      live = false;
    };
  }, [home.view3d, gl]);
  const is3d = home.view3d === true && gl === 'ready';
  const [glError, setGlError] = useState<string | null>(null);
  const fail3d = (msg: string) => {
    markBroken();
    saveGlError(msg);
    setGlError(msg);
    setGl('broken');
  };
  useEffect(() => {
    if (gl === 'broken') readGlError().then((m) => m && setGlError(m));
  }, [gl]);
  const [slot, setSlot] = useState<string | undefined>('floor-c');
  const handle3d = useRef<Room3DHandle | null>(null);
  const mainOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const accent = mainOshi?.colors[0] ?? T.accent;
  const playing = useSongPlaying(mainOshi?.song);
  useHomeSong(mainOshi, data.songAutoplay !== false && !!data.tutorialDone);
  const room3d = pruneRoom(home.room3d ?? defaultRoom(data.oshis, data.goods ?? [], owned, ['prop-plant', 'prop-bear', 'prop-cake', 'prop-headphone', 'prop-guitar']), data.oshis, data.goods ?? []);
  const setRoom3d = (r: typeof room3d) => set({ room3d: r });
  const w = width - 32;
  const h = w / ASPECT;

  const saveImage = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = is3d ? await handle3d.current?.snapshot() : await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!uri) throw new Error('no image');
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
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {!editing ? (
            <Pressable accessibilityRole="button" accessibilityLabel={is3d ? '2D表示にする' : '3D表示にする'} hitSlop={8} onPress={() => {
              // 3Dがうまく出なかったときは、押せばもう一度3Dを試す（2Dに切り替えるだけにしない）
              if (!is3d && gl === 'broken') {
                markOk();
                setGl('checking');
                set({ view3d: true });
                return;
              }
              set({ view3d: !(home.view3d === true) });
            }} style={{ backgroundColor: T.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>{is3d ? '2D' : '3D'}</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setEditing((e) => !e)} style={{ backgroundColor: editing ? T.accent : T.accentSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
            <Text style={{ color: editing ? '#fff' : T.accent, fontWeight: '800' }}>{editing ? '完了' : '模様替え'}</Text>
          </Pressable>
        </View>
      }
    />
  );

  if (is3d) {
    return (
      <View style={s.screen}>
        {header}
        <ScrollView contentContainerStyle={[s.content, { paddingBottom: 120 }]}>
          <LoadBoundary onFail={fail3d}>
          <Suspense fallback={<View style={{ height: w, alignItems: 'center', justifyContent: 'center' }}><Text style={s.sub}>3Dの部屋を準備しています…</Text></View>}>
          <Room3DView
            room={room3d}
            oshis={data.oshis}
            goods={data.goods ?? []}
            accent={accent}
            playing={playing}
            height={editing ? w * 0.95 : w * 1.2}
            selected={editing ? slot : undefined}
            onFail={fail3d}
            onReady={() => markOk()}
            handle={handle3d}
          />
          </Suspense>
          </LoadBoundary>
          {editing ? (
            <Room3DEditor room={room3d} onChange={setRoom3d} oshis={data.oshis} goods={data.goods ?? []} owned={owned} selected={slot} onSelect={setSlot} />
          ) : (
            <>
              <Text style={[s.sub, { textAlign: 'center' }]}>指で左右になぞると部屋が回ります・2本指で拡大{mainOshi?.song ? ' · テーマソング中はライトが光ります' : ''}</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="画像で保存" style={{ flex: 1 }} onPress={saveImage} />
                <Button title="グッズを追加" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/goods/edit')} />
              </View>
              <Text style={[s.sub, { textAlign: 'center' }]}>
                ログイン {data.login?.total ?? 0} 日目{next ? ` · あと${next.inDays}日で「${next.item.name}」` : ''}
              </Text>
            </>
          )}
        </ScrollView>
      </View>
    );
  }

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
      {home.view3d && gl === 'broken' ? <Text style={[s.sub, { textAlign: 'center' }]}>この端末では3Dの部屋がうまく動かなかったため、2Dで表示しています。右上の「3D」でもう一度試せます。{glError ? `\n（原因: ${glError}）` : ''}</Text> : null}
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
