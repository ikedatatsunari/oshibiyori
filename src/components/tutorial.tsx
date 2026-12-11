import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, Text, View } from 'react-native';

import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { useStore } from '@/lib/store';

import { ItemImg } from './decor';

/** 龍青が機能を説明する。セリフはキャラ設定（口数少なめ・推しの記念日は忘れない）に合わせる */
const STEPS: { title: string; line: string; icon?: string }[] = [
  { title: 'はじめまして', line: `……${CHARA.name}。\n今日から、お前の推し活を手伝う。` },
  { title: '推しを登録', line: '名前と写真と推しカラーを入れて。\nとりあえず俺が入ってる。……消してもいいけど。', icon: 'pink_heart' },
  { title: '記念日と通知', line: '誕生日やデビュー日を入れれば、前の日と当日に知らせる。\n100日、1000日のキリ番も勝手に数えておく。', icon: 'birthday_cake' },
  { title: 'ウィジェット', line: 'ホーム画面とロック画面に「あと何日」を出せる。\n長押し →「編集」→ ウィジェットを追加。', icon: 'mobile_phone' },
  { title: 'お祝い画像', line: '当日はお祝い画像を作って、そのまま投稿できる。\nテンプレもフォントもたくさんある。……俺とのコラボもな。', icon: 'camera_with_flash' },
  { title: 'マイホームとアイテム', line: '毎日開くとアイテムが届く。\nマイホームで自由に飾れ。なぞると動く、長押しで回る。', icon: 'wrapped_gift' },
  { title: '推し活ログ', line: 'ライブも配信もグッズも、記録しておけ。\nいくら使ったかも見える。……使いすぎるなよ。', icon: 'admission_tickets' },
  { title: 'さあ、はじめよう', line: '……以上。\nわからなくなったら「着せ替え」の画面から呼んで。' },
];

export function Tutorial({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [fade] = useState(() => new Animated.Value(0));
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [i, fade]);

  const close = () => {
    setI(0);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={close}>
      <LinearGradient colors={['#10306B', '#0A1633', '#050913']} style={{ flex: 1, paddingTop: 60, paddingBottom: 40, paddingHorizontal: 22 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: CHARA.theme.text, fontSize: 12, letterSpacing: 2 }}>
            {i + 1} / {STEPS.length}　{step.title}
          </Text>
          {!last ? (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={close}>
              <Text style={{ color: '#8FB7D9', fontSize: 13 }}>スキップ</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <View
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
            }}
          />
          <Image source={CHARA_IMAGES.ryusei_chibi} style={{ width: 230, height: 348 }} contentFit="contain" accessibilityLabel={CHARA.name} />
          {step.icon ? (
            <Animated.View style={{ position: 'absolute', right: 10, top: 30, opacity: fade }}>
              <ItemImg name={step.icon} size={84} />
            </Animated.View>
          ) : null}
        </View>

        <Animated.View style={{ opacity: fade, backgroundColor: '#FFFFFFF2', borderRadius: 22, padding: 18, gap: 6, borderWidth: 2, borderColor: CHARA.theme.glow }}>
          <Text style={{ color: CHARA.color, fontWeight: '900', fontSize: 13 }}>{CHARA.shortName}</Text>
          <Text style={{ color: '#13203A', fontSize: 16, lineHeight: 25, fontWeight: '600' }}>{step.line}</Text>
        </Animated.View>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 16 }}>
          {STEPS.map((_, k) => (
            <View key={k} style={{ width: k === i ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: k === i ? CHARA.theme.glow : '#FFFFFF44' }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {i > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => setI(i - 1)} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#FFFFFF55' }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 16 }}>もどる</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => (last ? close() : setI(i + 1))}
            style={{ flex: 2, borderRadius: 14, paddingVertical: 14, alignItems: 'center', backgroundColor: CHARA.color, shadowColor: CHARA.color, shadowOpacity: 0.8, shadowRadius: 12 }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>{last ? 'はじめる' : 'つぎへ'}</Text>
          </Pressable>
        </View>
      </LinearGradient>
    </Modal>
  );
}

/** 初回だけ自動で出す */
export function FirstRunTutorial() {
  const { ready, data, update } = useStore();
  return <Tutorial visible={ready && !data.tutorialDone} onClose={() => update((d) => ({ ...d, tutorialDone: true }))} />;
}
