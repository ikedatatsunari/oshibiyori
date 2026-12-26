import * as MediaLibrary from 'expo-media-library';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack } from 'expo-router';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import type { StageHandle } from '@/components/gacha3d/kit';
import { Load3DBoundary, use3D } from '@/components/gacha3d/use3d';
import { FocusStatusBar } from '@/components/focus-status-bar';
import { FlatViewer, useViewMode, ViewButton, ViewOverlay } from '@/components/view-mode';
import { Button, Chip, Label, s } from '@/components/ui';
import { badgeFrac } from '@/lib/bag-layout';
import { autoFill, filledCount, liveItabag, slotPoints, usage } from '@/lib/itabag';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { GoodsItem, Itabag } from '@/lib/types';

// 3D（three.js）は開いたときに読み込む
const Bag3DView = lazy(() => import('@/components/gacha3d/bag3d'));

const COLORS = ['#FFFFFF', '#FFD1E3', '#1F1F2E', '#BFE3FF', '#D9C9FF', '#FFF1B8', '#10306B', '#FF5C9A'];
const SHAPES: { id: Itabag['shape']; label: string }[] = [
  { id: 'square', label: '四角' },
  { id: 'heart', label: 'ハート' },
  { id: 'round', label: 'まる' },
];
const SIZES: { id: Itabag['size']; label: string }[] = [
  { id: 3, label: '小' },
  { id: 4, label: '中' },
  { id: 5, label: '大' },
  { id: 6, label: '特大' },
];

