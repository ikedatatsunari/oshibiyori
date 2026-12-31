// 龍青の案内。登録 → 本物のホームでの機能紹介 → SSR確定ガチャ → ショップの紹介 を、光るボタンに沿って進む。
//
// ルートに重ねた View で出し、登録もこの中で済ませる。iOS の画面（Modal）を開け閉めする途中に次の開け閉めが重なると
// 操作できなくなるため（2026-12-26 の初回起動の固まり）。Modal は開封の演出とショップだけで、どちらも押したときに1つずつ開く
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA } from '@/lib/chara';
import { formatYMD } from '@/lib/dates';
import { newGachaState, pullStarter, type PullResult } from '@/lib/gacha/engine';
import { deleteFileQuietly } from '@/lib/photos';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useStore } from '@/lib/store';
import { homeToTop } from '@/lib/tour-spot';
import { trail } from '@/lib/trail';
import { CHAPTERS, endGuide, giftOshiId, guideNext, guideOpen, guideStep, guideSteps, pauseGuide, register, setGuide, type GuideDraft, type GuideStep } from '@/lib/tutorial';
import { OutsideScreen } from '@/lib/use-visible';

import { BackgroundArt } from '../decor-art';
import { OpenSequence } from '../gacha/open-gate';
import { sfx } from '../gacha/holo';
import { HomePanel } from '../home-look';
import { GiftStep, OfferStep } from './gift';
import { BeatScope, Bubble, fill, FONT_MAX, GlowButton, PlainButton } from './parts';
import { RegisterStep } from './register';
import { isTour, TourStep } from './tour';

export function Guide() {
  const { ready, data } = useStore();
  const visible = ready && guideOpen(data);
  useEffect(() => {
    if (!visible) return;
    trail('案内を表示');
    return () => trail('案内を閉じた');
  }, [visible]);
  if (!visible) return null;
  return (
    <OutsideScreen value={true}>
      <GuideBody />
    </OutsideScreen>
  );
}

/** 重ねて出す板。pause=一時停止、resume=開き直したとき、skip=とばす前の確認 */
type Panel = 'pause' | 'resume' | 'skip' | null;

