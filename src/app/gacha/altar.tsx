// マイ祭壇（集めたアイテムを棚に飾る）と痛バ（缶バッジをカバンに並べる）
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Image as RNImage, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { FocusStatusBar } from '@/components/focus-status-bar';
import { AltarBackdrop, AltarSwatch, altarLook } from '@/components/gacha/altar-bg';
import { nextFrame, preload } from '@/components/gacha/capture';
import { useGachaFonts, useGachaPick } from '@/components/gacha/hooks';
import { CARD_RATIO, GACHA_IMAGES, GachaItemView, NoPhotoCard, oshiMain, tone, type GachaOshi } from '@/components/gacha/items';
import { Badge } from '@/components/gacha/goods-art';
import { GoodsPhotoList } from '@/components/gacha/goods-photo-editor';
import { StillLoadsScope } from '@/components/item3d';
import { PrizeTile, TILE_FONT_MAX, tileWidth } from '@/components/gacha/prize-tile';
import { OshiChips } from '@/components/gacha/oshi-chips';
import type { StageHandle } from '@/components/gacha3d/kit';
import { Load3DBoundary, use3D } from '@/components/gacha3d/use3d';
import { openView, ViewButton } from '@/components/view-mode';
import { badgeFrac, gachaBagLayout } from '@/lib/bag-layout';
import { altarView, bdayCaptureKey, bdayIdsOfKey } from '@/lib/gacha/altar-view';
import { annivCardLabel } from '@/lib/gacha/anniv-label';
import { ownPhoto, ownPhotos, photoMark } from '@/lib/goods-photo';
import { needsShot, nextShot, type Shot } from '@/lib/image-tries';
import { noPhotoSrc } from '@/lib/oshi-photo';
import { deleteFileQuietly } from '@/lib/photos';
import { ALL_ITEMS, ALTAR_BGS, gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { autoAltar, hasAltarBg, newGachaState, setAltarBg, setAltarFor } from '@/lib/gacha/engine';
import { prizesOf } from '@/lib/room-decor';
import { makeStillLoads } from '@/lib/item3d';
import { useStore } from '@/lib/store';
import { trail } from '@/lib/trail';
import { T } from '@/lib/theme';

const ROWS = ['上の段', '中の段', '下の段'];
const COLS = ['左', 'まん中', '右'];
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

// 3D（three.js）は開いたときに読み込む
const Altar3DView = lazy(() => import('@/components/gacha3d/altar3d'));
const Bag3DView = lazy(() => import('@/components/gacha3d/bag3d'));

const BADGE_RIM3D = { oshi: 'oshi', holo: 'holo', gold: 'gold', aurora: 'aurora' } as const;
const CHARA_UPPER = require('../../../assets/chara/ryusei_upper.jpg');

export default function AltarScreen() {
  const { data, update } = useStore();
  const [fontsLoaded, fontError] = useGachaFonts();
  // フォントが読めない・遅いときも、3秒たったら手元のフォントで写す
  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFontWaitOver(true), 3000);
    return () => clearTimeout(t);
  }, []);
  const fontsReady = fontsLoaded || !!fontError || fontWaitOver;
  const focused = useIsFocused();
  // 祭壇・痛バは推しごと（推しを選ぶと、その推しで当てたグッズが並ぶ。ガチャ・図鑑・交換所と同じ選択）
  const [oshi, setSel] = useGachaPick();
  const oshiId = oshi?.id ?? 'ryusei';
  const g = data.gacha ?? newGachaState();
  // 2Dも3Dも、この1つの結果だけを見る（推しごとの祭壇・背景・缶バッジ）
  const view = altarView(g, oshiId);
  const bg = view.bg;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // ホームの「痛バ」から来たときは、痛バの側から開く（?tab=bag）
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'altar' | 'bag'>(params.tab === 'bag' ? 'bag' : 'altar');
  // 飾りつけ中（下に景品の棚を出す）と、いま選んでいる枠
  const [editing, setEditing] = useState(false);
  const [slot, setSlot] = useState(0);
  const [photoList, setPhotoList] = useState(false);
  const [past, setPast] = useState<(string | null)[][]>([]);
  const [rootH, setRootH] = useState(0);
  const shot = useRef<ComponentRef<typeof View>>(null);
  const stage = useRef<StageHandle | null>(null);
  const v3 = use3D(tab === 'altar' ? 'altar' : 'gacha-bag');
  const altar = view.ids;
  const W = width - 28;
  const c = oshiMain(oshi);
  const heart = g.bagLayout === 'heart';
  const layout = gachaBagLayout(view.badges.length, heart);
  // 誕生日カードの絵（2Dの絵を画像にして、3Dのカード面に貼る）
  const [faces, setFaces] = useState<Record<string, string>>({});
  // 写した絵が3Dで読めなかったら、立体のカードで見せながら写し直す（回数の上限は image-tries.ts）
  const [faceGone, setFaceGone] = useState(0);
  const onFaceGone = useCallback((uri: string) => {
    trail('カードの絵を読めなかった');
    setFaces((f) => Object.fromEntries(Object.entries(f).filter(([, u]) => u !== uri)));
    setFaceGone((n) => n + 1);
  }, [setFaces]);
  // 写し直すのは、飾っている誕生日カード・推しの写真・名前・色・誕生日が変わったときだけ（中身の文字列で比べる）
  const birthday = data.anniversaries.find((a) => a.oshiId === oshiId && a.kind === 'birthday')?.date;
  // 記念日カードの文字（記念日の名前・◯周年）が変わったときも写し直す
  const bdayKey = bdayCaptureKey(oshi, `${birthday ?? ''}|${annivCardLabel(data.gacha?.annivCardText, data.anniversaries, oshiId) ?? ''}|${photoMark(g, oshiId, altar)}`, altar);
  // 写真のない推しは、2Dと同じ「推しの色と頭文字」のカードを画像にして3Dの写真の代わりにする（写すまでは色の板）
  const [noPhotoFace, setNoPhotoFace] = useState<{ key: string; uri: string } | null>(null);
  const faceKey = noPhotoSrc(oshi) && oshi ? `${oshi.id}|${oshi.name}|${oshi.colors[0] ?? ''}` : '';
  // グッズごとに選んだ写真（3Dは画面の外からデータを読めないので、まとめて渡す）
  const goods = ownPhotos(g, oshiId);
  const oshi3D = oshi ? { ...oshi, goods, ...(faceKey && noPhotoFace?.key === faceKey ? { photoUri: noPhotoFace.uri } : {}) } : undefined;

  const deco = editing && tab === 'altar';
  const write = (next: (string | null)[]) => update((d) => ({ ...d, gacha: setAltarFor(d.gacha ?? newGachaState(), oshiId, next) }));
  const setAltar = (next: (string | null)[]) => {
    setPast((p) => [...p.slice(-19), altar]);
    write(next);
  };
  const put = (id: string | null) => {
    trail(id ? '祭壇に置く' : '祭壇から外す');
    Haptics.selectionAsync().catch(() => {});
    const next = [...altar];
    next[slot] = id;
    setAltar(next);
  };
  const start = (at?: number) => {
    const empty = altar.findIndex((x) => !gachaItemById(x ?? undefined));
    setSlot(at ?? (empty >= 0 ? empty : 0));
    setPast([]);
    trail('飾りつけを始めた');
    setEditing(true);
  };
  const undo = () => {
    const back = past[past.length - 1];
    if (!back) return;
    setPast((p) => p.slice(0, -1));
    write(back);
  };
  // 飾りつけ中の見える位置：3Dはいつも全体、平面は選んでいる段が見えるところまで送る
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const flat = !v3.on;
  useEffect(() => {
    if (deco) page.current?.scrollTo({ y: flat ? Math.floor(slot / 3) * (((W - 40) / 3) * 1.4 + 32) : 0, animated: false });
  }, [deco, flat, slot, W]);
  // 飾りつけ中は、下の棚に使う高さを残した中でいちばん大きく見せる
  const trayMin = Math.max(320, height * 0.38) + insets.bottom;
  const stageH = deco ? Math.max(180, Math.min(W * 1.15, (rootH || height - 100) - trayMin)) : W * 1.15;
  // 痛バの3D（ふだんの画面と、眺める画面で同じ物を見せる）
  const bag3D = {
    bg: '#0A1633',
    shape: layout.shape,
    color: tone(c, -0.18),
    trim: tone(c, -0.5),
    glow: c,
    dark: true,
    oshiKey: oshiId,
    points: layout.points,
    badgeD: badgeFrac(layout.shape, layout.size),
    badges: layout.points.map((_, i) => {
      const it = view.badges[i];
      if (!it) return null;
      const own = goods[it.id];
      return { src: own?.photo.small ?? oshi3D?.photoUri ?? noPhotoSrc(oshi3D) ?? CHARA_UPPER, rim: BADGE_RIM3D[it.rim ?? 'oshi'], ...(own ? { crop: own.crop } : {}) };
    }),
  };
  const enjoy = () => {
    if (v3.on) openView(tab === 'altar' ? { kind: 'altar', props: { ids: view.ids, oshi: oshi3D, bg: view.bg, faces } } : { kind: 'bag', props: bag3D });
    else if (tab === 'altar') openView({ kind: 'flat', back: <AltarBackdrop bg={view.bg} color={c} />, node: <Altar ids={view.ids} oshi={oshi} bg={view.bg} selected={null} viewing /> });
    else openView({ kind: 'flat', back: <LinearGradient colors={BAG_BACK} style={fill} />, node: <Bag badges={view.badges} oshi={oshi} heart={heart} viewing /> });
  };
  const save = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) return;
      const uri = v3.on ? await stage.current?.snapshot() : await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!uri) throw new Error('no image');
      await MediaLibrary.Asset.create(uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('保存しました', '写真アプリに保存しました。');
    } catch {
      Alert.alert('保存できませんでした', 'もう一度お試しください。');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#050913' }} onLayout={(e) => setRootH(e.nativeEvent.layout.height)}>
      <Stack.Screen options={{ title: deco ? '祭壇の飾りつけ' : tab === 'altar' ? 'マイ祭壇' : '痛バ', headerStyle: { backgroundColor: '#050913' }, headerTitleStyle: { color: '#FFF', fontWeight: '800' } }} />
      <FocusStatusBar light />
      <ScrollView ref={page} scrollEnabled={!deco || flat} style={deco ? { flexGrow: 0, height: stageH + 14 } : { flex: 1 }} contentContainerStyle={deco ? { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 10 } : { padding: 14, gap: 14, paddingBottom: 60 }}>
        {deco ? null : <OshiChips oshis={data.oshis} value={oshiId} onChange={setSel} />}
        {deco ? null : <View style={{ flexDirection: 'row', backgroundColor: '#FFFFFF14', borderRadius: 12, padding: 3 }}>
          {(['altar', 'bag'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: tab === k ? '#FFFFFF' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', color: tab === k ? '#0A1633' : '#FFFFFFCC' }}>{k === 'altar' ? 'マイ祭壇' : '痛バ'}</Text>
            </Pressable>
          ))}
        </View>}

        {v3.state === 'checking' ? (
          <Loading3D h={W * 1.15} />
        ) : v3.on ? (
          <View>
          <Load3DBoundary key={tab} onFail={v3.fail}>
            <Suspense fallback={<Loading3D h={W * 1.15} />}>
              {tab === 'altar' ? (
                <Altar3DView ids={view.ids} oshi={oshi3D} bg={view.bg} faces={faces} onFaceGone={onFaceGone} width={W} fullHeight={W * 1.15} height={stageH} selected={deco ? slot : null} onFail={v3.fail} onReady={v3.ready} handle={stage} />
              ) : (
                <Bag3DView width={W} height={W * 1.1} {...bag3D} onFail={v3.fail} onReady={v3.ready} handle={stage} />
              )}
            </Suspense>
          </Load3DBoundary>
          {deco ? null : <ViewButton at={tab === 'bag' ? 'top' : 'bottom'} onPress={enjoy} />}
          </View>
        ) : (
          <View>
          <View ref={shot} collapsable={false} style={{ borderRadius: 18, overflow: 'hidden' }}>
            {tab === 'altar' ? <Altar ids={view.ids} oshi={oshi} bg={view.bg} selected={deco ? slot : null} onSlot={(i) => (editing ? setSlot(i) : start(i))} /> : <Bag badges={view.badges} oshi={oshi} heart={heart} />}
          </View>
          {deco ? null : <ViewButton at={tab === 'bag' ? 'top' : 'bottom'} onPress={enjoy} />}
          </View>
        )}
        {v3.on && !deco ? <Text style={{ color: '#FFFFFF88', fontSize: 12, textAlign: 'center' }}>なぞると回転・2本指で拡大・2回タップで正面</Text> : null}
        {v3.on && tab === 'bag' && view.badges.length === 0 ? <Text style={{ color: '#FFFFFFCC', fontWeight: '800', textAlign: 'center' }}>缶バッジを集めて飾ろう</Text> : null}
        {/* 誕生日カードの画像は、この画面にいる間は残す（タブ・2D/3Dを替えても写し直さない）。画面を出ると消す。
            写すのは3Dを表示しているときだけ（2D表示・平面になった端末では写さない） */}
        {bdayKey ? <BdayFaces capKey={bdayKey} gone={faceGone} oshi={oshi} ready={fontsReady && focused && v3.on} onDone={setFaces} /> : null}
        {/* 写し始めるのは3Dが開いてから。写したあとは、タブを替えて確かめている間も残す（写し直さない） */}
        {(v3.on || (v3.state === 'checking' && noPhotoFace)) && faceKey && oshi ? <NoPhotoFace capKey={faceKey} oshi={oshi} onDone={setNoPhotoFace} /> : null}

        {deco ? null : tab === 'altar' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="飾りつける" onPress={() => start()} />
            <Btn label="画像で保存" onPress={save} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label={g.bagLayout === 'heart' ? 'きっちり並べる' : 'ハート型に並べる'} onPress={() => update((d) => ({ ...d, gacha: { ...(d.gacha ?? newGachaState()), bagLayout: g.bagLayout === 'heart' ? 'grid' : 'heart' } }))} />
            <Btn label="画像で保存" onPress={save} />
          </View>
        )}
        {deco || !oshi ? null : (
          <Pressable accessibilityRole="button" onPress={() => setPhotoList(true)} style={({ pressed }) => ({ borderRadius: 999, borderWidth: 1, borderColor: '#BFE3FF99', paddingVertical: 11, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ color: '#BFE3FF', fontWeight: '900' }}>{tab === 'bag' ? '缶バッジの写真を変える' : 'グッズの写真を変える'}</Text>
          </Pressable>
        )}
        {!deco && tab === 'altar' ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>背景</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {ALTAR_BGS.map((b) => {
                const have = hasAltarBg(g, b.id);
                const on = b.id === bg;
                return (
                  <Pressable
                    key={b.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`背景「${b.name}」${have ? '' : '、交換所で買えます'}`}
                    onPress={() => (have ? update((d) => ({ ...d, gacha: setAltarBg(d.gacha ?? newGachaState(), oshiId, b.id) })) : router.push('/gacha/exchange?tab=dia'))}
                    style={{ gap: 4, alignItems: 'center' }}>
                    <View style={{ borderRadius: 12, borderWidth: 2, borderColor: on ? '#FFFFFF' : 'transparent', padding: 2 }}>
                      <AltarSwatch bg={b.id} w={Math.min(110, W / 3.4)} />
                      {have ? null : (
                        <View style={{ position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, borderRadius: 10, backgroundColor: '#0007', alignItems: 'center', justifyContent: 'center' }}>
                          <Text maxFontSizeMultiplier={1.3} style={{ color: '#FFF', fontWeight: '900', fontSize: 12 }}>💎{b.dia}</Text>
                        </View>
                      )}
                    </View>
                    <Text maxFontSizeMultiplier={1.4} style={{ color: on ? '#FFF' : '#FFFFFFAA', fontSize: 11, fontWeight: '700' }}>{b.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        {deco ? null : (
          <Text style={{ color: '#FFFFFF88', fontSize: 12, lineHeight: 18 }}>
            {tab === 'altar' ? 'この推しで当てたグッズを飾れます。マイホームの「模様替え」から3Dの部屋にも飾れます。' : 'この推しで当てた缶バッジを、ダブりも含めて全部並べます。ガチャで缶バッジを集めると、カバンがにぎやかになります。'}
          </Text>
        )}
        {deco ? null : <View3DSwitch state={v3.state} error={v3.error} onChange={v3.set} />}
      </ScrollView>

      {photoList && oshi ? <GoodsPhotoList oshi={oshi} only={tab === 'bag' ? 'badge' : undefined} onClose={() => setPhotoList(false)} /> : null}
      {deco ? (
        <AltarTray
          ids={view.ids}
          prizes={prizesOf(g, oshiId)}
          oshi={oshi}
          slot={slot}
          onSlot={setSlot}
          put={put}
          onAuto={() => setAltar(autoAltar(g, ALL_ITEMS, oshiId))}
          onUndo={past.length ? undo : undefined}
          onDone={() => {
            trail('飾りつけを終えた');
            setEditing(false);
          }}
          bottom={insets.bottom}
        />
      ) : null}
    </View>
  );
}

function Loading3D({ h }: { h: number }) {
  return (
    <View style={{ height: h, borderRadius: 18, backgroundColor: '#07040C', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#FFFFFF99', fontWeight: '700' }}>3Dを準備しています…</Text>
    </View>
  );
}

/**
 * 写真のない推しの「推しの色と頭文字」のカードを画像にする（3Dの写真の代わり）。
 * 推し・名前・色が変わったら写し直し、前の画像と、この部品が消えるときの画像は消す。写せなければ色の板のまま。
 */
function NoPhotoFace({ capKey, oshi, onDone }: { capKey: string; oshi: GachaOshi; onDone: (f: { key: string; uri: string } | null) => void }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    let live = true;
    let uri: string | null = null;
    (async () => {
      await nextFrame();
      await nextFrame();
      if (!live || !ref.current) return;
      uri = await captureRef(ref.current, { format: 'png', quality: 1, result: 'tmpfile', width: 512, height: 512 }).catch(() => null);
      if (!live) return;
      if (uri) onDone({ key: capKey, uri });
    })();
    return () => {
      live = false;
      onDone(null);
      // 3Dが次の画像（または色の板）に替えてから消す
      const old = uri;
      if (old) setTimeout(() => deleteFileQuietly(old), 3000);
    };
  }, [capKey, onDone]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -4000, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View ref={ref} collapsable={false} style={{ width: 256, height: 256 }}>
        <NoPhotoCard oshi={oshi} size={256} />
      </View>
    </View>
  );
}

/**
 * 誕生日カードの絵を画像にする（画面の外で2Dのカードを描いて写す）。
 * - 写すのは capKey（飾っている誕生日カード・推しの写真・名前・色・誕生日）が変わったときだけ
 * - フォントと写真を読み込んでから写す。失敗したら一度だけ写し直す
 * - 写した絵を3Dが読めなかったとき（gone が増えたとき）も、上限まで写し直す
 * - 前の画像ファイルは、新しい画像に替えたときと、この部品が消えるときに消す
 * - 写せないときは何も渡さず、3Dではトレカの形になる
 */
function BdayFaces({ capKey, gone, oshi, ready, onDone }: { capKey: string; gone: number; oshi?: GachaOshi; ready: boolean; onDone: (m: Record<string, string>) => void }) {
  const refs = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  const last = useRef<Shot & { files: Record<string, string> }>({ key: '', gone: 0, shots: 0, files: {} });
  const ids = bdayIdsOfKey(capKey);
  const [stills] = useState(makeStillLoads);
  const { data } = useStore();
  const latest = useRef(data.gacha);
  useEffect(() => {
    latest.current = data.gacha;
  });
  useEffect(() => {
    if (!ready || !needsShot(last.current, capKey, gone)) return;
    let live = true;
    (async () => {
      await preload(oshi, bdayIdsOfKey(capKey).map((id) => ownPhoto(latest.current, oshi?.id, id)));
      // 写真・文字が画面の外のカードに描かれるまで待つ
      await nextFrame();
      await nextFrame();
      await new Promise((r) => setTimeout(r, 250));
      // 立体の絵を読み終えてから写す（読めなければ待ちすぎない）
      await stills.wait(1500);
      await nextFrame();
      const shoot = async () => {
        const out: Record<string, string> = {};
        try {
          for (const id of bdayIdsOfKey(capKey)) {
            const v = refs.current[id];
            if (!v) continue;
            // 3Dのカード面には幅512pxで十分（大きく写すと、iPhoneでは1枚約6.5MBになる）
            const uri = await captureRef(v, { format: 'png', quality: 1, result: 'tmpfile', width: 512, height: 717 });
            if (uri) out[id] = uri;
          }
        } catch (e) {
          // 途中まで写した画像は残さない
          Object.values(out).forEach((u) => deleteFileQuietly(u));
          throw e;
        }
        return out;
      };
      let out: Record<string, string> = {};
      try {
        out = await shoot();
      } catch {
        await new Promise((r) => setTimeout(r, 600));
        try {
          out = await shoot();
        } catch {
          out = {};
        }
      }
      if (!live) {
        Object.values(out).forEach((u) => deleteFileQuietly(u));
        return;
      }
      const old = last.current.files;
      // 入れ物は替えずに中身だけ替える（下の片付けが同じ入れ物を見ているため）
      Object.assign(last.current, nextShot(last.current, capKey, gone), { files: out });
      onDone(out);
      // 3Dが新しい画像に替えてから、前の画像ファイルを消す
      setTimeout(() => Object.values(old).forEach((u) => deleteFileQuietly(u)), 3000);
    })();
    return () => {
      live = false;
    };
  }, [capKey, gone, ready, oshi, onDone, stills]);
  // この部品が消える（画面を出る・誕生日カードを外す）ときは画像も消す
  useEffect(() => {
    const box = last.current;
    return () => {
      Object.values(box.files).forEach((u) => deleteFileQuietly(u));
      box.files = {};
      box.key = '';
      onDone({});
    };
  }, [onDone]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -4000, top: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <StillLoadsScope value={stills}>
      {ids.map((id) => {
        const it = gachaItemById(id);
        return it ? (
          <View
            key={id}
            collapsable={false}
            ref={(r) => {
              refs.current[id] = r;
            }}
            style={{ width: 360, height: 504 }}>
            <GachaItemView item={it} oshi={oshi} w={360} bare still />
          </View>
        ) : null;
      })}
      </StillLoadsScope>
    </View>
  );
}

/** 立体表示のオン・オフ（重い端末や、前回3Dが開けなかったとき用） */
function View3DSwitch({ state, error, onChange }: { state: string; error?: string | null; onChange: (on: boolean) => void }) {
  if (state === 'checking') return null;
  const on = state === 'on';
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      {state === 'broken' ? <Text style={{ color: '#FFFFFF99', fontSize: 12, textAlign: 'center' }}>この端末では前回3Dを開けなかったので、平面で表示しています。下の「3Dをもう一度試す」で開けることがあります。</Text> : null}
      {state === 'broken' && error ? <Text selectable style={{ color: '#FFFFFF66', fontSize: 10, textAlign: 'center' }}>原因: {error}</Text> : null}
      <Pressable accessibilityRole="button" hitSlop={10} onPress={() => onChange(!on)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#FFFFFF33' }}>
        <Text style={{ color: '#BFE3FF', fontWeight: '800', fontSize: 12 }}>{on ? '平面（2D）で表示する' : state === 'broken' ? '3Dをもう一度試す' : '3Dで表示する'}</Text>
      </Pressable>
    </View>
  );
}

/** 飾りつけの下半分：9つの枠から場所を選び、景品をタップするとすぐ飾れる（マイホームの模様替えと同じ使い方） */
function AltarTray({ ids, prizes, oshi, slot, onSlot, put, onAuto, onUndo, onDone, bottom }: { ids: (string | null)[]; prizes: GachaItem[]; oshi?: GachaOshi; slot: number; onSlot: (i: number) => void; put: (id: string | null) => void; onAuto: () => void; onUndo?: () => void; onDone: () => void; bottom: number }) {
  const { width } = useWindowDimensions();
  const inner = width - 28;
  const cw = Math.min(52, (inner - 6 * 4 - 2 * 8) / 9);
  const tw = tileWidth(inner, 8, 78);
  const cur = gachaItemById(ids[slot] ?? undefined);
  const where = `${ROWS[Math.floor(slot / 3)]}・${COLS[slot % 3]}`;
  const putRef = useRef(put);
  useEffect(() => {
    putRef.current = put;
  });
  const onPrize = useCallback((it: GachaItem) => putRef.current(it.id), []);
  return (
    <View style={{ flex: 1, backgroundColor: '#0F1B38', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8, minHeight: 40 }}>
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>
            {where}
          </Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: '#FFFFFFAA', fontWeight: '600', fontSize: 11 }}>
            {cur ? cur.name : '空いています'}
          </Text>
        </View>
        {cur ? <Pill label="外す" a11y={`${where}の${cur.name}を外す`} onPress={() => put(null)} /> : null}
        <Pill label="戻す" a11y="1つ前に戻す" onPress={onUndo} />
        <Pill label="完了" strong onPress={onDone} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {[0, 1, 2].map((row) => (
          <View key={row} style={{ gap: 3 }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[0, 1, 2].map((col) => {
                const i = row * 3 + col;
                const it = gachaItemById(ids[i] ?? undefined);
                const on = i === slot;
                return (
                  <Pressable key={col} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${ROWS[row]}・${COLS[col]}、${it ? it.name : '空き'}`} onPress={() => onSlot(i)} hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }} style={{ width: cw, height: cw * 1.25, borderRadius: 9, borderWidth: 2, borderColor: on ? T.accent : '#FFFFFF26', backgroundColor: on ? '#FF5C9A33' : '#FFFFFF10', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                    {it ? <GachaItemView item={it} oshi={oshi} w={(cw * 1.25 - 8) / CARD_RATIO} bare /> : <Text allowFontScaling={false} style={{ color: '#FFFFFF77', fontSize: 16 }}>＋</Text>}
                  </Pressable>
                );
              })}
            </View>
            <Text maxFontSizeMultiplier={TILE_FONT_MAX} style={{ color: '#FFFFFF88', fontSize: 10, fontWeight: '700', textAlign: 'center' }}>
              {ROWS[row]}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ flex: 1, color: '#FFFFFFCC', fontSize: 12, fontWeight: '700' }}>
          {oshi?.name ?? '推し'}の景品 {prizes.length}種類
        </Text>
        {prizes.length ? <Pill label="おまかせ" a11y="9つの枠を、レアな景品からおまかせで飾り直す" onPress={onAuto} /> : null}
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: bottom + 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {prizes.length === 0 ? <Text style={{ color: '#FFFFFFAA' }}>まだ景品がありません。ガチャで当てると、ここから飾れます。</Text> : null}
        {prizes.map((it) => (
          <PrizeTile key={it.id} dark item={it} oshi={oshi} w={tw} selected={cur?.id === it.id} placed={ids.includes(it.id)} onPress={onPrize} />
        ))}
      </ScrollView>
    </View>
  );
}

function Pill({ label, a11y, strong, onPress }: { label: string; a11y?: string; strong?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y ?? label} accessibilityState={{ disabled: !onPress }} disabled={!onPress} onPress={onPress} hitSlop={5} style={{ borderRadius: 999, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: strong ? T.accent : '#FFFFFF1F', opacity: onPress ? 1 : 0.35 }}>
      <Text maxFontSizeMultiplier={1.4} style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
        {label}
      </Text>
    </Pressable>
  );
}

function Btn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, borderRadius: 999, overflow: 'hidden' }}>
      <LinearGradient colors={['#BFE3FF', '#3FB4FF']} style={{ paddingVertical: 12, alignItems: 'center' }}>
        <Text style={{ color: '#05264F', fontWeight: '900' }}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/* ───────── 祭壇 ───────── */
function Altar({ ids, oshi, bg, selected, onSlot, viewing = false }: { ids: (string | null)[]; oshi?: GachaOshi; bg: string; selected: number | null; onSlot?: (i: number) => void; /** 全画面で眺めているとき。背景と、空いた枠の＋を出さない */ viewing?: boolean }) {
  const { width } = useWindowDimensions();
  const W = width - 28;
  const slot = (W - 40) / 3;
  const c = oshiMain(oshi);
  const look = altarLook(bg);
  return (
    <View style={{ width: W, paddingBottom: 18 }}>
      {viewing ? null : <AltarBackdrop bg={bg} color={c} />}
      {/* 電飾 */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10 }}>
        {Array.from({ length: 11 }, (_, i) => (
          <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i % 2 ? '#FFE9A3' : tone(c, 0.4), shadowColor: i % 2 ? '#FFD36B' : c, shadowOpacity: 1, shadowRadius: 6, marginTop: Math.sin(i / 1.6) * 3 }} />
        ))}
      </View>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ marginTop: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, alignItems: 'flex-end' }}>
            {[0, 1, 2].map((col) => {
              const i = row * 3 + col;
              const it = gachaItemById(ids[i] ?? undefined);
              return (
                <Pressable key={col} accessibilityRole="button" accessibilityLabel={it ? `${it.name}（変更）` : '空いている枠に飾る'} onPress={() => onSlot?.(i)} style={{ width: slot, height: slot * 1.4, alignItems: 'center', justifyContent: 'flex-end' }}>
                  {selected === i ? <View pointerEvents="none" style={{ ...fill, borderRadius: 12, borderWidth: 2.5, borderColor: T.accent }} /> : null}
                  {/* スポットライト */}
                  <LinearGradient colors={['#FFF3D600', '#FFF3D633']} style={{ position: 'absolute', left: slot * 0.1, right: slot * 0.1, top: 0, bottom: 0, borderTopLeftRadius: slot, borderTopRightRadius: slot }} />
                  {it ? (
                    <View style={{ transform: [{ scale: 0.92 }], shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 6, shadowOffset: { width: 0, height: 6 } }}>
                      <GachaItemView item={it} oshi={oshi} w={slot * 0.92} bare stand />
                    </View>
                  ) : viewing ? null : (
                    <View style={{ width: slot * 0.7, height: slot * 0.9, marginBottom: 8, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FFFFFF44', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#FFFFFF66', fontSize: 22 }}>＋</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          {/* 棚板（木目＋手前のふち＋影） */}
          <View style={{ height: 16, marginHorizontal: 4 }}>
            <LinearGradient colors={look.shelf} style={{ height: 7, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
            <LinearGradient colors={look.lip} style={{ height: 9, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 }} />
            <LinearGradient colors={['#00000066', '#00000000']} style={{ height: 10 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/* ───────── 痛バ ───────── */
// ハート型の位置（7×6の格子からハートの内側だけ）
const HEART = (() => {
  const pts: { x: number; y: number }[] = [];
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 7; c++) {
      const x = ((c - 3) / 3.2) * 1.25;
      const y = -((r - 2.2) / 3) * 1.25;
      if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0) pts.push({ x: c, y: r });
    }
  return pts;
})();

const BAG_BACK = ['#1B2A4A', '#0A1633'] as const;
function Bag({ badges, oshi, heart, viewing = false }: { badges: GachaItem[]; oshi?: GachaOshi; heart: boolean; viewing?: boolean }) {
  const { width } = useWindowDimensions();
  const W = width - 28;
  const c = oshiMain(oshi);
  const bodyW = W * 0.88;
  const bodyH = bodyW * 0.92;
  const winW = bodyW * 0.84;
  const winH = bodyH * 0.72;
  const cols = heart ? 7 : 5;
  const d = heart ? winW / 7.2 : winW / 5.3;
  const slots = heart ? HEART.length : Math.floor(winH / (d * 1.04)) * cols;
  const list = badges.slice(0, slots);

  return (
    <View style={{ width: W, height: bodyH + W * 0.42, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 16 }}>
      {viewing ? null : <LinearGradient colors={BAG_BACK} style={fill} />}
      {/* 持ち手（2本）＋ステッチ */}
      {[-1, 1].map((s) => (
        <View key={s} style={{ position: 'absolute', top: W * 0.06, left: W / 2 - bodyW * 0.34 + s * bodyW * 0.08, width: bodyW * 0.68, height: bodyW * 0.62, borderRadius: bodyW * 0.34, borderWidth: bodyW * 0.045, borderColor: tone(c, -0.35) }}>
          <View style={{ ...fill, margin: bodyW * 0.012, borderRadius: bodyW * 0.34, borderWidth: 1, borderColor: '#FFFFFF55', borderStyle: 'dashed' }} />
        </View>
      ))}
      {/* 本体 */}
      <View style={{ width: bodyW, height: bodyH, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 10 } }}>
        <LinearGradient colors={[tone(c, -0.1), tone(c, -0.35), tone(c, -0.5)]} style={{ ...fill, borderRadius: bodyW * 0.06, borderTopLeftRadius: bodyW * 0.03, borderTopRightRadius: bodyW * 0.03 }} />
        {/* 布の織り目 */}
        <RNImage source={GACHA_IMAGES.fabric} resizeMode="repeat" style={{ ...fill, borderRadius: bodyW * 0.06, opacity: 0.45 }} />
        {/* ステッチ */}
        <View style={{ ...fill, margin: bodyW * 0.022, borderRadius: bodyW * 0.045, borderWidth: 1.5, borderColor: '#FFFFFF66', borderStyle: 'dashed' }} />
        {/* ファスナー（カバンの口＝本体の上のふちに沿わせる） */}
        <View style={{ position: 'absolute', top: 0, left: bodyW * 0.03, right: bodyW * 0.03, height: 7, borderRadius: 2, backgroundColor: '#2B2B2B', borderWidth: 2, borderStyle: 'dotted', borderColor: '#D9D9D9' }} />
        <LinearGradient colors={['#F2F2F2', '#9AA0A8', '#D9DEE5']} style={{ position: 'absolute', top: -2, right: bodyW * 0.26, width: 11, height: 23, borderRadius: 4, borderWidth: 1, borderColor: '#5A5F66' }} />
        {/* Dカン */}
        {[0.17, 0.83].map((x) => (
          <LinearGradient key={x} colors={['#FFFFFF', '#B8BEC7', '#7E858F', '#E3E7EC']} style={{ position: 'absolute', top: -bodyW * 0.03, left: bodyW * x - 11, width: 22, height: 16, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderWidth: 1, borderColor: '#5A5F66' }} />
        ))}
        {/* 透明窓（フェルトの台紙＋PVCの反射） */}
        <View style={{ position: 'absolute', left: (bodyW - winW) / 2, top: bodyH * 0.14, width: winW, height: winH, borderRadius: bodyW * 0.04, overflow: 'hidden', borderWidth: 3, borderColor: tone(c, -0.55) }}>
          <LinearGradient colors={[tone(c, 0.72), tone(c, 0.55)]} style={fill} />
          <RNImage source={GACHA_IMAGES.fabric} resizeMode="repeat" style={{ ...fill, opacity: 0.25 }} />
          {list.map((it, i) => {
            const p = heart ? HEART[i] : { x: i % cols, y: Math.floor(i / cols) };
            const ox = (winW - cols * d * 1.0) / 2;
            const oy = heart ? (winH - 6 * d) / 2 : (winH - Math.ceil(slots / cols) * d * 1.04) / 2;
            return (
              <View key={i} style={{ position: 'absolute', left: ox + p.x * d, top: oy + p.y * d * (heart ? 1 : 1.04) }}>
                <Badge item={it} oshi={oshi} d={d * 0.96} />
              </View>
            );
          })}
          {list.length === 0 ? (
            <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ color: `${tone(c, -0.5)}AA`, fontWeight: '800' }}>缶バッジを集めて飾ろう</Text>
            </View>
          ) : null}
          {/* PVCの反射 */}
          <LinearGradient colors={['#FFFFFF55', '#FFFFFF00', '#FFFFFF00', '#FFFFFF22']} locations={[0, 0.3, 0.75, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          <View style={{ position: 'absolute', left: -winW * 0.2, top: winH * 0.1, width: winW * 1.4, height: 10, backgroundColor: '#FFFFFF33', transform: [{ rotate: '-24deg' }] }} />
        </View>
        {/* 底のマチ */}
        <LinearGradient colors={[tone(c, -0.45), tone(c, -0.6)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bodyH * 0.07, borderBottomLeftRadius: bodyW * 0.06, borderBottomRightRadius: bodyW * 0.06 }} />
        <View style={{ position: 'absolute', left: bodyW * 0.04, right: bodyW * 0.04, bottom: bodyH * 0.035, borderTopWidth: 1, borderColor: '#FFFFFF44', borderStyle: 'dashed' }} />
      </View>
    </View>
  );
}