function Badge({ g, d, selected }: { g?: GoodsItem; d: number; selected: boolean }) {
  if (!g) {
    return <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: 1.5, borderStyle: 'dashed', borderColor: selected ? T.accent : '#9993', backgroundColor: selected ? '#FF5C9A22' : 'transparent' }} />;
  }
  return (
    <View style={{ width: d, height: d, borderRadius: d / 2, padding: d * 0.045, backgroundColor: '#D9D9DE', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 2, shadowOffset: { width: 0, height: 1.5 }, borderWidth: selected ? 2.5 : 0, borderColor: T.accent }}>
      <View style={{ flex: 1, borderRadius: d, overflow: 'hidden', backgroundColor: '#fff' }}>
        <Image source={{ uri: g.imageUri }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
        <LinearGradient colors={['#ffffff88', '#ffffff00', '#ffffff00']} start={{ x: 0.2, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={{ position: 'absolute', inset: 0 }} />
      </View>
    </View>
  );
}

/** 窓の形（ハートは円2つと回した四角で作る） */
function Window({ shape, w, children }: { shape: Itabag['shape']; w: number; children: React.ReactNode }) {
  const glass = '#FFFFFFCC';
  const edge = { borderWidth: 3, borderColor: '#FFFFFF' };
  let bg: React.ReactNode;
  if (shape === 'square') bg = <View style={[{ position: 'absolute', inset: 0, borderRadius: w * 0.06, backgroundColor: glass }, edge]} />;
  else if (shape === 'round') bg = <View style={[{ position: 'absolute', inset: 0, borderRadius: w / 2, backgroundColor: glass }, edge]} />;
  else {
    const c = w * 0.56;
    bg = (
      <View style={{ position: 'absolute', inset: 0 }}>
        <View style={{ position: 'absolute', width: c, height: c, borderRadius: c / 2, left: w * 0.02, top: w * 0.04, backgroundColor: glass }} />
        <View style={{ position: 'absolute', width: c, height: c, borderRadius: c / 2, right: w * 0.02, top: w * 0.04, backgroundColor: glass }} />
        <View style={{ position: 'absolute', width: w * 0.62, height: w * 0.62, left: w * 0.19, top: w * 0.2, backgroundColor: glass, transform: [{ rotate: '45deg' }], borderRadius: w * 0.04 }} />
      </View>
    );
  }
  return (
    <View style={{ width: w, height: w }}>
      {bg}
      {children}
    </View>
  );
}

export default function ItabagScreen() {
  const { data, update } = useStore();
  const { width, height } = useWindowDimensions();
  const goods = data.goods ?? [];
  // 消したグッズが置かれたままなら空きとして扱う（以前の版で消したもの）
  const bag = liveItabag(data.itabag, goods);
  const pts = slotPoints(bag.shape, bag.size);
  const slots = bag.slots;
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const stage = useRef<StageHandle | null>(null);
  const v3 = use3D();
  // 全画面で眺める（3Dは作り直さず、いまの画面をそのまま広げる）
  const full = useViewMode();
  const viewing = full.on;
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (viewing) page.current?.scrollTo({ y: 0, animated: false });
  }, [viewing]);
  const mainOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const accent = mainOshi?.colors[0] ?? T.accent;
  // 変更は、画面に描いたときではなく、その場の最新の痛バに足す（続けて置いたとき前の分が消えないように）
  const set = (p: Partial<Itabag> | ((cur: Itabag) => Partial<Itabag>)) =>
    update((d) => {
      const cur = liveItabag(d.itabag, d.goods ?? []);
      return { ...d, itabag: { ...cur, ...(typeof p === 'function' ? p(cur) : p) } };
    });
  const used = usage(slots);
  const filled = filledCount(slots);
  const W = width - 32;
  // 3Dのときは下の配置図を小さめにする（タップして入れ替える用）
  const win = W * (v3.on ? 0.56 : 0.72);
  /** 2Dのカバンの幅（3Dのときは配置図として小さく） */
  const B = v3.on ? W * 0.78 : W;
  const d = (win / (bag.shape === 'square' ? bag.size : bag.size + 2)) * (bag.shape === 'square' ? 0.9 : 1.02);
  const dark = ['#1F1F2E', '#10306B'].includes(bag.color);

  const relayout = (p: Partial<Itabag>) => {
    const next = { ...bag, ...p };
    const n = slotPoints(next.shape, next.size).length;
    set({ ...p, slots: autoFill(goods, n) });
    setSel(null);
  };

  const save = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      setSel(null);
      const uri = v3.on ? await stage.current?.snapshot() : await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!uri) throw new Error('no image');
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', '痛バのイメージ画像を写真に保存しました。');
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    }
  };

  if (!goods.length) {
    return (
      <View style={[s.screen, { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }]}>
        <Text style={{ fontSize: 56 }}>👜</Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>缶バッジを撮ってグッズに登録すると、{'\n'}痛バの配置を試せます。</Text>
        <Button title="📷 缶バッジを撮る" onPress={() => router.push({ pathname: '/goods/edit', params: { preset: '缶バッジ' } })} />
      </View>
    );
  }

  /** 平面のカバン。眺めている間は、空いた場所の点線を出さない */
  const bagFlat = (
    <>
        {/* 持ち手 */}
        <View style={{ position: 'absolute', top: 8, width: B * 0.46, height: B * 0.36, borderWidth: B * 0.035, borderColor: bag.color, borderRadius: B * 0.2, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3 }} />
        <View style={{ width: B * 0.92, paddingVertical: B * 0.07, borderRadius: B * 0.07, backgroundColor: bag.color, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, borderWidth: 1, borderColor: '#0001' }}>
          <Window shape={bag.shape} w={win}>
            {pts.map((p, i) => {
              const g = goods.find((x) => x.id === slots[i]);
              return (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={g ? `${g.name}の位置` : '空いている位置'} onPress={() => setSel(sel === i ? null : i)} style={{ position: 'absolute', left: p.x * win - d / 2, top: p.y * win - d / 2 }}>
                  {viewing && !g ? null : <Badge g={g} d={d} selected={!viewing && sel === i} />}
                </Pressable>
              );
            })}
          </Window>
          <Text style={{ marginTop: 10, color: dark ? '#fff8' : '#0005', fontSize: 11, fontWeight: '700' }}>推し日和</Text>
        </View>
    </>
  );

  return (
    <View style={s.screen} onAccessibilityEscape={viewing ? full.exit : undefined}>
    <Stack.Screen options={{ headerShown: !viewing, gestureEnabled: !viewing, autoHideHomeIndicator: viewing }} />
    <FocusStatusBar light={false} hidden={viewing} />
    <ScrollView ref={page} scrollEnabled={!viewing} style={{ flex: 1 }} contentContainerStyle={viewing ? undefined : [s.content, { paddingBottom: 60 }]}>
      {v3.state === 'checking' ? (
        <View style={{ height: W * 1.05, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={s.sub}>3Dを準備しています…</Text>
        </View>
      ) : v3.on ? (
        <>
          <View>
          <Load3DBoundary onFail={v3.fail}>
            <Suspense
              fallback={
                <View style={{ height: W * 1.05, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={s.sub}>3Dを準備しています…</Text>
                </View>
              }>
              <Bag3DView
                height={viewing ? height : W * 1.05}
                bg={T.bg}
                shape={bag.shape}
                color={bag.color}
                trim={accent}
                glow={accent}
                dark={false}
                points={pts}
                badgeD={badgeFrac(bag.shape, bag.size)}
                badges={slots.map((id) => {
                  const g = goods.find((x) => x.id === id);
                  return g ? { src: g.imageUri, rim: 'silver' } : null;
                })}
                selected={viewing ? null : sel}
                onFail={v3.fail}
                onReady={v3.ready}
                handle={stage}
                session={full.session}
              />
            </Suspense>
          </Load3DBoundary>
          {viewing ? null : <ViewButton at="top" onPress={full.enter} />}
          </View>
          {viewing ? null : <>
          <Text style={[s.sub, { textAlign: 'center', fontSize: 12 }]}>なぞると回転・2本指で拡大・2回タップで正面</Text>
          <Label>配置（缶バッジをタップして入れ替え）</Label>
          </>}
        </>
      ) : null}
      {viewing ? null : <>
      <View>
      <View ref={ref} collapsable={false} style={{ width: W, alignItems: 'center', paddingTop: B * 0.16, paddingBottom: 18, backgroundColor: T.bg }}>
        {bagFlat}
      </View>
      {v3.state === 'checking' || v3.on ? null : <ViewButton at="top" onPress={full.enter} />}
      </View>

      <Text style={{ textAlign: 'center', color: T.text, fontWeight: '800' }}>
        {pts.length}個中 {filled}個{filled < pts.length ? ` · あと${pts.length - filled}個で埋まります` : ' · 完成！'}
      </Text>

      {sel !== null ? (
        <View style={{ gap: 8 }}>
          <Label>この位置に置く缶バッジ</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            <Pressable accessibilityRole="button" onPress={() => set((cur) => ({ slots: cur.slots.map((x, i) => (i === sel ? null : x)) }))} style={{ alignItems: 'center', width: 64, gap: 4 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderStyle: 'dashed', borderColor: T.sub, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: T.sub }}>✕</Text>
              </View>
              <Text style={{ fontSize: 10, color: T.text }}>外す</Text>
            </Pressable>
            {goods.map((g) => {
              const n = used.get(g.id) ?? 0;
              return (
                <Pressable key={g.id} accessibilityRole="button" accessibilityLabel={`${g.name}を置く`} onPress={() => set((cur) => ({ slots: cur.slots.map((x, i) => (i === sel ? g.id : x)) }))} style={{ alignItems: 'center', width: 64, gap: 4 }}>
                  <Badge g={g} d={52} selected={slots[sel] === g.id} />
                  <Text numberOfLines={1} style={{ fontSize: 10, color: n > g.count ? T.danger : T.text }}>
                    {n}/{g.count}個
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {[...used].some(([id, n]) => n > (goods.find((g) => g.id === id)?.count ?? 0)) ? <Text style={{ color: T.danger, fontSize: 12 }}>持っている数より多く置いているグッズがあります（赤字）。買い足す数の目安にどうぞ。</Text> : null}
        </View>
      ) : (
        <Text style={[s.sub, { textAlign: 'center' }]}>缶バッジをタップすると入れ替えられます</Text>
      )}

      <Label>窓の形</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SHAPES.map((x) => (
          <Chip key={x.id} label={x.label} selected={bag.shape === x.id} onPress={() => relayout({ shape: x.id })} />
        ))}
      </View>
      <Label>大きさ</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SIZES.map((x) => (
          <Chip key={x.id} label={x.label} selected={bag.size === x.id} onPress={() => relayout({ size: x.id })} />
        ))}
      </View>
      <Label>バッグの色</Label>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {COLORS.map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={`色 ${c}`} onPress={() => set({ color: c })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: bag.color === c ? 3 : 1, borderColor: bag.color === c ? T.accent : '#0002' }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button title="自動で並べる" kind="secondary" onPress={() => relayout({})} />
        </View>
        <View style={{ flex: 1 }}>
          <Button title="画像で保存" onPress={save} />
        </View>
      </View>
      {v3.state !== 'checking' ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          {v3.state === 'broken' ? <Text style={[s.sub, { fontSize: 12, textAlign: 'center' }]}>この端末では前回3Dを開けなかったので、平面で表示しています。下の「3Dをもう一度試す」で開けることがあります。</Text> : null}
          {v3.state === 'broken' && v3.error ? <Text selectable style={[s.sub, { fontSize: 10, textAlign: 'center' }]}>原因: {v3.error}</Text> : null}
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => v3.set(!v3.on)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#0002' }}>
            <Text style={{ color: T.accent, fontWeight: '800', fontSize: 12 }}>{v3.on ? '平面（2D）で表示する' : v3.state === 'broken' ? '3Dをもう一度試す' : '3Dで表示する'}</Text>
          </Pressable>
        </View>
      ) : null}
      </>}
    </ScrollView>
    {full.session && !v3.on && v3.state !== 'checking' ? (
      <FlatViewer session={full.session} back={<View style={{ position: 'absolute', inset: 0, backgroundColor: T.bg }} />}>
        <View style={{ width: W, alignItems: 'center', paddingTop: B * 0.16, paddingBottom: 18 }}>{bagFlat}</View>
      </FlatViewer>
    ) : null}
    <ViewOverlay view={full} flat={!v3.on} />
    </View>
  );
}
