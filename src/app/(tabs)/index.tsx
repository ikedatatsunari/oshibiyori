import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { GachaBanner } from '@/components/gacha/banner';
import { useGachaPick } from '@/components/gacha/hooks';
import { BackgroundArt } from '@/components/decor-art';
import { Live3D } from '@/components/item3d';
import { FocusStatusBar } from '@/components/focus-status-bar';
import { GuideCard } from '@/components/tutorial/guide-card';
import { HomeItemEffect } from '@/components/home-effect';
import { HomeIconButton, type HomeIconKind } from '@/components/home-icons';
import { FallingEffect, OshiCard, OshiHero, themeColors } from '@/components/home-parts';
import { HOME_ART, HomeLight, HomePanel, HomeTitle } from '@/components/home-look';
import { OshiFeed, SnsButtons } from '@/components/oshi-feed';
import { OshiSwitcher } from '@/components/oshi-switcher';
import { SwapOshiButton } from '@/components/swap-oshi-button';
import { SongChip, useHomeSong } from '@/components/song-chip';
import { fontStyle } from '@/components/templates';
import { Button, s } from '@/components/ui';
import { CHARA } from '@/lib/chara';
import { SITE_URL } from '@/lib/config';
import { countdownLabel, formatJP, upcoming } from '@/lib/dates';
import { useAppFont } from '@/lib/fonts';
import { tomorrowBonus } from '@/lib/login-bonus';
import { isPreview } from '@/lib/songs';
import { currentTheme } from '@/lib/starter';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { dueLabel, openTodos } from '@/lib/todos';
import { HOME_TOP, markActions, markCard, markHero, markScroll, markSong, markTop } from '@/lib/tour-spot';

