import * as MediaLibrary from 'expo-media-library';
import { router, useIsFocused } from 'expo-router';
import { lazy, Suspense, useEffect, useRef, useState, Component, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GachaBanner } from '@/components/gacha/banner';
import type { Room3DHandle } from '@/components/room3d';
import { usePrizeArt } from '@/components/gacha/prize-art';
import { useReduceMotion } from '@/components/decor-art';
import { firstTab, Room3DEditor, type EditorTab } from '@/components/room3d-editor';
import { useHomeSong } from '@/components/song-chip';
import { FocusStatusBar } from '@/components/focus-status-bar';
import { useViewMode, ViewButton, ViewOverlay } from '@/components/view-mode';
import { TabHeader } from '@/components/tab-header';
import { Button, s } from '@/components/ui';
import { ownedItemIds } from '@/lib/items';
import { tomorrowBonus } from '@/lib/login-bonus';
import { emptySlots, replaceGachaRef } from '@/lib/room-decor';
import { defaultRoom, pruneRoom } from '@/lib/room3d';
import { useSongPlaying } from '@/lib/song-player';
import { markBroken, markOk, markProbing, markReady, readGlError, readGlState, saveGlError } from '@/lib/gl-guard';
import { useStore } from '@/lib/store';
import { useHideTabBar } from '@/lib/tab-bar';
import { T } from '@/lib/theme';
import type { HomeState, Room3D } from '@/lib/types';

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
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const still = useReduceMotion();
  const [editing, setEditing] = useState(false);
  const owned = ownedItemIds(data);
  const home: HomeState = data.home ?? { room: 'room-pink', oshiIds: [], props: [] };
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
    if (full.on) full.exit();
  };
  const retry = () => {
    markOk();
    setGlError(null);
    setAttempt((a) => a + 1);
    setGl('checking');
  };
  const [slot, setSlot] = useState('floor-c');
  const [tab, setTab] = useState<EditorTab>('prize');
  // 部屋の○を一度でもタップしたら、使い方の案内を消す
  const [tapped, setTapped] = useState(false);
  const [past, setPast] = useState<Room3D[]>([]);
  const [headH, setHeadH] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const handle3d = useRef<Room3DHandle | null>(null);
  const mainOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const accent = mainOshi?.colors[0] ?? T.accent;
  const playing = useSongPlaying(mainOshi?.song);
  useHomeSong(mainOshi, data.songAutoplay !== false && !!data.tutorialDone);
  const room3d = pruneRoom(home.room3d ?? defaultRoom(data.oshis, data.goods ?? [], owned, ['prop-plant', 'prop-bear', 'prop-cake', 'prop-headphone', 'prop-guitar']), data.oshis, data.goods ?? []);
  const w = width - 32;
  const ready = gl === 'ready';
  const deco = ready && editing;
  // 全画面で眺める（3Dは作り直さず、いまの画面をそのまま広げる）
  const full = useViewMode();
  const viewing = full.on && ready;
  useEffect(() => {
    if (viewing) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [viewing]);
  // 模様替えの間と、眺めている間は下のタブを隠して、部屋と飾る物を広く見せる
  useHideTabBar((deco || viewing) && focused);

  // 「戻す」に残すのも、いつも最新の部屋（景品を写している間に別の物を置くことがあるため）
  const now = useRef(room3d);
  useEffect(() => {
    now.current = room3d;
  });
  /** 部屋を変える。いつも最新の部屋から計算するので、景品を画像にする間に置いた物も消えない */
  const change = (fn: (r: Room3D) => Room3D, keep?: boolean) => {
    const before = now.current;
    if (!keep) setPast((p) => [...p.slice(-19), before]);
    update((d) => {
      const h = d.home ?? home;
      return { ...d, home: { ...h, room3d: fn(h.room3d ? pruneRoom(h.room3d, d.oshis, d.goods ?? []) : room3d) } };
    });
  };
  // 景品の絵を作り直して画像が替わったら、「戻す」の記録も新しい画像にする
  const { make, host } = usePrizeArt((from, to) => setPast((p) => p.map((r) => replaceGachaRef(r, from, to))));
  const undo = () => {
    const back = past[past.length - 1];
    if (!back) return;
    setPast((p) => p.slice(0, -1));
    update((d) => ({ ...d, home: { ...(d.home ?? home), room3d: back } }));
  };
  const toggle = () => {
    if (!editing) {
      const oshiId = (data.oshis.find((o) => o.id === data.gacha?.oshiPick) ?? mainOshi)?.id ?? 'ryusei';
      setTab(firstTab(data, oshiId));
      // 空いている場所から始める（最初に置いた物が、いまある物を消さないように）
      setSlot(emptySlots(room3d)[0] ?? 'floor-c');
      setPast([]);
      scroll.current?.scrollTo({ y: 0, animated: false });
      AccessibilityInfo.announceForAccessibility('模様替えを始めます。場所を選んで、飾る物を選びます');
    }
    setEditing((e) => !e);
  };
  // 部屋は、下の棚に使う高さを残した中でいちばん大きく（小さい iPhone でも部屋と棚が同時に見える）
  const roomH = viewing ? height : deco ? Math.max(190, Math.min(w * 1.1, height - headH - insets.bottom - Math.max(320, height * 0.36))) : w * 1.2;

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
    <View style={s.screen} onAccessibilityEscape={viewing ? full.exit : undefined}>
      {viewing ? <FocusStatusBar light hidden /> : null}
      {/* 景品を写す場所。すぐ下の、背景色のある部品の後ろに隠れる */}
      {host}
      <View onLayout={(e) => setHeadH(e.nativeEvent.layout.height)}>
      {viewing ? null : <TabHeader
        title={deco ? '模様替え' : 'マイホーム'}
        right={
          ready ? (
            <>
            {editing ? (
              <Pressable accessibilityRole="button" accessibilityLabel="1つ前に戻す" accessibilityState={{ disabled: !past.length }} disabled={!past.length} hitSlop={12} onPress={undo} style={{ opacity: past.length ? 1 : 0.35, paddingHorizontal: 4, paddingVertical: 7 }}>
                <Text style={{ color: T.accent, fontWeight: '800' }}>戻す</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" hitSlop={12} onPress={toggle} style={{ backgroundColor: editing ? T.accent : T.accentSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 }}>
              <Text style={{ color: editing ? '#fff' : T.accent, fontWeight: '800' }}>{editing ? '完了' : '模様替え'}</Text>
            </Pressable>
            </>
          ) : null
        }
      />}
      </View>
      <ScrollView ref={scroll} scrollEnabled={!deco && !viewing} style={[{ backgroundColor: T.bg }, deco ? { flexGrow: 0, height: roomH + 16 } : { flex: 1 }]} contentContainerStyle={viewing ? undefined : deco ? { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 10 } : [s.content, { paddingBottom: 120 }]}>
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
          <View>
          <LoadBoundary key={attempt} onFail={fail3d}>
            <Suspense fallback={loading}>
              <Room3DView
                room={room3d}
                oshis={data.oshis}
                goods={data.goods ?? []}
                accent={accent}
                playing={playing}
                height={roomH}
                still={still}
                selected={deco && tab !== 'look' ? slot : null}
                onSelect={
                  deco && tab !== 'look'
                    ? (id) => {
                        setSlot(id);
                        setTapped(true);
                      }
                    : undefined
                }
                onFail={fail3d}
                onReady={() => markReady()}
                handle={handle3d}
                session={viewing ? full.session : null}
              />
            </Suspense>
          </LoadBoundary>
          {deco || viewing ? null : <ViewButton onPress={full.enter} />}
          </View>
        )}
        {viewing ? null : deco ? (
          !tapped && tab !== 'look' ? (
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 20, alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', backgroundColor: '#2B2233CC', borderRadius: 999, overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 6, fontSize: 12, fontWeight: '700' }}>
                ○や飾った物をタップで場所を選ぶ
              </Text>
            </View>
          ) : null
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
                ログイン {data.login?.total ?? 0} 日目· 明日のログインボーナスは💎{tomorrowBonus(data.login).dia.toLocaleString('ja-JP')} ›
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {deco ? <Room3DEditor room={room3d} change={change} make={make} selected={slot} onSelect={setSlot} tab={tab} onTab={setTab} bottom={insets.bottom} /> : null}
      <ViewOverlay view={full} />
    </View>
  );
}
