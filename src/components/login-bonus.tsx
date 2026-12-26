// ログインボーナス（ダイヤだけ）の受け取り画面と、7日分の並び・付与率の表
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { DIA_ONE, diamonds, newGachaState, seeLoginNotice } from '@/lib/gacha/engine';
import { bonusOf, bonusWeek, FIRST_WEEK, LOGIN_BASE, LOGIN_MILESTONES, nextTier, RATE_TIERS, rateDaysOf, shouldShowLoginBonus, tierOf, tomorrowBonus, type LoginBonus } from '@/lib/login-bonus';
import { askReviewAtGoodMoment } from '@/lib/review';
import { useStore } from '@/lib/store';
import { trail } from '@/lib/trail';
import type { LoginState } from '@/lib/types';

import { ItemImg } from './decor';
import { useReduceMotion } from './decor-art';
import { SoftGlow, SoftRays } from './gacha/card-frame';

/** ダイヤの後ろで回る光の向き */
const RAY_ANGLES = Array.from({ length: 12 }, (_, k) => k * 30);
const GOLD = ['#FFF6C9', '#F2C75C', '#C98E1F'] as const;
const FONT_MAX = 1.25;
const num = (n: number) => n.toLocaleString('ja-JP');
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

/**
 * 今日の分を、まだ見ていなければ1日1回だけ出す（ダイヤは開いた時点で入っている）。
 * iOS の画面（Modal）にはしない。登録画面などが開く途中に Modal を重ねると、iOS が片方を開けず、
 * アプリは開いたつもりのままになって操作できなくなるため、いちばん上に重ねた View で出す
 */
