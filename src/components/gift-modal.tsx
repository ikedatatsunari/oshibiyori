import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Animated, Easing, Modal, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { RARITY, type Item } from '@/lib/items';
import { askReviewAtGoodMoment } from '@/lib/review';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

import { ItemImg, RarityCard } from './decor';
import { useReduceMotion } from './decor-art';
import { FlipFaces, flipAnim } from './gacha/holo';

const BURST = 14;
/** SSRのときの光の粒の数（ガチャの開封にそろえて多め） */
const BURST_SSR = 26;

/**
 * ログインでもらえたアイテムの受け取り演出。
 * 箱が揺れる → タップで光って弾ける → カードが1枚ずつめくれる。
 * 中身はログイン日数で決まっている（ランダム排出はしない）。演出だけガチャ風にしてワクワクさせる
 */
export function GiftModal() {
  const { gift: rawGift, clearGift, data } = useStore();
  const gift = rawGift.filter((g, i) => rawGift.findIndex((x) => x.id === g.id) === i);
  // チュートリアルが終わってから出す
  const want = gift.length > 0 && data.oshis.length > 0 && !!data.tutorialDone;
  const [phase, setPhase] = useState<'box' | 'open'>('box');
  // iOS は画面を2つ同時に重ねて出せない。チュートリアルや通知の確認が閉じきる前に出すと、
  // 見えない画面が残って操作できなくなる（止まる）ため、少し待ってから出す
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!want) return;
    const timer = setTimeout(() => {
      setPhase('box');
      setShown(true);
    }, 900);
    return () => clearTimeout(timer);
  }, [want]);
  const visible = want && shown;
  const [a] = useState(() => ({
    shake: new Animated.Value(0),
    glow: new Animated.Value(0),
    flash: new Animated.Value(0),
    burst: new Animated.Value(0),
    panel: new Animated.Value(0),
    spin: new Animated.Value(0),
    quake: new Animated.Value(0),
    cards: Array.from({ length: 8 }, () => new Animated.Value(0)),
  }));
  const best = gift.some((i) => i.rarity === 'SSR') ? 'SSR' : gift.some((i) => i.rarity === 'SR') ? 'SR' : gift.some((i) => i.rarity === 'R') ? 'R' : 'N';
  const glowColor = RARITY[best].glow;
  const burstN = best === 'SSR' ? BURST_SSR : BURST;
  // 「視差効果を減らす」がオンなら、ゆれなし・閃光は弱く
  const reduce = useReduceMotion();

  // 箱の待機: ぷるぷる揺れて、レア度の色で光る
  useEffect(() => {
    if (!visible) return;
    a.shake.setValue(0);
    a.flash.setValue(0);
    a.burst.setValue(0);
    a.panel.setValue(0);
    a.cards.forEach((c) => c.setValue(0));
    const shake = Animated.loop(
      Animated.sequence([
        Animated.timing(a.shake, { toValue: 1, duration: 70, useNativeDriver: true }),
        Animated.timing(a.shake, { toValue: -1, duration: 140, useNativeDriver: true }),
        Animated.timing(a.shake, { toValue: 0, duration: 70, useNativeDriver: true }),
        Animated.delay(best === 'SSR' ? 350 : 900),
      ]),
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(a.glow, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(a.glow, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const spin = Animated.loop(Animated.timing(a.spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }));
    if (!reduce) shake.start();
    glow.start();
    spin.start();
    return () => {
      shake.stop();
      glow.stop();
      spin.stop();
    };
  }, [visible, a, best, reduce]);

  const open = () => {
    if (phase !== 'box') return;
    setPhase('open');
    Haptics.impactAsync(best === 'SSR' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    // SSRはガチャのSSRと同じく、はじける瞬間に画面がゆれて、続けて成功の振動
    if (best === 'SSR' && !reduce) {
      a.quake.setValue(0);
      Animated.sequence([9, -9, 6, -5, 3, -2, 0].map((toValue) => Animated.timing(a.quake, { toValue, duration: 45, easing: Easing.linear, useNativeDriver: true }))).start();
    }
    if (best === 'SSR') setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 160);
  };

  // 開ける演出は「開けた画面が描かれてから」動かす。
  // 描かれる前の部品や、消える部品に動きをつけると、iOSでは動きが終わらず止まって見える
  useEffect(() => {
    if (phase !== 'open') return;
    a.shake.stopAnimation();
    a.shake.setValue(0);
    const n = Math.min(gift.length, a.cards.length);
    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(a.flash, { toValue: reduce ? 0.3 : 1, duration: 160, useNativeDriver: true }),
        Animated.timing(a.flash, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]),
      Animated.timing(a.burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.sequence([Animated.delay(120), Animated.spring(a.panel, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true })]),
      ...a.cards.slice(0, n).map((c, k) =>
        Animated.sequence([Animated.delay(450 + k * 220), flipAnim(c)]),
      ),
    ]);
    anim.start(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}));
    // 念のため: 動きが途中で止まっても、少したてば必ず全部見える状態にする
    const safety = setTimeout(() => {
      a.flash.setValue(0);
      a.panel.setValue(1);
      a.cards.forEach((c) => c.setValue(1));
    }, 450 + n * 220 + 1500);
    return () => {
      clearTimeout(safety);
      anim.stop();
    };
  }, [phase, a, gift.length, reduce]);

  const done = (go?: boolean) => {
    setShown(false);
    clearGift();
    // 1週間通ってくれた人にだけ、評価をお願いする
    if ((data.login?.total ?? 0) >= 7) askReviewAtGoodMoment(data.login?.total ?? 0);
    // 画面が閉じきってから移動する（閉じる途中で移動すると固まることがある）
    if (go) setTimeout(() => router.navigate('/myhome'), 450);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => done()}>
      <Animated.View style={{ flex: 1, backgroundColor: '#0B0718E6', alignItems: 'center', justifyContent: 'center', padding: 24, transform: [{ translateX: a.quake }] }}>
        {/* 後光: 回る光の筋 */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 560,
            height: 560,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: a.glow.interpolate({ inputRange: [0, 1], outputRange: best === 'SSR' ? [0.4, 0.8] : [0.25, 0.55] }),
            transform: [{ rotate: a.spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }],
          }}>
          {Array.from({ length: 12 }, (_, k) => (
            <View
              key={k}
              style={{
                position: 'absolute',
                width: 26,
                height: 560,
                borderRadius: 13,
                backgroundColor: glowColor,
                opacity: k % 2 ? 0.35 : 0.6,
                transform: [{ rotate: `${k * 15}deg` }],
              }}
            />
          ))}
        </Animated.View>

        {/* 光の粒が弾ける */}
        {Array.from({ length: burstN }, (_, k) => {
          const ang = (k / burstN) * Math.PI * 2;
          const dist = (best === 'SSR' ? 170 : 150) + (k % 3) * 40;
          return (
            <Animated.View
              key={k}
              pointerEvents="none"
              style={{
                position: 'absolute',
                opacity: a.burst.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: a.burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * dist] }) },
                  { translateY: a.burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(ang) * dist] }) },
                  { scale: a.burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.2, 0.6] }) },
                ],
              }}>
              <ItemImg name={k % 2 ? 'sparkles' : 'glowing_star'} size={k % 3 ? 26 : 36} />
            </Animated.View>
          );
        })}

        {phase === 'box' ? (
          <Pressable accessibilityRole="button" accessibilityLabel="プレゼントを開ける" onPress={open} style={{ alignItems: 'center', gap: 18 }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 3 }}>ログイン{data.login?.total ?? 1}日目</Text>
            <Animated.View
              style={{
                width: 220,
                height: 220,
                alignItems: 'center',
                justifyContent: 'center',
                transform: [{ rotate: a.shake.interpolate({ inputRange: [-1, 1], outputRange: ['-9deg', '9deg'] }) }],
              }}>
              <Animated.View
                style={{
                  position: 'absolute',
                  width: 190,
                  height: 190,
                  borderRadius: 95,
                  backgroundColor: glowColor,
                  opacity: a.glow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.5] }),
                  transform: [{ scale: a.glow.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.1] }) }],
                }}
              />
              <ItemImg name="wrapped_gift" size={170} />
            </Animated.View>
            <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '900' }}>{best === 'SSR' ? '……なにか、すごく光ってる！？' : best === 'SR' ? 'いつもより光ってる…！' : 'プレゼントが届いたよ'}</Text>
            <Text style={{ color: '#FFFFFFAA', fontSize: 13 }}>タップして開ける</Text>
          </Pressable>
        ) : (
          <Animated.View style={{ backgroundColor: T.card, borderRadius: 28, padding: 22, gap: 14, width: '100%', alignItems: 'center', shadowColor: glowColor, shadowOpacity: best === 'SSR' || best === 'SR' ? 0.9 : 0, shadowRadius: best === 'SSR' ? 28 : 16, opacity: a.panel, transform: [{ scale: a.panel.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: glowColor === RARITY.N.glow ? T.accent : glowColor, letterSpacing: 2 }}>{best === 'SSR' || best === 'SR' ? `${best} GET!!` : 'PRESENT'}</Text>
            <Text style={{ fontSize: 18, fontWeight: '900', color: T.text }}>ログイン{data.login?.total ?? 1}日目のプレゼント</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              {gift.map((i, k) => (
                <GiftCard key={i.id} item={i} size={gift.length > 3 ? 78 : 104} v={a.cards[Math.min(k, a.cards.length - 1)]} />
              ))}
            </View>
            {(data.login?.streak ?? 0) >= 2 ? <Text style={{ color: T.sub }}>連続 {data.login?.streak} 日ログイン中！</Text> : null}
            <Button title="さっそく飾る" style={{ alignSelf: 'stretch' }} onPress={() => done(true)} />
            <Button title="受け取る" kind="secondary" style={{ alignSelf: 'stretch' }} onPress={() => done()} />
          </Animated.View>
        )}

        {/* 開けた瞬間の白い光 */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: best === 'SSR' ? '#FFF3C4' : '#FFFFFF', opacity: a.flash }} />
      </Animated.View>
    </Modal>
  );
}

/** 裏返しから表にめくれるカード（裏はレア度の色に光るプレゼントカード） */
function GiftCard({ item, size, v }: { item: Item; size: number; v: Animated.Value }) {
  const r = RARITY[item.rarity];
  const h = size * 1.15;
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
        <FlipFaces
          v={v}
          w={size}
          h={h}
          back={
            <LinearGradient colors={['#2A1F4D', '#120E22']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: h, borderRadius: size * 0.16, borderWidth: 2, borderColor: r.glow, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: size * 0.46, height: size * 0.46, borderRadius: size, borderWidth: 2, borderColor: r.glow, alignItems: 'center', justifyContent: 'center', shadowColor: r.glow, shadowOpacity: 1, shadowRadius: 8 }}>
                <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: size * 0.24, textShadowColor: r.glow, textShadowRadius: 6 }}>
                  ✦
                </Text>
              </View>
            </LinearGradient>
          }
          front={<RarityCard item={item} size={size} />}
        />
      </Animated.View>
      <Animated.Text style={{ fontSize: 12, fontWeight: '800', color: T.text, opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1], extrapolate: 'clamp' }) }} numberOfLines={1}>
        {item.name}
      </Animated.Text>
    </View>
  );
}
