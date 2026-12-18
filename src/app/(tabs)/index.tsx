import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { GachaBanner } from '@/components/gacha/banner';
import { FallingEffect, OshiCard, OshiHero, themeColors } from '@/components/home-parts';
import { OshiFeed, SnsButtons } from '@/components/oshi-feed';
import { SongChip, useHomeSong } from '@/components/song-chip';
import { FONTS } from '@/components/templates';
import { Button, Card, OshiAvatar, s } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { countdownLabel, formatJP, upcoming } from '@/lib/dates';
import { EXTRA_FONTS } from '@/lib/fonts';
import { nextReward } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { dueLabel, openTodos } from '@/lib/todos';

const ACTIONS = [
  { img: 'party_popper', label: '画像を作る', go: (id: string) => router.push({ pathname: '/create', params: { oshiId: id } }) },
  { img: 'shopping_bags', label: 'グッズ', go: () => router.push('/goods') },
  { img: 'love_letter', label: '記録する', go: (id: string) => router.push({ pathname: '/log/edit', params: { oshiId: id } }) },
  { img: 'ribbon', label: '飾り付け', go: (id: string) => router.push({ pathname: '/oshi/decorate', params: { id } }) },
  { img: 'wrapped_gift', label: 'アイテム', go: () => router.push('/items') },
] as const;

function FooterLinks({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 8 }}>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/support.html`)}>
        <Text style={{ color, fontSize: 12, textDecorationLine: 'underline' }}>サポート</Text>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy.html`)}>
        <Text style={{ color, fontSize: 12, textDecorationLine: 'underline' }}>プライバシーポリシー</Text>
      </Pressable>
    </View>
  );
}

