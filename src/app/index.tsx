import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button, Card, ColorDots, OshiAvatar, s } from '@/components/ui';
import { gradientColors, readableTextColor } from '@/lib/colors';
import { SITE_URL } from '@/lib/config';
import { countdownLabel, formatJP, upcoming } from '@/lib/dates';
import { nextReward } from '@/lib/items';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

const MENU = [
  { icon: '📅', label: 'カレンダー', href: '/calendar' },
  { icon: '📝', label: '推し活ログ', href: '/log' },
  { icon: '🏠', label: 'マイホーム', href: '/myhome' },
  { icon: '🎁', label: 'アイテム', href: '/items' },
  { icon: '🎨', label: '着せ替え', href: '/settings' },
] as const;

function QuickMenu({ giftDays }: { giftDays?: number }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {MENU.map((m) => (
        <Pressable key={m.href} accessibilityRole="button" accessibilityLabel={m.label} onPress={() => router.push(m.href)} style={{ alignItems: 'center', gap: 4, width: 64 }}>
          <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center', shadowColor: '#C9608F', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}>
            <Text style={{ fontSize: 24 }}>{m.icon}</Text>
            {m.href === '/items' && giftDays === 1 ? (
              <View style={{ position: 'absolute', top: -4, right: -4, backgroundColor: T.accent, borderRadius: 8, paddingHorizontal: 5 }}>
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>明日</Text>
              </View>
            ) : null}
          </View>
          <Text style={{ fontSize: 11, color: T.text, fontWeight: '600' }}>{m.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function FooterLinks() {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 8 }}>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/support.html`)}>
        <Text style={[s.sub, { textDecorationLine: 'underline' }]}>サポート</Text>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy.html`)}>
        <Text style={[s.sub, { textDecorationLine: 'underline' }]}>プライバシーポリシー</Text>
      </Pressable>
    </View>
  );
}

export default function Home() {
  const { data, all } = useStore();
  const today = new Date();
  const list = useMemo(() => upcoming(all, new Date()), [all]);
  const oshiById = new Map(data.oshis.map((o) => [o.id, o]));

  if (data.oshis.length === 0) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 40, alignItems: 'stretch' }]}>
        <Text style={{ fontSize: 48, textAlign: 'center' }}>🎀</Text>
        <Text style={[s.h1, { textAlign: 'center' }]}>推しの記念日を、毎日の楽しみに</Text>
        <Text style={[s.sub, { textAlign: 'center', lineHeight: 20 }]}>
          推しと推しカラーを登録すると、誕生日やデビュー記念日までのカウントダウンをホーム画面に表示し、当日はお祝い画像をすぐ作れます。
        </Text>
        <Card style={{ gap: 8 }}>
          <Text style={s.h2}>はじめかた</Text>
          <Text style={s.sub}>1. 推しの名前・写真・推しカラーを登録</Text>
          <Text style={s.sub}>2. 誕生日などの記念日を追加</Text>
          <Text style={s.sub}>3. ホーム画面を長押し →「+」→ このアプリのウィジェットを追加</Text>
        </Card>
        <Button title="推しを登録する" onPress={() => router.push('/oshi/edit')} />
        <Button title="Oshibana から引っ越す" kind="secondary" onPress={() => router.push('/import')} />
        <FooterLinks />
      </ScrollView>
    );
  }

  const hero = list[0];
  const heroOshi = hero ? oshiById.get(hero.anniversary.oshiId) : undefined;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      {hero && heroOshi ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`次の記念日、${heroOshi.name}の${hero.anniversary.title}、${countdownLabel(hero.days)}。お祝い画像を作る`}
          onPress={() => router.push({ pathname: '/create', params: { oshiId: heroOshi.id, anniversaryId: hero.anniversary.id } })}>
          <LinearGradient
            colors={gradientColors(heroOshi.colors)}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: 24, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <OshiAvatar oshi={heroOshi} size={72} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: readableTextColor(heroOshi.colors[0] ?? '#FF6FA5'), fontSize: 13, fontWeight: '700' }}>
                次の記念日 · {formatJP(hero.date)}
              </Text>
              <Text style={{ color: readableTextColor(heroOshi.colors[0] ?? '#FF6FA5'), fontSize: 34, fontWeight: '900' }}>
                {countdownLabel(hero.days)}
              </Text>
              <Text style={{ color: readableTextColor(heroOshi.colors[0] ?? '#FF6FA5'), fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
                {heroOshi.name}の{hero.anniversary.title}
              </Text>
              <Text style={{ color: readableTextColor(heroOshi.colors[0] ?? '#FF6FA5'), fontSize: 12, marginTop: 6, opacity: 0.9 }}>
                タップしてお祝い画像を作る ›
              </Text>
            </View>
          </LinearGradient>
        </Pressable>
      ) : null}

      <QuickMenu giftDays={nextReward(data.login)?.inDays} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={s.h2}>推し</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="推しを追加" hitSlop={12} onPress={() => router.push('/oshi/edit')}>
          <Text style={{ color: T.accent, fontWeight: '700' }}>＋ 追加</Text>
        </Pressable>
      </View>
      {data.oshis.map((o) => {
        const next = list.find((x) => x.anniversary.oshiId === o.id);
        return (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            accessibilityLabel={`${o.name}、${next ? `${next.anniversary.title} ${countdownLabel(next.days)}` : '記念日なし'}`}
            onPress={() => router.push({ pathname: '/oshi/[id]', params: { id: o.id } })}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <OshiAvatar oshi={o} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.h2} numberOfLines={1}>
                  {o.name}
                </Text>
                <ColorDots colors={o.colors} />
                <Text style={s.sub} numberOfLines={1}>
                  {o.memberIds ? `👥 ${o.memberIds.length}人 · ` : ''}
                  {next ? `${next.anniversary.title} ${countdownLabel(next.days)}` : '記念日を追加しよう'}
                </Text>
              </View>
              <Text style={{ color: T.sub, fontSize: 20 }}>›</Text>
            </Card>
          </Pressable>
        );
      })}

      {list.length > 0 ? (
        <>
          <Text style={s.h2}>これからの記念日</Text>
          <Card style={{ gap: 12 }}>
            {list.slice(0, 8).map((x) => {
              const o = oshiById.get(x.anniversary.oshiId);
              return (
                <View key={x.anniversary.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <ColorDots colors={o?.colors.slice(0, 1) ?? []} size={10} />
                  <Text style={{ flex: 1, color: T.text }} numberOfLines={1}>
                    {o?.name}の{x.anniversary.title}
                  </Text>
                  <Text style={s.sub}>{formatJP(x.date)}</Text>
                  <Text style={{ color: T.accent, fontWeight: '800', minWidth: 64, textAlign: 'right' }}>{countdownLabel(x.days)}</Text>
                </View>
              );
            })}
          </Card>
        </>
      ) : null}
      <Pressable onPress={() => router.push('/import')}>
        <Text style={[s.sub, { textAlign: 'center', color: T.accent }]}>Oshibana からデータを引っ越す</Text>
      </Pressable>
      <Text style={[s.sub, { textAlign: 'center' }]}>{formatJP(today)}</Text>
      <FooterLinks />
    </ScrollView>
  );
}
