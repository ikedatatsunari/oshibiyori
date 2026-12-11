import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Tutorial } from '@/components/tutorial';
import { Button, Card, OshiAvatar, s } from '@/components/ui';
import { CHARA } from '@/lib/chara';
import { useState } from 'react';
import { countdownLabel, upcoming } from '@/lib/dates';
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

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.h2}>ウィジェットの着せ替え</Text>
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
