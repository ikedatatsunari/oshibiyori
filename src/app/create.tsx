import * as MediaLibrary from 'expo-media-library';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, PixelRatio, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { ItemIcon, ItemImg } from '@/components/decor';
import { ART_BACKGROUNDS, ART_EFFECTS, ArtTile } from '@/components/decor-art';
import { Live3D } from '@/components/item3d';
import { fontStyle, TemplateThumb, TemplateView, type TemplateHandle } from '@/components/templates';
import { TEXT_COLORS, TEXT_LOOKS, TextLayers, type TextLayer } from '@/components/text-layers';
import { Button, Chip, s } from '@/components/ui';
import { upcoming } from '@/lib/dates';
import { FONT_SAMPLES } from '@/lib/font-samples';
import { useAppFont } from '@/lib/fonts';
import { itemById, itemImage, ITEMS, ownedItemIds, RARITY, type Item, type Rarity } from '@/lib/items';
import { deleteFileQuietly, storeHeroImage } from '@/lib/photos';
import { askReviewAtGoodMoment } from '@/lib/review';
import { useOshi, useStore } from '@/lib/store';
import { exportOwned, exportScale, FONTS, movePhoto, ownedFirst, PHOTO_VIEW, templateDef, TEMPLATES, trialIds, type PhotoView, type TemplateKind } from '@/lib/studio';
import { T } from '@/lib/theme';

let stampSeq = 0;
/** スタンプを置く位置と傾きを少しずつずらす */
function nextStamp(img: string, w: number): TextLayer {
  const n = stampSeq++;
  const jitter = ((n * 37) % 100) / 100;
  return { id: `st-${Date.now()}-${n}`, text: '', img, x: 0.3 + jitter * 0.4, y: 0.3 + (((n * 61) % 100) / 100) * 0.4, size: Math.round(w / 9), color: '#FFFFFF', look: 'plain', r: Math.round(jitter * 30 - 15) };
}

