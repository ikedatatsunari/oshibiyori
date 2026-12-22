import { useFonts } from 'expo-font';
import * as MediaLibrary from 'expo-media-library';
import { router, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';

import { askReviewAtGoodMoment } from '@/lib/review';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { FONTS, fontStyle, TEMPLATES, TemplateView, type TemplateHandle, type TemplateKind } from '@/components/templates';
import { TEXT_COLORS, TextLayers, type TextLayer } from '@/components/text-layers';
import { Button, Chip, Label, s } from '@/components/ui';
import { upcoming } from '@/lib/dates';
import { EXTRA_FONTS } from '@/lib/fonts';
import { ITEMS, itemImage } from '@/lib/items';
import { deleteFileQuietly, storeHeroImage } from '@/lib/photos';
import { ItemIcon, ItemImg } from '@/components/decor';
import { ART_BACKGROUNDS, ART_EFFECTS } from '@/components/decor-art';
import { useOshi, useStore } from '@/lib/store';

let stampSeq = 0;
/** スタンプを置く位置と傾きを少しずつずらす */
function nextStamp(img: string, w: number): TextLayer {
  const n = stampSeq++;
  const jitter = ((n * 37) % 100) / 100;
  return { id: `st-${Date.now()}-${n}`, text: '', img, x: 0.3 + jitter * 0.4, y: 0.3 + (((n * 61) % 100) / 100) * 0.4, size: Math.round(w / 9), color: '#FFFFFF', stroke: false, r: Math.round(jitter * 30 - 15) };
}

export default function Create() {
  const params = useLocalSearchParams<{ oshiId: string; anniversaryId?: string }>();
  const oshi = useOshi(params.oshiId);
  const { ready, data, all, update } = useStore();
  // 登録した記念日＋直近のキリ番（通知から来たキリ番も含める）
  const today0 = new Date();
  const nextMs = upcoming(all.filter((a) => a.milestone && a.oshiId === params.oshiId), today0).slice(0, 2).map((x) => x.anniversary);
  const fromParam = all.find((a) => a.id === params.anniversaryId && a.milestone);
  const mine = [
    ...data.anniversaries.filter((a) => a.oshiId === params.oshiId),
    ...nextMs,
    ...(fromParam && !nextMs.includes(fromParam) ? [fromParam] : []),
  ];
  const [annId, setAnnId] = useState<string | undefined>(params.anniversaryId || mine[0]?.id);
  const [kind, setKind] = useState<TemplateKind>('celebrate');
  // 作った画像の右下に小さくアプリ名を入れる（投稿を見た人がアプリを知る入口。オフにもできる）
  const [credit, setCredit] = useState(true);
  const [font, setFont] = useState('default');
  // 追加フォントはこの画面を開いたときに読み込む（読み込み前は標準フォントで表示）
  const [fontsReady] = useFonts(EXTRA_FONTS);
  const [busy, setBusy] = useState(false);
  const ref = useRef<TemplateHandle>(null);
  // テンプレの上に直接打ち込む文字
  const [texts, setTexts] = useState<TextLayer[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // 飾り付け: フレームとスタンプ（持っているアイテムから）
  const [frame, setFrame] = useState<string | undefined>(undefined);
  // 背景・エフェクト（持っているアイテムから。'' はなし）
  const [bgPick, setBgPick] = useState<string | undefined>(undefined);
  const [fxPick, setFxPick] = useState<string | undefined>(undefined);
  const owned = new Set(data.login?.owned ?? []);
  const frames = ITEMS.filter((i) => i.type === 'frame' && owned.has(i.id));
  const bgs = ITEMS.filter((i) => i.type === 'background' && owned.has(i.id) && (ART_BACKGROUNDS as readonly string[]).includes(i.id));
  const fxs = ITEMS.filter((i) => i.type === 'effect' && owned.has(i.id) && (ART_EFFECTS as readonly string[]).includes(i.id));
  const stamps = ITEMS.filter((i) => (i.type === 'sticker' || i.type === 'prop') && owned.has(i.id) && itemImage(i));
  const { width } = useWindowDimensions();

  if (!oshi) {
    // 通知などから、もういない推しの画面を開いたとき
    if (!ready) return null;
    return (
      <View style={[s.screen, s.content, { alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
        <Text style={s.sub}>この推しは見つかりませんでした</Text>
        <Button title="もどる" kind="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }
  const frameId = frame ?? oshi.decor?.frame;
  const bgId = bgPick ?? oshi.decor?.background;
  const fxId = fxPick ?? oshi.decor?.effect;
  const shown = frameId === oshi.decor?.frame && bgId === oshi.decor?.background && fxId === oshi.decor?.effect ? oshi : { ...oshi, decor: { ...oshi.decor, frame: frameId, background: bgId || undefined, effect: fxId || undefined } };
  const cur = texts.find((x) => x.id === sel);
  const addStamp = (img: string) => {
    const l = nextStamp(img, size.w);
    setTexts((list) => [...list, l]);
    setSel(l.id);
    setEditing(null);
  };

  const setAsHome = async () => {
    setBusy(true);
    try {
      const uri = await capture();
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
  const patch = (p: Partial<TextLayer>) => setTexts((l) => l.map((x) => (x.id === sel ? { ...x, ...p } : x)));
  const anniversary = mine.find((a) => a.id === annId);
  const size = TEMPLATES.find((t) => t.kind === kind)!.size;
  const scale = Math.min(1, (width - 32) / size.w);

  const capture = async () => {
    // 選択枠や入力欄が写らないよう外してから、元サイズ×端末の解像度で書き出す
    setSel(null);
    setEditing(null);
    setTexts((l) => l.filter((x) => x.text.trim()));
    await new Promise((r) => setTimeout(r, 80));
    return captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
  };

  const save = async () => {
    setBusy(true);
    try {
      // 写真への「追加のみ」の許可。ライブラリ全体の閲覧許可は求めない
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('写真に保存できません', '設定アプリ → このアプリ → 写真 で「追加のみ」を許可してください。');
        return;
      }
      const uri = await capture();
      await MediaLibrary.Asset.create(uri);
      Alert.alert('保存しました', kind === 'wallpaper' ? '写真アプリから壁紙に設定できます。' : '写真アプリに保存しました。');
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
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
      askReviewAtGoodMoment(data.login?.total ?? 0);
    } catch {
      // キャンセル時も含め何もしない
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Label>テンプレート</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TEMPLATES.map((t) => (
          <Chip key={t.kind} label={t.label} selected={kind === t.kind} onPress={() => setKind(t.kind)} />
        ))}
      </ScrollView>
      <Label>フォント</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FONTS.map((f) => (
          <Chip key={f.id} label={f.label} selected={font === f.id} onPress={() => setFont(f.id)} />
        ))}
      </ScrollView>
      {mine.length > 0 ? (
        <>
          <Label>記念日</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {mine.map((a) => (
              <Chip key={a.id} label={a.title} selected={annId === a.id} onPress={() => setAnnId(a.id)} />
            ))}
          </ScrollView>
        </>
      ) : (
        <Text style={s.sub}>記念日を登録すると、日付やカウントダウンが自動で入ります。</Text>
      )}

      <Label>アプリ名</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="右下に「推し日和」を入れる" selected={credit} onPress={() => setCredit((c) => !c)} />
      </View>
      <Label>フレーム</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="なし" selected={!frameId} onPress={() => setFrame('')} />
        {frames.map((f) => (
          <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`フレーム ${f.name}`} accessibilityState={{ selected: frameId === f.id }} onPress={() => setFrame(f.id)} style={{ borderRadius: 14, borderWidth: 2, borderColor: frameId === f.id ? '#FF5C9A' : 'transparent', padding: 2 }}>
            <ItemIcon item={f} size={40} />
          </Pressable>
        ))}
      </ScrollView>
      {bgs.length ? (
        <>
          <Label>背景</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            <Chip label="推しカラー" selected={!bgId} onPress={() => setBgPick('')} />
            {bgs.map((b) => (
              <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`背景 ${b.name}`} accessibilityState={{ selected: bgId === b.id }} onPress={() => setBgPick(b.id)} style={{ borderRadius: 14, borderWidth: 2, borderColor: bgId === b.id ? '#FF5C9A' : 'transparent', padding: 2 }}>
                <ItemIcon item={b} size={40} />
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      {fxs.length ? (
        <>
          <Label>エフェクト</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            {/* おまかせ: テンプレートに合わせた小さなキラキラ飾り / なし: 何も入れない */}
            <Chip label="おまかせ" selected={!fxId} onPress={() => setFxPick('')} />
            <Chip label="なし" selected={fxId === 'none'} onPress={() => setFxPick('none')} />
            {fxs.map((f) => (
              <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`エフェクト ${f.name}`} accessibilityState={{ selected: fxId === f.id }} onPress={() => setFxPick(f.id)} style={{ borderRadius: 14, borderWidth: 2, borderColor: fxId === f.id ? '#FF5C9A' : 'transparent', padding: 2 }}>
                <ItemIcon item={f} size={40} />
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      <Label>スタンプ（タップで追加・ドラッグで移動）</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {stamps.map((st) => (
          <Pressable key={st.id} accessibilityRole="button" accessibilityLabel={`スタンプ ${st.name}を追加`} onPress={() => addStamp(itemImage(st)!)}>
            <ItemImg name={itemImage(st)} size={40} />
          </Pressable>
        ))}
        {stamps.length === 0 ? <Text style={s.sub}>ログインボーナスでスタンプが増えます</Text> : null}
      </ScrollView>

      <View style={{ alignItems: 'center' }}>
        <View style={{ width: size.w * scale, height: size.h * scale, borderRadius: 16, overflow: 'hidden' }}>
          <View style={{ width: size.w, height: size.h, transform: [{ scale }], transformOrigin: 'top left' }}>
            <TemplateView ref={ref} kind={kind} oshi={shown} anniversary={anniversary} today={new Date()} font={fontsReady ? font : 'default'}>
              <TextLayers
                width={size.w}
                height={size.h}
                layers={texts}
                selected={sel}
                editing={editing}
                font={fontStyle(fontsReady ? font : 'default')}
                onChange={setTexts}
                onSelect={setSel}
                onEdit={setEditing}
              />
              {credit ? (
                <Text pointerEvents="none" style={{ position: 'absolute', right: size.w * 0.03, bottom: size.h * 0.018, fontSize: Math.max(14, size.w * 0.022), fontWeight: '800', color: '#FFFFFF', opacity: 0.85, textShadowColor: '#00000066', textShadowRadius: 4 }}>
                  推し日和
                </Text>
              ) : null}
            </TemplateView>
          </View>
        </View>
      </View>
      {cur ? (
        <View style={{ gap: 8 }}>
          {!cur.img ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {TEXT_COLORS.map((c) => (
              <Pressable key={c} accessibilityRole="button" accessibilityLabel="文字の色" onPress={() => patch({ color: c })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: cur.color === c ? 3 : 1, borderColor: cur.color === c ? '#FF5C9A' : '#0002' }} />
            ))}
          </View> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="A−" selected={false} onPress={() => patch({ size: Math.max(10, cur.size - 4) })} />
            <Chip label="A＋" selected={false} onPress={() => patch({ size: Math.min(90, cur.size + 4) })} />
            {cur.img ? (
              <Chip label="↻ 回す" selected={false} onPress={() => patch({ r: ((cur.r ?? 0) + 15) % 360 })} />
            ) : (
              <>
                <Chip label="フチ" selected={cur.stroke} onPress={() => patch({ stroke: !cur.stroke })} />
                <Chip label="✎ 文字を直す" selected={false} onPress={() => setEditing(cur.id)} />
              </>
            )}
            <Chip label="🗑 消す" selected={false} onPress={() => { setTexts((l) => l.filter((x) => x.id !== cur.id)); setSel(null); setEditing(null); }} />
            <Chip label="完了" selected onPress={() => { setSel(null); setEditing(null); }} />
          </View>
        </View>
      ) : (
        <Text style={[s.sub, { textAlign: 'center' }]}>画像の好きな場所をタップすると、直接文字を入れられます</Text>
      )}

      <Button title="写真に保存" onPress={save} disabled={busy} />
      <Button title="Xなどに共有" kind="secondary" onPress={share} disabled={busy} />
      <Button title="🏠 この画像をホームの写真にする" kind="secondary" onPress={setAsHome} disabled={busy} />
    </ScrollView>
  );
}