export function LoginBonusOverlay() {
  const { data, update } = useStore();
  const { height } = useWindowDimensions();
  const reduce = useReduceMotion();
  const g = data.gacha ?? newGachaState();
  const login = data.login;
  const notice = g.loginNotice;
  const segments = useSegments();
  const want = shouldShowLoginBonus(data, segments[0] === '(tabs)');
  // 画面が切り替わってすぐに出すと慌ただしいので、一呼吸おく
  const [shown, setShown] = useState(false);
  const [a] = useState(() => ({ fade: new Animated.Value(0), pop: new Animated.Value(0), burst: new Animated.Value(0), spin: new Animated.Value(0) }));
  useEffect(() => {
    if (!want) return;
    const timer = setTimeout(() => setShown(true), 900);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [want]);
  const visible = want && shown;

  useEffect(() => {
    if (!visible) return;
    trail('ログインボーナスを表示');
    a.fade.setValue(0);
    a.pop.setValue(0);
    a.burst.setValue(0);
    const show = Animated.parallel([
      Animated.timing(a.fade, { toValue: 1, duration: 250, useNativeDriver: true }),
      Animated.spring(a.pop, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }),
      ...(reduce ? [] : [Animated.timing(a.burst, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true })]),
    ]);
    show.start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const spin = Animated.loop(Animated.timing(a.spin, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: true }));
    if (!reduce) spin.start();
    // 動きが途中で止まっても、必ず見える状態にする
    const safety = setTimeout(() => {
      a.fade.setValue(1);
      a.pop.setValue(1);
    }, 1800);
    return () => {
      clearTimeout(safety);
      show.stop();
      spin.stop();
      a.fade.setValue(0);
    };
  }, [visible, a, reduce]);

  if (!visible || !login || !notice) return null;
  const bonus = bonusOf(login.total, rateDaysOf(login));
  const canPull = diamonds(g) >= DIA_ONE;

  const done = (go?: boolean) => {
    trail(go ? 'ログインボーナスからガチャへ' : 'ログインボーナスを閉じた');
    update((d) => (d.gacha ? { ...d, gacha: seeLoginNotice(d.gacha) } : d));
    // 1週間通ってくれた人にだけ、評価をお願いする
    if (login.total >= 7) askReviewAtGoodMoment(login.total);
    if (go) router.push('/gacha');
  };

  return (
    <Animated.View accessibilityViewIsModal onAccessibilityEscape={() => done()} style={[fill, { opacity: a.fade }]}>
      <View style={{ flex: 1, backgroundColor: '#060818EB', justifyContent: 'center', padding: 18 }}>
        <LinearGradient colors={['#FFE9A3', '#C49CFF', '#6CC4FF', '#FFD36B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 28, padding: 2, maxHeight: height * 0.88 }}>
          <LinearGradient colors={['#1B2C63', '#101A40', '#0A1130']} style={{ borderRadius: 26, overflow: 'hidden', flexShrink: 1 }}>
            <ScrollView bounces={false} style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 14, gap: 14 }}>
              <View accessible accessibilityLabel={`ログイン${login.total}日目のログインボーナス、ダイヤ${notice.dia}個を受け取りました。${detailText(bonus)}`} style={{ alignItems: 'center' }}>
                <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#BFD8FF', fontWeight: '800', fontSize: 13, letterSpacing: 1 }}>
                  ログイン{num(login.total)}日目
                </Text>
                <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFF', fontWeight: '900', fontSize: 22 }}>
                  ログインボーナス
                </Text>
                <View style={{ width: 220, height: 128, alignItems: 'center', justifyContent: 'center' }}>
                  <SoftGlow color="#6CC4FF" style={{ position: 'absolute', width: 250, height: 250, opacity: 0.75 }} />
                  <Animated.View style={{ position: 'absolute', transform: [{ rotate: a.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
                    <SoftRays x={0} y={0} len={124} width={30} colors={['#FFE9A3']} angles={RAY_ANGLES} opacity={0.6} />
                  </Animated.View>
                  {Array.from({ length: 10 }, (_, k) => {
                    const ang = (k / 10) * Math.PI * 2 + 0.3;
                    const dist = 84 + (k % 3) * 22;
                    return (
                      <Animated.View
                        key={k}
                        style={{
                          position: 'absolute',
                          opacity: a.burst.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
                          transform: [
                            { translateX: a.burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * dist] }) },
                            { translateY: a.burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(ang) * dist * 0.7] }) },
                          ],
                        }}>
                        <ItemImg name={k % 2 ? 'sparkles' : 'gem_stone'} size={k % 2 ? 22 : 18} />
                      </Animated.View>
                    );
                  })}
                  <Animated.View style={{ transform: [{ scale: a.pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }}>
                    <ItemImg name="gem_stone" size={104} />
                  </Animated.View>
                </View>
                <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 40, marginTop: -8, textShadowColor: '#F2C75C88', textShadowRadius: 12 }}>
                  ＋{num(notice.dia)}
                </Text>
                <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFFDD', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
                  {detailText(bonus)}
                </Text>
                {notice.missed ? (
                  <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#8EF0C4', fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 4 }}>
                    {bonus.firstWeek ? 'おかえりなさい。お休みしても、続きからもらえます' : `おかえりなさい。${notice.missed}日お休みしたので、付与率は×${RATE_TIERS[bonus.tier].rate}になりました`}
                  </Text>
                ) : null}
              </View>

              <BonusTable login={login} />
            </ScrollView>
            {/* ボタンは、小さい画面でもスクロールせずに押せる場所に置く */}
            <View style={{ gap: 4, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderTopColor: '#FFFFFF1F' }}>
              <Pressable accessibilityRole="button" onPress={() => done(canPull)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                <LinearGradient colors={GOLD} style={{ borderRadius: 999, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#FFFFFFAA' }}>
                  <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#4A2E00', fontWeight: '900', fontSize: 16 }}>
                    {canPull ? 'ガチャを見る' : 'とじる'}
                  </Text>
                </LinearGradient>
              </Pressable>
              {canPull ? (
                <Pressable accessibilityRole="button" onPress={() => done()} hitSlop={6} style={{ alignItems: 'center', paddingVertical: 8 }}>
                  <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#BFD8FF', fontWeight: '800', fontSize: 14 }}>
                    とじる
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </LinearGradient>
        </LinearGradient>
      </View>
    </Animated.View>
  );
}

/** 今日の量の内わけ */
function detailText(b: LoginBonus): string {
  const base = b.firstWeek ? `はじめの7日ボーナス ${b.firstWeek}日目` : `1日${LOGIN_BASE} × 付与率${RATE_TIERS[b.tier].rate}`;
  return b.milestone ? `${base} ＋ 節目のごほうび${num(b.milestone)}` : base;
}

/** アイテム画面に出すカード */
export function LoginBonusCard({ login }: { login: LoginState }) {
  return (
    <LinearGradient colors={['#1B2C63', '#101A40', '#0A1130']} style={{ borderRadius: 22, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 17 }}>ログインボーナス</Text>
        <Text style={{ color: '#BFD8FF', fontWeight: '800', fontSize: 12 }}>
          合計{num(login.total)}日・連続{num(login.streak)}日
        </Text>
      </View>
      <BonusTable login={login} />
    </LinearGradient>
  );
}

/** 7日分の並び・明日の量・付与率 */
function BonusTable({ login }: { login: LoginState }) {
  const rateDays = rateDaysOf(login);
  const week = bonusWeek(login.total, rateDays);
  const tier = tierOf(rateDays);
  const up = nextTier(rateDays);
  const first = login.total <= FIRST_WEEK.length;
  const tomorrow = tomorrowBonus(login);
  const mile = Object.keys(LOGIN_MILESTONES).map(Number).find((d) => d > login.total);
  return (
    <View style={{ gap: 12 }}>
      {/* 上に4日、下に3日（7日目は2マス分） */}
      <View style={{ gap: GAP }}>
        {[week.slice(0, 4), week.slice(4)].map((row) => (
          <View key={row[0].day} style={{ flexDirection: 'row', gap: GAP }}>
            {row.map((d) => (
              <DayCell key={d.day} {...d} big={d.day % 7 === 0} />
            ))}
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF14', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, gap: 8 }}>
        <Text maxFontSizeMultiplier={FONT_MAX} style={{ flex: 1, color: '#FFF', fontWeight: '800', fontSize: 13 }}>
          明日のログインボーナス
        </Text>
        <ItemImg name="gem_stone" size={18} />
        <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 17 }}>
          {num(tomorrow.dia)}
        </Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>
          {first ? '8日目からの付与率' : '連続ログインの付与率'}
          <Text style={{ color: '#FFE9A3' }}>　いま×{RATE_TIERS[tier].rate}</Text>
        </Text>
        <View accessible accessibilityLabel={`付与率、いま${RATE_TIERS[tier].rate}倍`} style={{ flexDirection: 'row', gap: 4 }}>
          {RATE_TIERS.map((t, i) => (
            <View key={t.from} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              <LinearGradient colors={i <= tier ? GOLD : ['#FFFFFF1F', '#FFFFFF1F']} style={{ alignSelf: 'stretch', height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: i === tier ? '#FFFFFF' : 'transparent' }}>
                <Text allowFontScaling={false} style={{ color: i <= tier ? '#4A2E00' : '#FFFFFFB0', fontWeight: '900', fontSize: 12 }}>
                  ×{t.rate}
                </Text>
              </LinearGradient>
              <Text allowFontScaling={false} style={{ color: '#BFD8FF', fontSize: 10, fontWeight: '700' }}>
                {t.from}日〜
              </Text>
            </View>
          ))}
        </View>
        <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#FFFFFFB8', fontSize: 11, lineHeight: 16 }}>
          {up ? `あと${up.inDays}日続けると×${up.rate}。` : 'いちばん上の付与率です。'}お休みしても、1日につき1段下がるだけです。
          {mile ? `合計${num(mile)}日目には💎${num(LOGIN_MILESTONES[mile])}が上乗せされます。` : ''}
        </Text>
      </View>
    </View>
  );
}

/** マスの間。7日目は2マス＋間の幅にして、上の段とそろえる */
const GAP = 7;

function DayCell({ day, state, bonus, big }: { day: number; state: 'done' | 'today' | 'next'; bonus?: LoginBonus; big: boolean }) {
  const today = state === 'today';
  const done = state === 'done';
  return (
    <LinearGradient
      accessible
      accessibilityLabel={`${day}日目${bonus ? `、ダイヤ${bonus.dia}` : ''}${done ? '、受け取り済み' : today ? '、今日' : ''}`}
      colors={today ? ['#FFF6C9', '#FFD978'] : ['#FFFFFF26', '#FFFFFF10']}
      style={{ flexGrow: big ? 2 : 1, flexShrink: 1, flexBasis: big ? GAP : 0, minWidth: 0, height: 74, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: today ? '#FFFFFF' : bonus?.milestone ? '#FFE9A3' : '#FFFFFF26' }}>
      <Text allowFontScaling={false} style={{ color: today ? '#7A4E00' : '#BFD8FF', fontWeight: '800', fontSize: 11 }}>
        {today ? '今日' : `${num(day)}日目`}
      </Text>
      <ItemImg name="gem_stone" size={bonus && bonus.dia >= 300 ? 30 : 24} />
      <Text allowFontScaling={false} style={{ color: today ? '#4A2E00' : '#FFF', fontWeight: '900', fontSize: 14 }}>
        {bonus ? num(bonus.dia) : ' '}
      </Text>
      {done ? (
        <View style={[fill, { borderRadius: 13, backgroundColor: '#0A1130B3', alignItems: 'center', justifyContent: 'center' }]}>
          <Text allowFontScaling={false} style={{ color: '#8EF0C4', fontSize: 26, fontWeight: '900' }}>
            ✓
          </Text>
        </View>
      ) : null}
    </LinearGradient>
  );
}
