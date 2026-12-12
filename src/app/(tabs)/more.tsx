import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { useState } from 'react';

import { themeColors, HOME_EFFECTS } from '@/components/home-parts';
import { TabHeader } from '@/components/tab-header';
import { FONTS } from '@/components/templates';
import { Tutorial } from '@/components/tutorial';
import { Button, Card, Chip, Label, OshiAvatar, s } from '@/components/ui';
import { CHARA } from '@/lib/chara';
import type { HomeTheme } from '@/lib/types';
import { countdownLabel, upcoming } from '@/lib/dates';
import { PLUS_ON_SALE } from '@/lib/plus';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { WIDGET_STYLES, widgetPalette } from '@/lib/widget-sync';

export default function Settings() {
  const { data, all, update, addChara } = useStore();
  const [guide, setGuide] = useState(false);
  const hasChara = data.oshis.some((o) => o.id === CHARA.id);
  const current = data.widgetStyle ?? 'gradient';
  const items = upcoming(all, new Date());
  const oshi = data.oshis.find((o) => o.id === (data.widgetOshiId ?? items[0]?.anniversary.oshiId)) ?? data.oshis[0];
  const next = oshi ? items.find((x) => x.anniversary.oshiId === oshi.id) : undefined;

  const homeOshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const ht: HomeTheme = data.homeTheme ?? { bg: homeOshi?.id === CHARA.id ? 'ryusei' : 'oshi', effect: 'hearts' };
  const setHt = (p: Partial<HomeTheme>) => update((d) => ({ ...d, homeTheme: { ...ht, ...p } }));
  const BGS: { id: HomeTheme['bg']; label: string }[] = [
    { id: 'oshi', label: '推しカラー' },
    { id: 'pastel', label: 'パステル' },
    { id: 'night', label: 'ナイト' },
    { id: 'ryusei', label: '龍青コラボ' },
  ];
  const loginDays = data.login?.total ?? 0;

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 0, paddingBottom: 120 }]}>
      <View style={{ marginHorizontal: -16 }}>
        <TabHeader
          title="きせかえ"
          right={
            <Pressable accessibilityRole="button" accessibilityLabel="設定・その他" hitSlop={10} onPress={() => router.push('/settings')} style={{ backgroundColor: T.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 }}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>⚙︎ 設定</Text>
            </Pressable>
          }
        />
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/plus')}>
        <LinearGradient colors={['#FF8DB8', '#B69CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 30 }}>👑</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>{data.plus ? '推し日和 Plus 利用中' : PLUS_ON_SALE ? '推し日和 Plus' : '推し日和 Plus（制作中）'}</Text>
            <Text style={{ color: '#fff', fontSize: 12 }}>{data.plus ? '購読の管理・復元はこちら' : PLUS_ON_SALE ? '痛バ・求譲・ライブ記録・遠征・割り勘　7日間無料' : '痛バ・求譲・遠征・割り勘など　次のバージョンで登場'}</Text>
          </View>
          <Text style={{ color: '#fff', fontSize: 20 }}>›</Text>
        </LinearGradient>
      </Pressable>
      <Text style={s.h2}>ホームの着せ替え</Text>
      <Label>背景</Label>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {BGS.map((b) => {
          const c = themeColors({ ...ht, bg: b.id }, homeOshi).bg;
          const sel = ht.bg === b.id;
          return (
            <Pressable key={b.id} accessibilityRole="button" accessibilityState={{ selected: sel }} accessibilityLabel={b.label} onPress={() => setHt({ bg: b.id })} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <LinearGradient colors={c} style={{ width: '100%', aspectRatio: 0.7, borderRadius: 14, borderWidth: 3, borderColor: sel ? T.accent : 'transparent' }} />
              <Text style={{ fontSize: 11, color: sel ? T.accent : T.text, fontWeight: '700' }}>{b.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Label>背景エフェクト</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HOME_EFFECTS.map((e) =>
          loginDays >= e.unlock ? (
            <Chip key={e.id} label={e.label} selected={ht.effect === e.id} onPress={() => setHt({ effect: e.id })} />
          ) : (
            <Chip key={e.id} label={`🔒 ${e.label}（ログイン${e.unlock}日で解放）`} selected={false} onPress={() => Alert.alert(`${e.label}はログイン${e.unlock}日目で使えるようになります`, `あと${e.unlock - loginDays}日。毎日開いて集めてね`)} />
          ),
        )}
      </View>
      <Label>フォント</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FONTS.map((f) => (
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

      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>公式キャラクター {CHARA.name}</Text>
        <Text style={s.sub}>「{CHARA.catch}」</Text>
        <Button title={`${CHARA.shortName}に使い方を聞く`} kind="secondary" onPress={() => setGuide(true)} />
        {hasChara ? null : <Button title={`${CHARA.shortName}を推しに追加する`} kind="secondary" onPress={addChara} />}
      </Card>
      <Tutorial visible={guide} onClose={() => setGuide(false)} />
    </ScrollView>
  );
}