export default function Home() {
  const { data, all, update } = useStore();
  const insets = useSafeAreaInsets();
  const list = useMemo(() => upcoming(all, new Date()), [all]);
  const oshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const theme = data.homeTheme ?? { bg: oshi?.id === 'ryusei' ? 'ryusei' : 'oshi', effect: 'hearts' };
  const tc = themeColors(theme, oshi);
  const fam = FONTS.find((f) => f.id === theme.font)?.family;
  const fontKey = fam && fam in EXTRA_FONTS ? (fam as keyof typeof EXTRA_FONTS) : undefined;
  const [fontReady] = useFonts(fontKey ? { [fontKey]: EXTRA_FONTS[fontKey] } : {});
  const F = fam && (!fontKey || fontReady) ? { fontFamily: fam, fontWeight: 'normal' as const } : null;
  const todos = openTodos(data.todos);
  useHomeSong(oshi, data.songAutoplay !== false && !!data.tutorialDone);
  const now = new Date();

  if (!oshi) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: insets.top + 40 }]}>
        <Text style={{ fontSize: 48, textAlign: 'center' }}>🎀</Text>
        <Text style={[s.h1, { textAlign: 'center' }]}>推しの記念日を、毎日の楽しみに</Text>
        <Button title="推しを登録する" onPress={() => router.push('/oshi/edit')} />
        <Button title="Oshibana から引っ越す" kind="secondary" onPress={() => router.push('/import')} />
        <FooterLinks color={T.sub} />
      </ScrollView>
    );
  }

  const mine = list.filter((x) => x.anniversary.oshiId === oshi.id);
  const next = mine[0];
  const birthday = mine.find((x) => x.anniversary.kind === 'birthday');
  const start = data.anniversaries.find((a) => a.oshiId === oshi.id && a.kind === 'oshi-start')?.date;
  const reward = nextReward(data.login);

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={tc.bg} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <FallingEffect kind={theme.effect} oshi={oshi} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 16, paddingBottom: 120, gap: 16 }}>
        {/* 推しの切り替え */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
          {data.oshis.map((o) => (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityState={{ selected: o.id === oshi.id }}
              accessibilityLabel={`${o.name}をホームに出す`}
              onPress={() => update((d) => ({ ...d, homeOshiId: o.id }))}
              style={{ opacity: o.id === oshi.id ? 1 : 0.6, transform: [{ scale: o.id === oshi.id ? 1 : 0.88 }] }}>
              <OshiAvatar oshi={o} size={44} />
            </Pressable>
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="推しを追加" onPress={() => router.push('/oshi/edit')} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', borderColor: tc.sub, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: tc.sub, fontSize: 22, marginTop: -2 }}>＋</Text>
          </Pressable>
        </ScrollView>

        <Pressable accessibilityRole="button" accessibilityLabel={`${oshi.name}の画面を開く`} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })}>
          <OshiHero oshi={oshi} font={F} onPressCutout={() => router.push({ pathname: '/oshi/cutout', params: { id: oshi.id } })} />
        </Pressable>
        <SongChip oshi={oshi} color={tc.text} card={tc.card} />

        {/* 今日やること */}
        <Pressable
          accessibilityRole="button"
          onPress={() => (todos[0] ? router.push({ pathname: '/todo/edit', params: { id: todos[0].id } }) : router.push('/todo/edit'))}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tc.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1.5, borderColor: todos[0] && dueLabel(todos[0].due, now).startsWith('今日') ? T.accent : '#FFFFFF66' }}>
          <Text style={{ fontSize: 16 }}>⏰</Text>
          <Text style={[{ flex: 1, color: tc.text, fontWeight: '700' }, F]} numberOfLines={1}>
            {todos[0] ? `${dueLabel(todos[0].due, now)}　${todos[0].title}` : '締切を登録しておくと、前日と3時間前に知らせます'}
          </Text>
          <Text style={{ color: T.accent, fontWeight: '800' }}>{todos[0] ? '›' : '＋'}</Text>
        </Pressable>
        {todos.length > 1 ? (
          <View style={{ gap: 6, marginTop: -8 }}>
            {todos.slice(1, 3).map((t) => (
              <Pressable key={t.id} onPress={() => router.push({ pathname: '/todo/edit', params: { id: t.id } })} style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={`${t.title}を完了にする`} hitSlop={8} onPress={() => update((d) => ({ ...d, todos: (d.todos ?? []).map((x) => (x.id === t.id ? { ...x, done: true } : x)) }))}>
                  <Text style={{ color: tc.sub }}>○</Text>
                </Pressable>
                <Text style={{ color: tc.sub, fontSize: 12, flex: 1 }} numberOfLines={1}>
                  {dueLabel(t.due, now)}　{t.title}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <OshiCard oshi={oshi} index={data.oshis.indexOf(oshi)} next={next} birthday={birthday} start={start} font={F} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })} />

        {/* 推しカードガチャ（毎日1回無料） */}
        <GachaBanner />

        {/* 推しのSNSと新着 */}
        <View style={{ gap: 10 }}>
          <Text style={[{ fontSize: 18, fontWeight: '900', color: tc.text }, F]}>{oshi.links?.youtubeChannelId || oshi.links?.feed ? '推しの新着' : '推しのSNS'}</Text>
          <SnsButtons oshi={oshi} color={tc.text} />
          <OshiFeed oshi={oshi} limit={6} color={tc.text} card={tc.card} />
        </View>

        {/* すぐできること */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {ACTIONS.map((a) => (
            <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={() => a.go(oshi.id)} style={{ alignItems: 'center', gap: 4, width: 64 }}>
              <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: tc.card, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
                <ItemImg name={a.img} size={38} />
              </View>
              <Text style={[{ fontSize: 11, color: tc.text, fontWeight: '700' }, F]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        {reward ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/items')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tc.card, borderRadius: 16, padding: 10 }}>
              <ItemImg name="wrapped_gift" size={30} />
              <Text style={{ flex: 1, color: tc.text, fontSize: 12, fontWeight: '700' }}>
                ログイン{data.login?.total ?? 0}日目 · あと{reward.inDays}日で「{reward.item.name}」（{reward.item.rarity}）
              </Text>
            </View>
          </Pressable>
        ) : null}

        {list.length > 0 ? (
          <>
            <Text style={[{ fontSize: 18, fontWeight: '900', color: tc.text }, F]}>これからの記念日</Text>
            <Card style={{ gap: 12, backgroundColor: tc.card }}>
              {list.slice(0, 6).map((x) => {
                const o = data.oshis.find((y) => y.id === x.anniversary.oshiId);
                return (
                  <Pressable key={x.anniversary.id} onPress={() => o && router.push({ pathname: '/create', params: { oshiId: o.id, anniversaryId: x.anniversary.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {o ? <FramedPhoto oshi={o} size={30} frameId={o.decor?.frame} /> : null}
                    <Text style={{ flex: 1, color: tc.text }} numberOfLines={1}>
                      {o?.name}の{x.anniversary.title}
                    </Text>
                    <Text style={{ color: tc.sub, fontSize: 12 }}>{formatJP(x.date)}</Text>
                    <Text style={{ color: T.accent, fontWeight: '800', minWidth: 60, textAlign: 'right' }}>{countdownLabel(x.days)}</Text>
                  </Pressable>
                );
              })}
            </Card>
          </>
        ) : null}
        <FooterLinks color={tc.sub} />
      </ScrollView>
    </View>
  );
}