function GuideBody() {
  const { data, update, saveNow } = useStore();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const step = guideStep(data, CHARA);
  const steps = guideSteps(data, CHARA);
  // 途中でアプリを閉じた人が開き直したときは、つづきから始めるかを聞く
  const [panel, setPanel] = useState<Panel>(() => (!data.tutorialDone && data.tutorial && step !== steps[0] ? 'resume' : null));
  const [show, setShow] = useState<PullResult[] | null>(null);
  const [lit, setLit] = useState(0);
  const pulling = useRef(false);
  const still = reduce || panel !== null;

  useEffect(() => trail(`案内 ${step}`), [step]);

  const go = useCallback((to: GuideStep) => update((d) => setGuide(d, { step: to, open: true }, CHARA)), [update]);
  const saveDraft = useCallback((draft: GuideDraft) => update((d) => setGuide(d, { draft }, CHARA)), [update]);
  const prev = guideNext(data, CHARA, -1);
  const next = guideNext(data, CHARA, 1);

  const finish = () => {
    let files: string[] = [];
    update((d) => {
      const r = endGuide(d);
      files = r.files;
      return r.data;
    });
    files.forEach(deleteFileQuietly);
    homeToTop();
  };
  const forward = () => {
    Haptics.selectionAsync().catch(() => {});
    if (next) go(next);
    else finish();
  };
  const leave = () => {
    update((d) => pauseGuide(d, CHARA));
    homeToTop();
  };
  /** とばす。確定ガチャがまだなら、つづきはガチャからにする */
  const skipHome = () => {
    if (!steps.includes('gift') || data.gacha?.starterPull) return finish();
    update((d) => pauseGuide(setGuide(d, { step: 'gift' }, CHARA), CHARA));
    homeToTop();
  };

  const saveOshi = (draft: GuideDraft) => {
    let files: string[] = [];
    update((d) => {
      const r = register(setGuide(d, { draft }, CHARA), draft, CHARA, new Date());
      files = r.files;
      return setGuide(r.data, { step: 'home' }, CHARA);
    });
    // 書き終えてから前の写真を消す（書く前に終わっても、写真のない推しが残らないように）
    saveNow()
      .then(() => files.forEach(deleteFileQuietly))
      .catch(() => {});
    sfx('reveal', 0.7);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setLit((n) => n + 1);
  };

  const pullGift = () => {
    if (pulling.current) return;
    pulling.current = true;
    let got = null as PullResult | null;
    update((d) => {
      const oshiId = giftOshiId(d, CHARA);
      const r = pullStarter(d.gacha ?? newGachaState(), { today: formatYMD(new Date()), oshiId });
      if (!r) return d;
      got = r.result;
      // 景品を入れるのと「引いた」の印は同じ1回の保存。演出の途中で閉じても、失われず、もう一度は引けない
      return setGuide({ ...d, gacha: r.state }, { step: 'offer', gift: { item: r.result.item.id, oshiId } }, CHARA);
    });
    const result = got;
    if (!result) {
      pulling.current = false;
      return;
    }
    setShow([result]);
    saveNow().catch(() => {});
  };

  const oshi = data.oshis.find((o) => o.id === giftOshiId(data, CHARA));
  const tour = isTour(step);
  return (
    <View accessibilityViewIsModal style={fill}>
      <StatusBar style="light" />
      {tour ? null : <Backdrop />}
      <BeatScope still={still}>
        {show ? null : (
          <View style={{ flex: 1 }} accessibilityElementsHidden={panel !== null} importantForAccessibility={panel ? 'no-hide-descendants' : 'auto'}>
            {tour ? (
              <TourStep step={step} still={still} top={insets.top + HEAD} onBack={prev ? () => go(prev) : undefined} onNext={forward} last={!next} />
            ) : (
              <Enter key={step === 'gift' || step === 'offer' ? step : 'register'} still={reduce}>
                <View style={{ flex: 1, paddingTop: insets.top + HEAD }}>
                  {step === 'gift' ? (
                    <GiftStep still={still} oshi={oshi} onBack={prev ? () => go(prev) : undefined} onPull={pullGift} onNext={forward} onRegister={steps.includes('photo') ? () => go('photo') : undefined} />
                  ) : step === 'offer' ? (
                    <OfferStep
                      still={still}
                      oshi={oshi}
                      onHome={finish}
                      onGacha={() => {
                        finish();
                        router.push('/gacha');
                      }}
                    />
                  ) : (
                    <RegisterStep step={step} still={still} onDraft={saveDraft} onSave={saveOshi} onGo={go} />
                  )}
                </View>
              </Enter>
            )}
            <Header step={step} steps={steps} top={insets.top} onPause={() => setPanel('pause')} skip={step === 'offer' ? undefined : () => setPanel('skip')} onClose={finish} />
          </View>
        )}
        {panel ? (
          <PanelCard
            panel={panel}
            gift={steps.includes('gift') && !data.gacha?.starterPull}
            atGift={step === 'gift'}
            onContinue={() => setPanel(null)}
            onRestart={() => {
              go(steps[0]);
              setPanel(null);
            }}
            onLeave={leave}
            onGift={() => {
              go('gift');
              setPanel(null);
            }}
            onSkipHome={skipHome}
          />
        ) : null}
      </BeatScope>
      <Flash n={reduce ? 0 : lit} />
      {show ? (
        <OpenSequence
          results={show}
          oshi={oshi}
          onClose={() => {
            pulling.current = false;
            setShow(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** 上の1行の高さ */
const HEAD = 52;

function Header({ step, steps, top, onPause, skip, onClose }: { step: GuideStep; steps: GuideStep[]; top: number; onPause: () => void; skip?: () => void; onClose: () => void }) {
  const at = steps.indexOf(step);
  return (
    <View style={{ position: 'absolute', left: 14, right: 14, top: top + 4, height: 42, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="一時停止" hitSlop={8} onPress={onPause} style={round}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <View style={bar} />
          <View style={bar} />
        </View>
      </Pressable>
      <View accessible accessibilityLabel={`案内、${steps.length}つのうち${at + 1}つ目`} style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
        {CHAPTERS.map((c) => {
          const mine = steps.filter((x) => c.steps.includes(x));
          if (!mine.length) return null;
          const done = mine.filter((x) => steps.indexOf(x) <= at).length;
          const now = c.steps.includes(step);
          return (
            <View key={c.label} style={{ flex: mine.length, gap: 3 }}>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: now ? '#FFE9A3' : '#FFFFFFB0', fontWeight: '900', fontSize: 10, textShadowColor: '#000000AA', textShadowRadius: 3 }}>
                {c.label}
              </Text>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: '#FFFFFF3D', overflow: 'hidden' }}>
                <LinearGradient colors={['#FFF6C9', '#F2C75C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: 5, borderRadius: 3, width: `${(done / mine.length) * 100}%` }} />
              </View>
            </View>
          );
        })}
      </View>
      {skip ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={skip} style={[pill, { paddingHorizontal: 14 }]}>
          <Text maxFontSizeMultiplier={1.15} style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
            スキップ
          </Text>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="とじてホームへ" hitSlop={8} onPress={onClose} style={round}>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 20, marginTop: -2 }}>
            ×
          </Text>
        </Pressable>
      )}
    </View>
  );
}
const pill = { height: 38, borderRadius: 19, backgroundColor: '#0A1633B8', borderWidth: 1, borderColor: '#FFFFFF66', alignItems: 'center', justifyContent: 'center' } as const;
const round = { ...pill, width: 38 } as const;
const bar = { width: 4, height: 14, borderRadius: 1.5, backgroundColor: '#FFFFFF' } as const;

/** 登録とガチャの後ろ：ホームの見本と同じ夜の街あかり */
function Backdrop() {
  return (
    <View style={[fill, { backgroundColor: '#050913' }]}>
      <BackgroundArt id="bg-city" />
      <LinearGradient colors={['#050913B0', '#0A163355', '#050913E8']} locations={[0, 0.42, 1]} style={fill} />
    </View>
  );
}

/** 段が変わったときに、ふわっと出す */
function Enter({ still, children }: { still: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(still ? 1 : 0));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    const safety = setTimeout(() => v.setValue(1), 700);
    return () => {
      a.stop();
      clearTimeout(safety);
    };
  }, [v]);
  return <Animated.View style={{ flex: 1, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>{children}</Animated.View>;
}

/** 登録が終わって自分のホームに変わる瞬間の光。n が増えるたびに1回 */
function Flash({ n }: { n: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!n) return;
    v.setValue(1);
    const a = Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true });
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [n, v]);
  return <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#FFF6DC', opacity: v }]} />;
}

function PanelCard({ panel, gift, atGift, onContinue, onRestart, onLeave, onGift, onSkipHome }: { panel: Exclude<Panel, null>; gift: boolean; atGift: boolean; onContinue: () => void; onRestart: () => void; onLeave: () => void; onGift: () => void; onSkipHome: () => void }) {
  const line = panel === 'skip' ? 'お急ぎですね。\n大丈夫ですよ。' : panel === 'resume' ? 'おかえりなさい。\nつづきから始めましょう。' : 'お待ちしています。\nいつでも続けられます。';
  const title = panel === 'skip' ? '案内をとばしますか？' : panel === 'resume' ? '案内のつづき' : '一時停止中';
  useEffect(() => AccessibilityInfo.announceForAccessibility(title), [title]);
  return (
    <View accessibilityViewIsModal style={[fill, { backgroundColor: '#050913D9', justifyContent: 'center', padding: 20, gap: 14 }]}>
      <Bubble line={line} still />
      <HomePanel radius={24} style={{ padding: 18, gap: 12 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={FONT_MAX} style={{ color: '#2B2233', fontWeight: '900', fontSize: 18, textAlign: 'center' }}>
          {title}
        </Text>
        {panel === 'skip' ? (
          <>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: '#5B4F66', fontSize: 13, lineHeight: 20 }}>
              {gift ? 'SSR確定ガチャの1回は残ります。ホームの「案内のつづき」か、設定の「使い方を聞く」から引けます。' : '案内は、設定の「使い方を聞く」からまた見られます。'}
            </Text>
            {gift && !atGift ? <GlowButton title="SSR確定ガチャへ進む" onPress={onGift} style={{ marginVertical: 6 }} /> : null}
            <PlainButton onPanel title="とばしてホームへ" onPress={onSkipHome} />
            <PlainButton onPanel title="案内にもどる" onPress={onContinue} />
          </>
        ) : (
          <>
            <GlowButton title="つづける" onPress={onContinue} style={{ marginVertical: 6 }} />
            <PlainButton onPanel title="はじめから見る" onPress={onRestart} />
            <PlainButton onPanel title="あとで続ける（ホームへ）" onPress={onLeave} />
          </>
        )}
      </HomePanel>
    </View>
  );
}