const TABS = [
  { id: 'template', label: 'テンプレート' },
  { id: 'photo', label: '写真・日付' },
  { id: 'bg', label: '背景' },
  { id: 'fx', label: 'エフェクト' },
  { id: 'frame', label: 'フレーム' },
  { id: 'font', label: 'フォント' },
  { id: 'stamp', label: 'スタンプ' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const RANK: Record<Rarity, number> = { UR: 0, SSR: 1, SR: 2, R: 3 };

export default function Create() {
  const params = useLocalSearchParams<{ oshiId: string; anniversaryId?: string }>();
  const oshi = useOshi(params.oshiId);
  const { ready, data, all, update } = useStore();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // 登録した記念日＋直近のキリ番（通知から来たキリ番も含める）
  const today = useMemo(() => new Date(), []);
  const nextMs = upcoming(all.filter((a) => a.milestone && a.oshiId === params.oshiId), today).slice(0, 2).map((x) => x.anniversary);
  const fromParam = all.find((a) => a.id === params.anniversaryId && a.milestone);
  const mine = [
    ...data.anniversaries.filter((a) => a.oshiId === params.oshiId),
    ...nextMs,
    ...(fromParam && !nextMs.includes(fromParam) ? [fromParam] : []),
  ];
  const [annId, setAnnId] = useState<string | undefined>(params.anniversaryId || mine[0]?.id);
  const [tab, setTab] = useState<Tab>('template');
  // 選ぶまでは、ガチャで「装備」したテンプレート（なければお祝い）。通知から開いた直後は保存データがまだ無いので、毎回ここで決める
  const [kindPick, setKind] = useState<TemplateKind | null>(null);
  const kind = kindPick ?? TEMPLATES.find((t) => t.item && t.item === data.studioTemplate)?.kind ?? 'celebrate';
  // 作った画像の右下に小さくアプリ名を入れる（投稿を見た人がアプリを知る入口。オフにもできる）
  const [credit, setCredit] = useState(true);
  const [font, setFont] = useState('default');
  // 選んだフォントだけを読み込む（読み込み前は標準フォントで表示）
  const shownFont = useAppFont(font);
  const [photo, setPhoto] = useState<PhotoView>(PHOTO_VIEW);
  const [busy, setBusy] = useState(false);
  const ref = useRef<TemplateHandle>(null);
  // テンプレの上に直接打ち込む文字
  const [texts, setTexts] = useState<TextLayer[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // フレーム・背景・エフェクト（'' はなし・おまかせ。undefined は推しの飾り付けのまま）
  const [frame, setFrame] = useState<string | undefined>(undefined);
  const [bgPick, setBgPick] = useState<string | undefined>(undefined);
  const [fxPick, setFxPick] = useState<string | undefined>(undefined);
  const owned = useMemo(() => new Set(ownedItemIds(data)), [data]);
  const frameId = frame ?? oshi?.decor?.frame;
  const bgId = bgPick ?? oshi?.decor?.background;
  const fxId = fxPick ?? oshi?.decor?.effect;
  // 中身が同じなら同じ物を渡す（見本28枚を、文字を動かすたびに描き直さない）
  const shown = useMemo(() => oshi && { ...oshi, decor: { ...oshi.decor, frame: frameId || undefined, background: bgId || undefined, effect: fxId || undefined } }, [oshi, frameId, bgId, fxId]);

  // まだ持っていない物は「お試し」で見られる。画像にするのは、当てるか交換してから
  const def = templateDef(kind);
  const trying = trialIds([def.item, FONTS.find((f) => f.id === font)?.item, frameId, bgId, fxId === 'none' ? undefined : fxId], owned)
    .map((id) => itemById(id))
    .filter((i): i is Item => !!i);
  // 書き出しの途中で選び直されても分かるように、いま画面に出ている物を控えておく
  const tryingNow = useRef(trying);
  useLayoutEffect(() => {
    tryingNow.current = trying;
  });

  if (!oshi || !shown) {
    // 通知などから、もういない推しの画面を開いたとき
    if (!ready) return null;
    return (
      <View style={[s.screen, s.content, { alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
        <Text style={s.sub}>この推しは見つかりませんでした</Text>
        <Button title="もどる" kind="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  /** 持っている物が先、まだの物はレア度の高い順 */
  const ofType = (type: Item['type'], ok: (i: Item) => boolean = () => true) => {
    const list = ITEMS.filter((i) => i.type === type && ok(i));
    return [...list.filter((i) => owned.has(i.id)), ...list.filter((i) => !owned.has(i.id)).sort((a, b) => RANK[a.rarity] - RANK[b.rarity])];
  };
  const stamps = ITEMS.filter((i) => (i.type === 'sticker' || i.type === 'prop') && owned.has(i.id) && itemImage(i));

  const cur = texts.find((x) => x.id === sel);
  const anniversary = mine.find((a) => a.id === annId);

  const seeGacha = () => router.push({ pathname: '/gacha', params: { series: tryingNow.current[0]?.series ?? 'deco' } });
  const clearTrial = () => {
    if (def.item && !owned.has(def.item)) setKind('celebrate');
    if (trying.some((i) => i.type === 'font')) setFont('default');
    if (trying.some((i) => i.type === 'frame')) setFrame('');
    if (trying.some((i) => i.type === 'background')) setBgPick('');
    if (trying.some((i) => i.type === 'effect')) setFxPick('');
  };

  // 書き出しは決めた細かさ（def.px）になる大きさで描き、画面にはそれを縮めて見せる
  const k = exportScale(def, PixelRatio.get());
  const W = def.size.w * k;
  const H = def.size.h * k;
  const areaH = Math.max(230, Math.min(height * 0.46, 470));
  const scale = Math.min((width - 32) / W, (areaH - 20) / H);

  const addStamp = (img: string) => {
    const l = nextStamp(img, def.size.w);
    setTexts((list) => [...list, l]);
    setSel(l.id);
    setEditing(null);
  };
  const patch = (p: Partial<TextLayer>) => setTexts((l) => l.map((x) => (x.id === sel ? { ...x, ...p } : x)));

  /** 画像にする。お試し中の物があれば、何もせずガチャへ案内して null を返す。allow は書き出す前の許可の確認 */
  const capture = (allow?: () => Promise<boolean>) =>
    exportOwned({
      trying: () => tryingNow.current,
      guide: () =>
        Alert.alert('お試し中の物があります', `${tryingNow.current.map((i) => i.name).join('、')}は、ガチャで当てるか、かけらで交換すると画像にできます。`, [
          { text: 'とじる', style: 'cancel' },
          { text: 'ガチャを見る', onPress: seeGacha },
        ]),
      prepare: async () => {
        if (allow && !(await allow())) return false;
        // 選択枠や入力欄が写らないよう外してから書き出す
        setSel(null);
        setEditing(null);
        setTexts((l) => l.filter((x) => x.img || x.text.trim()));
        await new Promise((r) => setTimeout(r, 120));
        return true;
      },
      shoot: () => captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' }),
    });

  const setAsHome = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      if (!uri) return;
      const saved = await storeHeroImage(oshi.id, uri);
      const prev = oshi.heroUri;
      update((d) => ({ ...d, homeOshiId: oshi.id, oshis: d.oshis.map((o) => (o.id === oshi.id ? { ...o, heroUri: saved } : o)) }));
      deleteFileQuietly(prev);
      Alert.alert('ホームの写真にしました', '元に戻すときは、ホームの写真の「✎ 編集」から選べます。', [
        { text: 'ホームを見る', onPress: () => router.navigate('/') },
        { text: 'OK', style: 'cancel' },
      ]);
    } catch {
      Alert.alert('設定できませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const uri = await capture(async () => {
        // 写真への「追加のみ」の許可。ライブラリ全体の閲覧許可は求めない
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (!perm.granted) Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return perm.granted;
      });
      if (!uri) return;
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', kind === 'wallpaper' || kind === 'ryusei-wall' ? '写真アプリから壁紙に設定できます。' : '写真アプリに保存しました。');
      askReviewAtGoodMoment(data.login?.total ?? 0);
    } catch {
      Alert.alert('保存に失敗しました', 'もう一度お試しください。');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      if (!uri) return;
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
      askReviewAtGoodMoment(data.login?.total ?? 0);
    } catch {
      // キャンセル時も含め何もしない
    } finally {
      setBusy(false);
    }
  };

  const full = def.full ? <Text style={[s.sub, { textAlign: 'center' }]}>「{def.label}」は写真や場面が全面なので、背景は見えません</Text> : null;

  const panel: Record<Tab, ReactNode> = {
    template: (
      <Row>
        {ownedFirst(TEMPLATES, owned).map((t) => {
          const it = itemById(t.item);
          return (
            <Tile key={t.kind} label={t.label} selected={kind === t.kind} item={it} locked={!!it && !owned.has(it.id)} onPress={() => setKind(t.kind)} h={104}>
              <TemplateThumb kind={t.kind} oshi={shown} w={tileWidth(width) - 4} h={100} anniversary={anniversary} today={today} photo={photo} />
            </Tile>
          );
        })}
      </Row>
    ),
    photo: (
      <View style={{ gap: 14 }}>
        {oshi.photoUri || oshi.cutoutUri ? (
          <View style={{ gap: 8 }}>
            <Text style={s.label}>写真の位置と大きさ</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([['↑', { y: -0.25 }, '写真の上のほうを見せる'], ['↓', { y: 0.25 }, '写真の下のほうを見せる'], ['←', { x: -0.25 }, '写真の左のほうを見せる'], ['→', { x: 0.25 }, '写真の右のほうを見せる'], ['＋ 寄る', { zoom: 0.15 }, '写真を大きくする'], ['− 引く', { zoom: -0.15 }, '写真を小さくする']] as const).map(([t, d, hint]) => (
                <Pressable key={t} accessibilityRole="button" accessibilityLabel={hint} onPress={() => setPhoto((v) => movePhoto(v, d))} style={({ pressed }) => [s.chip, { minWidth: 46, minHeight: 40, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 }]}>
                  <Text style={{ color: T.text, fontWeight: '700' }}>{t}</Text>
                </Pressable>
              ))}
              <Chip label="もどす" selected={false} onPress={() => setPhoto(PHOTO_VIEW)} />
            </View>
          </View>
        ) : (
          <Text style={s.sub}>推しの写真を登録すると、テンプレートに写真が入ります。</Text>
        )}
        <View style={{ gap: 8 }}>
          <Text style={s.label}>記念日</Text>
          {mine.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {mine.map((a) => (
                <Chip key={a.id} label={a.title} selected={annId === a.id} onPress={() => setAnnId(a.id)} />
              ))}
              <Chip label="入れない" selected={!anniversary} onPress={() => setAnnId(undefined)} />
            </View>
          ) : (
            <Text style={s.sub}>記念日を登録すると、日付やカウントダウンが自動で入ります。</Text>
          )}
        </View>
        <View style={{ flexDirection: 'row' }}>
          <Chip label={`${credit ? '✓ ' : ''}右下に「推し日和」を入れる`} selected={credit} onPress={() => setCredit((c) => !c)} />
        </View>
      </View>
    ),
    bg: (
      <View style={{ gap: 8 }}>
        <Row>
          <Tile label={def.full ? 'なし' : 'おまかせ'} selected={!bgId} onPress={() => setBgPick('')}>
            <Text style={{ fontSize: 22 }}>🎨</Text>
          </Tile>
          {ofType('background', (i) => ART_BACKGROUNDS.includes(i.id)).map((b) => (
            <Tile key={b.id} label={b.name} item={b} locked={!owned.has(b.id)} selected={bgId === b.id} onPress={() => setBgPick(b.id)}>
              <ArtTile id={b.id} kind="background" size={tileWidth(width) - 5} colors={b.tint ? oshi.colors : b.colors} />
            </Tile>
          ))}
        </Row>
        {full}
      </View>
    ),
    fx: (
      <Row>
        {/* おまかせ: テンプレートに合わせた小さなきらめき / なし: 何も入れない */}
        <Tile label="おまかせ" selected={!fxId} onPress={() => setFxPick('')}>
          <Text style={{ fontSize: 22 }}>✨</Text>
        </Tile>
        <Tile label="なし" selected={fxId === 'none'} onPress={() => setFxPick('none')}>
          <Text style={{ fontSize: 22, color: T.sub }}>∅</Text>
        </Tile>
        {ofType('effect', (i) => ART_EFFECTS.includes(i.id)).map((f) => (
          <Tile key={f.id} label={f.name} item={f} locked={!owned.has(f.id)} selected={fxId === f.id} onPress={() => setFxPick(f.id)}>
            <ArtTile id={f.id} kind="effect" size={tileWidth(width) - 5} colors={oshi.colors} />
          </Tile>
        ))}
      </Row>
    ),
    frame: (
      <Row>
        <Tile label="なし" selected={!frameId} onPress={() => setFrame('')}>
          <Text style={{ fontSize: 22, color: T.sub }}>∅</Text>
        </Tile>
        {ofType('frame').map((f) => (
          <Tile key={f.id} label={f.name} item={f} locked={!owned.has(f.id)} selected={frameId === f.id} onPress={() => setFrame(f.id)}>
            <ItemIcon item={f} size={60} />
          </Tile>
        ))}
      </Row>
    ),
    font: (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {ownedFirst(FONTS, owned).map((f) => {
          const it = itemById(f.item);
          const locked = !!it && !owned.has(it.id);
          const on = font === f.id;
          const sample = FONT_SAMPLES[f.id];
          return (
            <Pressable key={f.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`フォント ${f.label}${locked ? '（お試し。ガチャで当たります）' : ''}`} onPress={() => setFont(f.id)} style={{ width: (width - 32 - 16) / 3, height: 62, borderRadius: 14, borderWidth: 2, borderColor: on ? T.accent : T.line, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center' }}>
              {sample ? <Image source={sample.chip} tintColor={T.text} contentFit="contain" style={{ width: 76, height: 30 }} /> : <Text allowFontScaling={false} style={[{ fontSize: 22, lineHeight: 30, color: T.text }, fontStyle(f.id)]}>推し活</Text>}
              <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: 10, color: on ? T.accent : T.sub, fontWeight: '700' }}>{f.label}</Text>
              {it ? <Rare r={it.rarity} locked={locked} /> : null}
            </Pressable>
          );
        })}
      </View>
    ),
    stamp: (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {stamps.map((st) => (
            <Pressable key={st.id} accessibilityRole="button" accessibilityLabel={`スタンプ ${st.name}を追加`} onPress={() => addStamp(itemImage(st)!)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
              <ItemImg name={itemImage(st)} size={48} />
            </Pressable>
          ))}
        </View>
        <Text style={s.sub}>タップで追加、画像の上でドラッグして動かせます。ガチャの「きせかえ」で増えます。</Text>
      </View>
    ),
  };

  return (
    <View style={s.screen}>
      {/* 仕上がりはいつも見えるところに置き、下の道具だけを動かす */}
      <View style={{ height: areaH, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFE6EE' }}>
        <View style={{ width: W * scale, height: H * scale, borderRadius: 10, shadowColor: '#5A3A50', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }}>
          <View style={{ width: W * scale, height: H * scale, borderRadius: 10, overflow: 'hidden' }}>
            <View style={{ width: W, height: H, transform: [{ scale }], transformOrigin: 'top left' }}>
              {/* 書き出すあいだは、立体の物をいちばんきれいな瞬間で止める */}
              <Live3D on={!busy}>
              <TemplateView ref={ref} kind={kind} oshi={shown} anniversary={anniversary} today={today} font={shownFont} k={k} photo={photo}>
                <TextLayers
                  width={W}
                  height={H}
                  k={k}
                  scale={scale}
                  layers={texts}
                  selected={sel}
                  editing={editing}
                  font={fontStyle(shownFont)}
                  onChange={setTexts}
                  onSelect={setSel}
                  onEdit={setEditing}
                />
                {credit ? (
                  <Text pointerEvents="none" allowFontScaling={false} style={{ position: 'absolute', right: W * 0.025, bottom: H * 0.01, fontSize: Math.max(8, def.size.w * 0.025) * k, fontWeight: '800', color: '#FFFFFF', opacity: 0.85, textShadowColor: '#00000088', textShadowRadius: 3 * k }}>
                    推し日和
                  </Text>
                ) : null}
              </TemplateView>
              </Live3D>
            </View>
            {trying.length ? (
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', opacity: 0.62, fontSize: 30, fontWeight: '900', letterSpacing: 6, transform: [{ rotate: '-18deg' }], textShadowColor: '#000A', textShadowRadius: 5 }}>お試し</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {cur ? (
        <View style={{ padding: 14, gap: 10, flex: 1 }}>
          {!cur.img ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9 }}>
                {[...new Set([...TEXT_COLORS, ...oshi.colors.map((c) => c.toUpperCase())])].map((c) => (
                  <Pressable key={c} accessibilityRole="button" accessibilityState={{ selected: cur.color === c }} accessibilityLabel={`文字の色 ${c}`} hitSlop={4} onPress={() => patch({ color: c })} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: cur.color === c ? 3 : 1, borderColor: cur.color === c ? T.accent : '#0003' }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TEXT_LOOKS.map((x) => (
                  <Chip key={x.id} label={x.label} selected={cur.look === x.id} onPress={() => patch({ look: x.id })} />
                ))}
              </View>
            </>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="小さく" selected={false} onPress={() => patch({ size: Math.max(10, cur.size - 4) })} />
            <Chip label="大きく" selected={false} onPress={() => patch({ size: Math.min(110, cur.size + 4) })} />
            <Chip label="↻ 回す" selected={false} onPress={() => patch({ r: ((cur.r ?? 0) + 15) % 360 })} />
            {cur.img ? null : <Chip label="✎ 文字を直す" selected={false} onPress={() => setEditing(cur.id)} />}
            <Chip
              label="🗑 消す"
              selected={false}
              onPress={() => {
                setTexts((l) => l.filter((x) => x.id !== cur.id));
                setSel(null);
                setEditing(null);
              }}
            />
            <Chip
              label="完了"
              selected
              onPress={() => {
                setSel(null);
                setEditing(null);
              }}
            />
          </View>
        </View>
      ) : (
        <>
          <View style={{ borderBottomWidth: 1, borderColor: T.line, backgroundColor: T.card }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 8 }}>
              {TABS.map((t) => (
                <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: tab === t.id }} onPress={() => setTab(t.id)} style={{ paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: 3, borderColor: tab === t.id ? T.accent : 'transparent' }}>
                  <Text maxFontSizeMultiplier={1.4} style={{ color: tab === t.id ? T.accent : T.sub, fontWeight: '800', fontSize: 13 }}>{t.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
            {panel[tab]}
            <Text style={[s.sub, { fontSize: 12, textAlign: 'center' }]}>画像をタップすると、好きな場所に文字を入れられます</Text>
          </ScrollView>
        </>
      )}

      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: Math.max(12, insets.bottom), gap: 8, borderTopWidth: 1, borderColor: T.line, backgroundColor: T.card }}>
        {trying.length ? (
          <>
            <Text style={{ color: T.text, fontSize: 12, lineHeight: 17, fontWeight: '600' }}>
              お試し中：{trying.map((i) => `${i.name}（${i.rarity}）`).join('、')}。ガチャで当てるか、かけらで交換すると保存できます。
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="はずす" kind="secondary" onPress={clearTrial} style={{ flex: 1, paddingVertical: 12 }} />
              <Button title="ガチャを見る" onPress={seeGacha} style={{ flex: 1.4, paddingVertical: 12 }} />
            </View>
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="ホームに飾る" kind="secondary" onPress={setAsHome} disabled={busy} style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 6 }} />
            <Button title="共有" kind="secondary" onPress={share} disabled={busy} style={{ flex: 0.7, paddingVertical: 12, paddingHorizontal: 6 }} />
            <Button title="写真に保存" onPress={save} disabled={busy} style={{ flex: 1.2, paddingVertical: 12, paddingHorizontal: 6 }} />
          </View>
        )}
      </View>
    </View>
  );
}

/** 4つずつ並べる（横に送らず、ひと目で選べる） */
const TILE_GAP = 10;
const tileWidth = (screen: number) => Math.floor((screen - 32 - TILE_GAP * 3) / 4);

function Row({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP }}>
      {children}
    </View>
  );
}

/** 見本つきの選ぶ札。まだ持っていない物は、鍵とレア度をつけて「お試し」できる */
function Tile({ label, selected, item, locked, onPress, h, children }: { label: string; selected: boolean; item?: Item; locked?: boolean; onPress: () => void; h?: number; children: ReactNode }) {
  const w = tileWidth(useWindowDimensions().width);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${label}${locked ? `（お試し。${item?.rarity}、ガチャで当たります）` : ''}`} onPress={onPress} style={{ width: w, alignItems: 'center', gap: 4 }}>
      <View style={{ width: w, height: h ?? w, borderRadius: 14, borderWidth: 2.5, borderColor: selected ? T.accent : 'transparent', backgroundColor: '#F3EAF1', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {children}
        {item && !item.basic ? <Rare r={item.rarity} locked={!!locked} /> : null}
      </View>
      <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: '700', color: selected ? T.accent : T.text }}>{label}</Text>
    </Pressable>
  );
}

function Rare({ r, locked }: { r: Rarity; locked: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 3, top: 3, flexDirection: 'row', alignItems: 'center', backgroundColor: locked ? '#1B1530D9' : RARITY[r].glow, borderRadius: 6, paddingHorizontal: 4, paddingVertical: 1 }}>
      <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '900' }}>{locked ? `🔒${r}` : r}</Text>
    </View>
  );
}