const ACTIONS = [
  { kind: 'create', label: '画像を作る', href: (id: string) => ({ pathname: '/create', params: { oshiId: id } }) },
  { kind: 'goods', label: 'グッズ', href: () => '/goods' },
  { kind: 'live', label: 'ライブ', href: () => '/live' },
  // 痛バは、開いた画面の上の切り替えから
  { kind: 'altar', label: '祭壇・痛バ', href: () => '/gacha/altar' },
  { kind: 'kisekae', label: 'きせかえ', href: () => '/kisekae' },
] as const satisfies readonly { kind: HomeIconKind; label: string; href: (id: string) => Href }[];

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
  const { width, height } = useWindowDimensions();
  const [gachaPick, setGachaPick] = useGachaPick();
  const list = useMemo(() => upcoming(all, new Date()), [all]);
  const oshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const theme = currentTheme(data, oshi, CHARA.id);
  const tc = themeColors(theme, oshi);
  const F = fontStyle(useAppFont(theme.font));
  const todos = openTodos(data.todos);
  useHomeSong(oshi, data.songAutoplay !== false && !!data.tutorialDone);
  const now = new Date();
  // 検索した曲の札には Apple のバッジとジャケットがあり、上に絵を重ねられない。そのときだけ、エフェクトをスクロールの中に入れて札の後ろを通す。
  // 画面に止まって見えるように、スクロールした分だけ下げる
  const badge = isPreview(oshi?.song);
  const [scrollY] = useState(() => new Animated.Value(0));
  const [onScroll] = useState(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true }));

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

  const effect = theme.fxItem ? <HomeItemEffect id={theme.fxItem} colors={oshi.colors} layer="front" /> : <FallingEffect kind={theme.effect} oshi={oshi} front />;

  return (
    <Live3D>
    <View style={{ flex: 1 }}>
      <LinearGradient colors={tc.bg} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {theme.bgItem ? <BackgroundArt id={theme.bgItem} colors={oshi.colors} /> : null}
      <HomeLight w={width} h={height} dark={tc.text === '#FFFFFF'} plain={!theme.bgItem} tint={oshi.colors[0] ?? T.accent} />
      <HomeItemEffect id={theme.fxItem} colors={oshi.colors} layer="back" />
      {/* 暗い背景（星空・ナイト・龍青コラボ）では時計・電池を白に */}
      <FocusStatusBar light={tc.text === '#FFFFFF'} />
      <Animated.ScrollView ref={markScroll} onScroll={onScroll} scrollEventThrottle={1} contentContainerStyle={{ paddingTop: insets.top + HOME_TOP, paddingHorizontal: 16, paddingBottom: 120, gap: 16 }}>
        {/* 推しの切り替え（長押しで並び替え） */}
        <View ref={markTop} collapsable={false}>
        <OshiSwitcher
          oshis={data.oshis}
          current={oshi.id}
          sub={tc.sub}
          onSelect={(id) => update((d) => ({ ...d, homeOshiId: id }))}
          onReorder={(ids) => update((d) => ({ ...d, oshis: ids.map((id) => d.oshis.find((o) => o.id === id)!).filter(Boolean) }))}
        />
        </View>

        <View ref={markHero} collapsable={false}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${oshi.name}の画面を開く`} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })}>
          <OshiHero
            oshi={oshi}
            font={F}
            stickers={theme.stickers}
            stageItem={theme.stageItem}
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
        </View>
        <GuideCard />
        <SwapOshiButton />
        <View ref={markSong} collapsable={false} style={badge ? { zIndex: 1 } : undefined}>
        <SongChip oshi={oshi} />
        </View>

        {/* 今日やること */}
        <Pressable
          accessibilityRole="button"
          onPress={() => (todos[0] ? router.push({ pathname: '/todo/edit', params: { id: todos[0].id } }) : router.push('/todo/edit'))}
        >
          <HomePanel radius={22} hot={!!todos[0] && dueLabel(todos[0].due, now).startsWith('今日')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 14, minHeight: 38 }}>
          <Image source={HOME_ART.clock} contentFit="contain" style={{ width: 32, height: 32 }} />
          <Text style={[{ flex: 1, color: T.text, fontWeight: '700' }, F]} numberOfLines={1}>
            {todos[0] ? `${dueLabel(todos[0].due, now)}　${todos[0].title}` : '締切を登録しておくと、前日と3時間前に知らせます'}
          </Text>
          <Text style={{ color: T.accent, fontWeight: '800' }}>{todos[0] ? '›' : '＋'}</Text>
          </HomePanel>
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

        <View ref={markCard} collapsable={false}>
        <OshiCard oshi={oshi} fromZero={!!data.countFromZero} index={data.oshis.indexOf(oshi)} next={next} birthday={birthday} start={start} font={F} onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: oshi.id } })} />
        </View>

        {/* 推しカードガチャ（毎日1回無料） */}
        <GachaBanner />

        {/* 推しのSNSと新着 */}
        <View style={{ gap: 10 }}>
          <HomeTitle color={tc.text} font={F}>{oshi.links?.youtubeChannelId || oshi.links?.feed ? '推しの新着' : '推しのSNS'}</HomeTitle>
          <SnsButtons oshi={oshi} color={tc.text} />
          <OshiFeed oshi={oshi} limit={6} />
        </View>

        {/* すぐできること */}
        <View ref={markActions} collapsable={false} style={{ flexDirection: 'row' }}>
          {ACTIONS.map((a) => (
            <HomeIconButton
              key={a.kind}
              kind={a.kind}
              label={a.label}
              size={Math.min(64, (width - 32) / ACTIONS.length - 10)}
              onPress={() => {
                // 祭壇と痛バは、いまホームで見ている推しのものを開く
                if (a.kind === 'altar' && gachaPick?.id !== oshi.id) setGachaPick(oshi.id);
                router.push(a.href(oshi.id));
              }}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.4} style={[{ fontSize: 11, color: tc.text, fontWeight: '700' }, F]}>
                {a.label}
              </Text>
            </HomeIconButton>
          ))}
        </View>

        {data.login ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/items')}>
            <HomePanel radius={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8 }}>
              <ItemImg name="gem_stone" size={30} />
              <Text style={{ flex: 1, color: T.text, fontSize: 12, fontWeight: '700' }}>
                ログイン{data.login.total}日目 · 明日のログインボーナスは💎{tomorrowBonus(data.login).dia.toLocaleString('ja-JP')}
              </Text>
            </HomePanel>
          </Pressable>
        ) : null}

        {list.length > 0 ? (
          <>
            <HomeTitle color={tc.text} font={F}>これからの記念日</HomeTitle>
            <HomePanel radius={T.radius} style={{ gap: 12, padding: 14 }}>
              {list.slice(0, 6).map((x) => {
                const o = data.oshis.find((y) => y.id === x.anniversary.oshiId);
                return (
                  <Pressable key={x.anniversary.id} onPress={() => o && router.push({ pathname: '/create', params: { oshiId: o.id, anniversaryId: x.anniversary.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {o ? <FramedPhoto oshi={o} size={30} frameId={o.decor?.frame} /> : null}
                    <Text style={{ flex: 1, color: T.text }} numberOfLines={1}>
                      {o?.name}の{x.anniversary.title}
                    </Text>
                    <Text style={{ color: T.sub, fontSize: 12 }}>{formatJP(x.date)}</Text>
                    <Text style={{ color: T.accent, fontWeight: '800', minWidth: 60, textAlign: 'right' }}>{countdownLabel(x.days)}</Text>
                  </Pressable>
                );
              })}
            </HomePanel>
          </>
        ) : null}
        <FooterLinks color={tc.sub} />
        {badge ? <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width, height, transform: [{ translateY: scrollY }] }}>{effect}</Animated.View> : null}
      </Animated.ScrollView>
      {/* カードの上に重ねる（下に置くとカードに隠れて、すき間にしか見えなかった）。タップは下に通す */}
      {badge ? null : effect}
    </View>
    </Live3D>
  );
}
