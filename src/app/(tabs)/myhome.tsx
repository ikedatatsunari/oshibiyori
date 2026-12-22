import * as MediaLibrary from 'expo-media-library';
import { router } from 'expo-router';
import { lazy, Suspense, useEffect, useRef, useState, Component, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { GachaBanner } from '@/components/gacha/banner';
import type { Room3DHandle } from '@/components/room3d';
import { Room3DEditor } from '@/components/room3d-editor';
import { useHomeSong } from '@/components/song-chip';
import { TabHeader } from '@/components/tab-header';
import { Button, s } from '@/components/ui';
import { nextReward } from '@/lib/items';
import { defaultRoom, pruneRoom } from '@/lib/room3d';
import { useSongPlaying } from '@/lib/song-player';
import { markBroken, markOk, markProbing, markReady, readGlError, readGlState, saveGlError } from '@/lib/gl-guard';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { HomeState } from '@/lib/types';

/** 3Dの部品の読み込み自体が失敗したときも、アプリを落とさず案内を出す */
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

// 3D（three.js / expo-gl）は開いたときに読み込む
const Room3DView = lazy(() => import('@/components/room3d').then((m) => ({ default: m.Room3DView })));

export default function MyHome() {
  const { data, update } = useStore();
  const { width } = useWindowDimensions();
  const [editing, setEditing] = useState(false);
  const owned = data.login?.owned ?? [];
  const home: HomeState = data.home ?? { room: 'room-pink', oshiIds: [], props: [] };
  const set = (patch: Partial<HomeState>) => update((d) => ({ ...d, home: { ...(d.home ?? home), ...patch } }));
  const next = nextReward(data.login);
  // 前回3Dの準備中にアプリごと落ちた端末では、自動では開かず「もう一度試す」を出す
  const [gl, setGl] = useState<'checking' | 'ready' | 'broken'>('checking');
  const [attempt, setAttempt] = useState(0);
  const [glError, setGlError] = useState<string | null>(null);
  useEffect(() => {
    if (gl !== 'checking') return;
    let live = true;
    readGlState().then(async (st) => {
      if (st === 'broken') {
        const m = await readGlError();
        if (live) {
          setGlError(m);
          setGl('broken');
        }
        return;
      }
      await markProbing();
      if (live) setGl('ready');
    });
    return () => {
      live = false;
    };
  }, [gl]);
  const fail3d = (msg: string) => {
    markBroken();
    saveGlError(msg);
    setGlError(msg);
    setGl('broken');
  };
  const retry = () => {
    markOk();
    setGlError(null);
    setAttempt((a) => a + 1);
    setGl('checking');
  };
  const [slot, setSlot] = useState<string | undefined>('floor-c');
  const handle3d = useRef<Room3DHandle | null>(null);
  const mainOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const accent = mainOshi?.colors[0] ?? T.accent;
  const playing = useSongPlaying(mainOshi?.song);
  useHomeSong(mainOshi, data.songAutoplay !== false && !!data.tutorialDone);
  const room3d = pruneRoom(home.room3d ?? defaultRoom(data.oshis, data.goods ?? [], owned, ['prop-plant', 'prop-bear', 'prop-cake', 'prop-headphone', 'prop-guitar']), data.oshis, data.goods ?? []);
  const setRoom3d = (r: typeof room3d) => set({ room3d: r });
  const w = width - 32;
  const ready = gl === 'ready';

  const saveImage = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = await handle3d.current?.snapshot();
      if (!uri) throw new Error('no image');
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', '写真アプリから壁紙に設定できます。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    }
  };

  const loading = (
    <View style={{ height: w, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={s.sub}>3Dの部屋を準備しています…</Text>
    </View>
  );

  return (
    <View style={s.screen}>
      <TabHeader
        title="マイホーム"
        right={
          ready ? (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setEditing((e) => !e)} style={{ backgroundColor: editing ? T.accent : T.accentSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
              <Text style={{ color: editing ? '#fff' : T.accent, fontWeight: '800' }}>{editing ? '完了' : '模様替え'}</Text>
            </Pressable>
          ) : null
        }
      />
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: 120 }]}>
        {gl === 'broken' ? (
          <View style={[s.card, { alignItems: 'center', gap: 10, paddingVertical: 28 }]}>
            <Text style={{ fontSize: 40 }}>🏠</Text>
            <Text style={[s.h2, { textAlign: 'center' }]}>3Dの部屋を開けませんでした</Text>
            <Text style={[s.sub, { textAlign: 'center' }]}>もう一度試すと開けることがあります。続くときは、下の原因の文をサポートに送ってください。</Text>
            <Button title="もう一度試す" onPress={retry} />
            {glError ? <Text selectable style={[s.sub, { fontSize: 11, textAlign: 'center' }]}>原因: {glError}</Text> : null}
          </View>
        ) : !ready ? (
          loading
        ) : (
          <LoadBoundary key={attempt} onFail={fail3d}>
            <Suspense fallback={loading}>
              <Room3DView
                room={room3d}
                oshis={data.oshis}
                goods={data.goods ?? []}
                accent={accent}
                playing={playing}
                height={editing ? w * 0.95 : w * 1.2}
                selected={editing ? slot : undefined}
                onFail={fail3d}
                onReady={() => markReady()}
                handle={handle3d}
              />
            </Suspense>
          </LoadBoundary>
        )}
        {ready && editing ? (
          <Room3DEditor room={room3d} onChange={setRoom3d} oshis={data.oshis} goods={data.goods ?? []} owned={owned} selected={slot} onSelect={setSlot} />
        ) : (
          <>
            {ready ? <Text style={[s.sub, { textAlign: 'center' }]}>指で左右になぞると部屋が回ります・2本指で拡大{mainOshi?.song ? ' · テーマソング中はライトが光ります' : ''}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="壁紙として保存" style={{ flex: 1 }} onPress={saveImage} disabled={!ready} />
              <Button title="グッズを追加" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/goods/edit')} />
            </View>
            {/* ガチャで集めた景品は「模様替え」で部屋に飾れる */}
            <GachaBanner />
            <Pressable onPress={() => router.push('/items')}>
              <Text style={[s.sub, { textAlign: 'center' }]}>
                ログイン {data.login?.total ?? 0} 日目{next ? ` · あと${next.inDays}日で「${next.item.name}」` : ''} ›
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </View>
  );
}
