import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { GachaBanner } from '@/components/gacha/banner';
import { BackgroundArt } from '@/components/decor-art';
import { FocusStatusBar } from '@/components/focus-status-bar';
import { FallingEffect, OshiCard, OshiHero, themeColors } from '@/components/home-parts';
import { OshiFeed, SnsButtons } from '@/components/oshi-feed';
import { OshiSwitcher } from '@/components/oshi-switcher';
import { SongChip, useHomeSong } from '@/components/song-chip';
import { FONTS } from '@/components/templates';
import { Button, Card, s } from '@/components/ui';
import { SITE_URL } from '@/lib/config';
import { countdownLabel, formatJP, upcoming } from '@/lib/dates';
import { EXTRA_FONTS } from '@/lib/fonts';
import { nextReward } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { dueLabel, openTodos } from '@/lib/todos';

const ACTIONS = [
  { img: 'camera_with_flash', label: '画像を作る', tile: ['#FF9EC4', '#FF5C9A', '#D63B7A'], go: (id: string) => router.push({ pathname: '/create', params: { oshiId: id } }) },
  { img: 'shopping_bags', label: 'グッズ', tile: ['#FFD36E', '#FFA63D', '#E07A12'], go: () => router.push('/goods') },
  { img: 'microphone', label: 'ライブ', tile: ['#B9A4FF', '#8B5CF6', '#5B32C9'], go: () => router.push('/live') },
  { img: 'love_letter', label: '記録する', tile: ['#8FE3D0', '#2EC4A6', '#178F78'], go: (id: string) => router.push({ pathname: '/log/edit', params: { oshiId: id } }) },
] as const;

/** ツヤのある立体タイル＋少しはみ出す3Dアイコン */
function ActionTile({ img, tile }: { img: string; tile: readonly [string, string, string] }) {
  return (
    <View style={{ width: 58, height: 58, shadowColor: tile[2], shadowOpacity: 0.45, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } }}>
      <LinearGradient colors={[tile[0], tile[1], tile[2]]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={{ flex: 1, borderRadius: 19, borderWidth: 1, borderColor: '#FFFFFF66', overflow: 'hidden' }}>
        {/* 上半分のツヤ */}
        <LinearGradient colors={['#FFFFFFAA', '#FFFFFF00']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 0.55 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 34, borderTopLeftRadius: 19, borderTopRightRadius: 19 }} />
        {/* 下側の影で厚みを出す */}
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 6, backgroundColor: '#0000001F' }} />
      </LinearGradient>
      <ItemImg name={img} size={44} style={{ position: 'absolute', top: 3, left: 7, transform: [{ rotate: '-8deg' }], shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 3, shadowOffset: { width: 0, height: 3 } }} />
    </View>
  );
}

function FooterLinks({ color }: { color: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, marginTop: 8 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/support.html`)}>
        <Text style={{ color, fontSize: 12, textDecorationLine: 'underline' }}>サポート</Text>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy.html`)}>
        <Text style={{ color, fontSize: 12, textDecorationLine: 'underline' }}>プライバシーポリシー</Text>
      </Pressable>
    </View>
      <Pressable accessibilityRole="link" accessibilityHint="Oshibanaの書き出しデータを読み込む" onPress={() => router.push('/import')}>
        <Text style={{ color, fontSize: 12, textDecorationLine: 'underline' }}>Oshibana から引っ越す</Text>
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
      {theme.bgItem ? <BackgroundArt id={theme.bgItem} /> : null}
      {/* 暗い背景（星空・ナイト・龍青コラボ）では時計・電池を白に */}
      <FocusStatusBar light={tc.text === '#FFFFFF'} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 16, paddingBottom: 120, gap: 16 }}>
        {/* 推しの切り替え（長押しで並び替え） */}
        <OshiSwitcher
          oshis={data.oshis}
          current={oshi.id}
          sub={tc.sub}
          onSelect={(id) => update((d) => ({ ...d, homeOshiId: id }))}
          onReorder={(ids) => update((d) => ({ ...d, oshis: ids.map((id) => d.oshis.find((o) => o.id === id)!).filter(Boolean) }))}
        />

        <Pressable accessibilityRole="button" accessibilityLabel={`${oshi.name}の画面を開く`} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })}>
          <OshiHero
            oshi={oshi}
            font={F}
            onPressCutout={() => router.push({ pathname: '/oshi/cutout', params: { id: oshi.id } })}
            onPressEdit={() =>
              Alert.alert('推しの写真を変える', undefined, [
                { text: '写真を変える', onPress: () => router.push({ pathname: '/oshi/edit', params: { id: oshi.id } }) },
                { text: '画像を作ってホームに飾る', onPress: () => router.push({ pathname: '/create', params: { oshiId: oshi.id } }) },
                ...(oshi.heroUri
                  ? [{ text: '作った画像をやめて元の写真に戻す', onPress: () => update((d) => ({ ...d, oshis: d.oshis.map((o) => (o.id === oshi.id ? { ...o, heroUri: undefined } : o)) })) }]
                  : [{ text: oshi.cutoutUri ? '飛び出す画像を作り直す' : '切り抜いて飛び出させる', onPress: () => router.push({ pathname: '/oshi/cutout', params: { id: oshi.id } }) }]),
                { text: 'キャンセル', style: 'cancel' as const },
              ])
            }
          />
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

        <OshiCard oshi={oshi} fromZero={!!data.countFromZero} index={data.oshis.indexOf(oshi)} next={next} birthday={birthday} start={start} font={F} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })} />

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
              <ActionTile img={a.img} tile={a.tile} />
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
      {/* カードの上に重ねる（下に置くとカードに隠れて、すき間にしか見えなかった）。タップは下に通す */}
      <FallingEffect kind={theme.effect} oshi={oshi} front />
    </View>
  );
}
