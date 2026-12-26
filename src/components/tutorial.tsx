import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, Text, View } from 'react-native';

import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { useStore } from '@/lib/store';
import { trail } from '@/lib/trail';

import { ItemImg } from './decor';

/** 龍青が機能を説明する。セリフはキャラ設定（口数少なめ・推しの記念日は忘れない）に合わせる */
const STEPS: { title: string; line: string; icon?: string }[] = [
  { title: 'はじめまして', line: `……${CHARA.name}。\n推しの大事な日を、もう二度と逃させない。` },
  { title: '記念日を登録', line: '推しの誕生日やデビュー日を入れて。\n前の日と当日に知らせる。100日、1000日のキリ番も数えておく。', icon: 'birthday_cake' },
  { title: 'ウィジェットで毎日', line: 'ホーム画面とロック画面に「あと何日」を出せる。\n毎日、推しの顔が目に入る。', icon: 'mobile_phone' },
  { title: 'さあ、はじめよう', line: 'まずはお前の推しを登録しろ。\nお祝い画像やマイホームは、そのあとでいい。' },
];

/** 説明の中身。出している間だけ置く（消すと1段目に戻る） */
function TutorialBody({ onClose, onStart }: { onClose: () => void; onStart?: () => void }) {
  // shown = 画面に出ている段。切り替え時は「今の段を流し出す → 次の段を流し入れる」でつなぐ
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [a] = useState(() => ({
    content: new Animated.Value(1), // セリフ・アイコンの表示
    slide: new Animated.Value(0), // セリフの横移動
    icon: new Animated.Value(1), // アイコンのポップ
    enter: new Animated.Value(0), // 龍青の登場
    float: new Animated.Value(0), // 龍青のふわふわ
    hop: new Animated.Value(0), // 段が変わったときの小さなうなずき
    glow: new Animated.Value(0), // 後ろの光の輪の脈動
    dot: new Animated.Value(0), // ページ表示の位置
  }));
  const step = STEPS[shown];
  const last = shown === STEPS.length - 1;

  // 開いたとき: 龍青が下からふわっと登場し、待機中は浮遊＋光の輪が脈打つ
  useEffect(() => {
    a.enter.setValue(0);
    a.content.setValue(0);
    a.slide.setValue(18);
    Animated.sequence([
      Animated.spring(a.enter, { toValue: 1, friction: 6, tension: 50, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(a.content, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(a.slide, { toValue: 0, friction: 8, useNativeDriver: true }),
      ]),
    ]).start();
    const float = Animated.loop(
      Animated.sequence([
        Animated.timing(a.float, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(a.float, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(a.glow, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(a.glow, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    float.start();
    glow.start();
    return () => {
      float.stop();
      glow.stop();
    };
  }, [a]);

  const go = (next: number) => {
    if (busy || next === shown) return;
    const dir = next > shown ? 1 : -1;
    setBusy(true);
    Animated.parallel([
      Animated.timing(a.content, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(a.slide, { toValue: -24 * dir, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(a.icon, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start(() => {
      setShown(next);
      a.slide.setValue(24 * dir);
      a.hop.setValue(0);
      Animated.parallel([
        Animated.timing(a.content, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(a.slide, { toValue: 0, friction: 8, tension: 70, useNativeDriver: true }),
        Animated.spring(a.icon, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(a.hop, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(a.hop, { toValue: 0, friction: 4, useNativeDriver: true }),
        ]),
        Animated.spring(a.dot, { toValue: next, friction: 8, useNativeDriver: true }),
        // どれかの動きが途中で止まっても、ほかの動き（セリフの表示など）は止めない
      ], { stopTogether: false }).start(({ finished }) => {
        // 念のため、途中で止まったときも最後の状態にそろえる（セリフが透明のまま残らないように）
        if (!finished) {
          a.content.setValue(1);
          a.slide.setValue(0);
          a.icon.setValue(1);
          a.hop.setValue(0);
          a.dot.setValue(next);
        }
        setBusy(false);
      });
    });
  };

  const charaY = Animated.add(
    Animated.add(a.enter.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }), a.float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] })),
    a.hop.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }),
  );
  const charaScale = Animated.multiply(
    a.enter.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
    a.hop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }),
  );

  return (
    <LinearGradient colors={['#10306B', '#0A1633', '#050913']} style={{ flex: 1, paddingTop: 60, paddingBottom: 40, paddingHorizontal: 22 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Animated.Text style={{ color: CHARA.theme.text, fontSize: 12, letterSpacing: 2, opacity: a.content }}>
          {shown + 1} / {STEPS.length}　{step.title}
        </Animated.Text>
        {!last ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onClose}>
            <Text style={{ color: '#8FB7D9', fontSize: 13 }}>スキップ</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute',
            width: 280,
            height: 280,
            borderRadius: 140,
            borderWidth: 4,
            borderColor: CHARA.theme.glow,
            shadowColor: CHARA.color,
            shadowOpacity: 1,
            shadowRadius: 24,
            opacity: Animated.multiply(a.enter, a.glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] })),
            transform: [{ scale: a.glow.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.05] }) }],
          }}
        />
        <Animated.View style={{ opacity: a.enter, transform: [{ translateY: charaY }, { scale: charaScale }] }}>
          <Image source={CHARA_IMAGES.ryusei_chibi} style={{ width: 230, height: 348 }} contentFit="contain" accessibilityLabel={CHARA.name} />
        </Animated.View>
        {/* アイコンの入れ物は常に置き、中身だけ切り替える（入れ物が消えるとアイコンの動きが止まり、
            一緒に動いているセリフの表示まで止まって、セリフと「4 / 4」が見えなくなるため） */}
        <Animated.View
          style={{
            position: 'absolute',
            right: 10,
            top: 30,
            opacity: a.icon,
            transform: [
              { scale: a.icon },
              { rotate: a.icon.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
              { translateY: a.float.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) },
            ],
          }}>
          {step.icon ? <ItemImg name={step.icon} size={84} /> : null}
        </Animated.View>
      </View>

      <Animated.View
        style={{
          opacity: a.content,
          transform: [{ translateX: a.slide }],
          backgroundColor: '#FFFFFFF2',
          borderRadius: 22,
          padding: 18,
          gap: 6,
          borderWidth: 2,
          borderColor: CHARA.theme.glow,
          minHeight: 110,
        }}>
        <Text style={{ color: CHARA.color, fontWeight: '900', fontSize: 13 }}>{CHARA.shortName}</Text>
        <Text style={{ color: '#13203A', fontSize: 16, lineHeight: 25, fontWeight: '600' }}>{step.line}</Text>
      </Animated.View>

      <View style={{ height: 6, marginVertical: 16, alignSelf: 'center', width: STEPS.length * 12 - 6 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {STEPS.map((_, k) => (
            <View key={k} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF44' }} />
          ))}
        </View>
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: CHARA.theme.glow,
            transform: [{ translateX: Animated.multiply(a.dot, 12) }, { scaleX: 1.6 }],
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {shown > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => go(shown - 1)} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#FFFFFF55' }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>もどる</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (!last) return go(shown + 1);
            onClose();
            onStart?.();
          }}
          style={{ flex: 2, borderRadius: 14, paddingVertical: 14, alignItems: 'center', backgroundColor: CHARA.color, shadowColor: CHARA.color, shadowOpacity: 0.8, shadowRadius: 12 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>{last ? (onStart ? '推しを登録する' : 'とじる') : 'つぎへ'}</Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

/** 設定の「使い方」から開くとき */
export function Tutorial({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <TutorialBody onClose={onClose} />
    </Modal>
  );
}

/**
 * 初回だけ自動で出す。
 * 起動の途中は iOS の画面（Modal）を開け閉めしない。開く・閉じる動きの途中に次の開け閉めが重なると、iOS は
 * あとのほうを行わず、アプリだけが閉じた（開いた）つもりになって操作できなくなるため、上に重ねた View で出す
 */
export function FirstRunTutorial() {
  const { ready, data, update } = useStore();
  const visible = ready && !data.tutorialDone;
  useEffect(() => {
    if (!visible) return;
    trail('説明を表示');
    return () => trail('説明を閉じた');
  }, [visible]);
  if (!visible) return null;
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <TutorialBody
        onClose={() => update((d) => ({ ...d, tutorialDone: true }))}
        onStart={() => router.push({ pathname: '/oshi/edit', params: { first: '1' } })}
      />
    </View>
  );
}
