import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { ART_BACKGROUNDS, ART_EFFECTS, ArtTile } from '@/components/decor-art';
import { ItemImg } from '@/components/decor';
import { HOME_EFFECTS, MAX_HOME_STICKERS, themeColors } from '@/components/home-parts';
import { HOME_ART } from '@/components/home-look';
import { STAGE_RATIO, StageThumb } from '@/components/home-stage';
import { Card, Chip, Label, OshiAvatar, s } from '@/components/ui';
import { CHARA } from '@/lib/chara';
import type { HomeTheme } from '@/lib/types';
import { countdownLabel, upcoming } from '@/lib/dates';
import { itemArt, ITEMS, ownedItemIds } from '@/lib/items';
import { isStage, type StageId } from '@/lib/stages';
import { currentTheme } from '@/lib/starter';
import { useStore } from '@/lib/store';
import { FONTS, unlocked } from '@/lib/studio';
import { T } from '@/lib/theme';
import { WIDGET_STYLES, widgetPalette } from '@/lib/widget-sync';

export default function Kisekae() {
  const { ready } = useStore();
  return ready ? <KisekaeBody /> : null;
}

function KisekaeBody() {
  const { data, all, update } = useStore();
  const current = data.widgetStyle ?? 'gradient';
  const items = upcoming(all, new Date());
  const oshi = data.oshis.find((o) => o.id === (data.widgetOshiId ?? items[0]?.anniversary.oshiId)) ?? data.oshis[0];
  const next = oshi ? items.find((x) => x.anniversary.oshiId === oshi.id) : undefined;

  const homeOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const ht: HomeTheme = currentTheme(data, homeOshi, CHARA.id);
  const setHt = (p: Partial<HomeTheme>) => update((d) => ({ ...d, homeTheme: { ...(d.homeTheme ?? ht), ...p } }));
  const BGS: { id: HomeTheme['bg']; label: string }[] = [
    { id: 'oshi', label: '推しカラー' },
    { id: 'pastel', label: 'パステル' },
    { id: 'night', label: 'ナイト' },
    { id: 'ryusei', label: '龍青コラボ' },
  ];
  // 持っている背景アイテム（絵のあるもの）
  const ownedIds = new Set(ownedItemIds(data));
  // まだ持っていない見本の飾り（はじめのホーム）。この画面を開いている間は、外しても戻せる
  const [samples] = useState(() => [ht.bgItem, ...(ht.stickers ?? [])].filter((id) => !!id && !ownedIds.has(id)));
  const usable = (id: string) => ownedIds.has(id) || samples.includes(id);
  const nameOf = (i: { id: string; name: string }) => (ownedIds.has(i.id) ? i.name : `${i.name}（見本）`);
  const bgItems = ITEMS.filter((i) => i.type === 'background' && usable(i.id) && ART_BACKGROUNDS.includes(i.id));
  const stickers = ITEMS.filter((i) => i.type === 'sticker' && usable(i.id));
  const fxItems = ITEMS.filter((i) => i.type === 'effect' && ownedIds.has(i.id) && ART_EFFECTS.includes(i.id));
  // はじめからの白い出窓と、持っているステージ
  const stages: { id?: StageId; name: string }[] = [{ name: '白い出窓' }, ...ITEMS.flatMap((i) => (isStage(i.id) && ownedIds.has(i.id) ? [{ id: i.id, name: i.name }] : []))];
  const picked = ht.stickers ?? [];
  const toggleSticker = (id: string) => {
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-MAX_HOME_STICKERS);
    setHt({ stickers: next.length ? next : undefined });
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 80 }]}>
      <Text style={s.h2}>ホームの着せ替え</Text>
      <Label>背景</Label>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {BGS.map((b) => {
          const c = themeColors({ ...ht, bg: b.id, bgItem: undefined }, homeOshi).bg;
          const sel = !ht.bgItem && ht.bg === b.id;
          return (
            <Pressable key={b.id} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={b.label} onPress={() => setHt({ bg: b.id, bgItem: undefined })} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <LinearGradient colors={c} style={{ width: '100%', aspectRatio: 0.7, borderRadius: 14, borderWidth: 3, borderColor: sel ? T.accent : 'transparent' }} />
              <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700' }}>{b.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Label>アイテムの背景</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {bgItems.map((i) => {
          const sel = ht.bgItem === i.id;
          return (
            <Pressable key={i.id} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`背景 ${nameOf(i)}`} onPress={() => setHt({ bgItem: i.id })} style={{ alignItems: 'center', gap: 4 }}>
              <View style={{ borderRadius: 16, borderWidth: 3, borderColor: sel ? T.accent : 'transparent', padding: 1 }}>
                <ArtTile id={i.id} kind="background" size={64} colors={i.tint ? homeOshi?.colors : i.colors} />
              </View>
              <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700' }}>{nameOf(i)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Label>推しの後ろのステージ</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {stages.map((i) => {
          const sel = (isStage(ht.stageItem) ? ht.stageItem : undefined) === i.id;
          return (
            <Pressable key={i.name} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`ステージ ${i.name}`} onPress={() => setHt({ stageItem: i.id })} style={{ width: 104, alignItems: 'center', gap: 4 }}>
              <View style={{ borderRadius: 16, borderWidth: 3, borderColor: sel ? T.accent : T.line, backgroundColor: T.card, padding: 4 }}>
                {i.id ? <StageThumb id={i.id} w={90} /> : <Image source={HOME_ART.window} contentFit="fill" style={{ width: 90, height: 90 * STAGE_RATIO }} />}
              </View>
              <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700', textAlign: 'center' }}>{i.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {stages.length > 1 ? null : <Text style={{ color: T.sub, fontSize: 12 }}>ガチャの「きせかえ」でステージ（SSR・UR）を当てると、ここで選べます</Text>}
      <Label>推しのまわりのスタンプ（{MAX_HOME_STICKERS}つまで）</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {stickers.map((i) => {
          const sel = picked.includes(i.id);
          return (
            <Pressable key={i.id} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`スタンプ ${nameOf(i)}`} onPress={() => toggleSticker(i.id)} style={{ alignItems: 'center', gap: 4 }}>
              <View style={{ width: 64, height: 64, borderRadius: 16, borderWidth: 3, borderColor: sel ? T.accent : T.line, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center' }}>
                <ItemImg name={itemArt(i.id)} size={44} />
              </View>
              <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700' }}>{nameOf(i)}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {samples.length ? <Text style={{ color: T.sub, fontSize: 12 }}>（見本）は、はじめのホームの飾りです。外してこの画面を閉じると、次はガチャで当てたときに使えます</Text> : null}
      <Text style={{ color: T.sub, fontSize: 12 }}>背景・ステージ・スタンプ・エフェクト・フォントは、ガチャの「きせかえ」「画像づくり」で増やせます</Text>
      <Label>背景エフェクト</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HOME_EFFECTS.map((e) => (
          <Chip key={e.id} label={e.label} selected={!ht.fxItem && ht.effect === e.id} onPress={() => setHt({ effect: e.id, fxItem: undefined })} />
        ))}
      </View>
      <Label>アイテムの背景エフェクト</Label>
      {fxItems.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {fxItems.map((i) => {
            const sel = ht.fxItem === i.id;
            return (
              <Pressable key={i.id} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={`背景エフェクト ${i.name}`} onPress={() => setHt({ fxItem: i.id })} style={{ alignItems: 'center', gap: 4 }}>
                <View style={{ borderRadius: 16, borderWidth: 3, borderColor: sel ? T.accent : 'transparent', padding: 1 }}>
                  <ArtTile id={i.id} kind="effect" size={64} colors={homeOshi?.colors} />
                </View>
                <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700' }}>{i.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : (
        <Text style={{ color: T.sub, fontSize: 12 }}>ガチャでエフェクトのアイテムを当てると、ここで選べます</Text>
      )}
      <Label>フォント</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {unlocked(FONTS, ownedIds).map((f) => (
          <Chip key={f.id} label={f.label} selected={(ht.font ?? 'default') === f.id} onPress={() => setHt({ font: f.id === 'default' ? undefined : f.id })} />
        ))}
      </ScrollView>

      <Text style={[s.h2, { marginTop: 8 }]}>ウィジェットの着せ替え</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}>
        {WIDGET_STYLES.map((st) => {
          const pal = widgetPalette(st.id, oshi?.colors ?? []);
          const c = (pal.colors.length >= 2 ? pal.colors : [pal.colors[0], pal.colors[0]]) as [string, string, ...string[]];
          const sel = current === st.id;
          return (
            <Pressable
              key={st.id}
              accessibilityRole="button"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${st.label}のデザイン`}
              onPress={() => update((d) => ({ ...d, widgetStyle: st.id }))}
              style={{ width: '47%', gap: 6, alignItems: 'center' }}>
              <LinearGradient
                colors={c}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ width: '100%', aspectRatio: 1, borderRadius: 22, padding: 14, justifyContent: 'space-between', borderWidth: 3, borderColor: sel ? T.accent : 'transparent' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {oshi ? <OshiAvatar oshi={oshi} size={34} /> : null}
                  <Text style={{ color: pal.textColor, fontWeight: '700', fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {oshi?.name ?? '推し'}
                  </Text>
                </View>
                <View>
                  <Text style={{ color: pal.textColor, fontWeight: '900', fontSize: 26 }}>{next ? countdownLabel(next.days) : 'あと12日'}</Text>
                  <Text style={{ color: pal.textColor, fontSize: 11 }} numberOfLines={1}>
                    {next?.anniversary.title ?? '誕生日'}
                  </Text>
                </View>
              </LinearGradient>
              <Text style={{ color: sel ? T.accent : T.text, fontWeight: '700' }}>{st.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.sub}>ホーム画面のウィジェットにすぐ反映されます（反映まで数秒かかることがあります）。</Text>

      <Card style={{ gap: 8 }}>
        <Text style={s.h2}>ウィジェットの追加方法</Text>
        <Text style={s.sub}>ホーム画面：何もないところを長押し →「編集」→「ウィジェットを追加」→「推し日和」</Text>
        <Text style={s.sub}>ロック画面：ロック画面を長押し →「カスタマイズ」→ ロック画面 → 時計の下の枠 →「推し日和」</Text>
        <Text style={s.sub}>表示する推しは、推しの画面の「ウィジェットに表示」で選べます。</Text>
      </Card>

    </ScrollView>
  );
}
