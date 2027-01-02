// 龍青の案内。登録 → 本物のホームでの機能紹介 → SSR確定ガチャ → ショップの紹介 を、光るボタンに沿って進む。
//
// ルートに重ねた View で出し、登録もこの中で済ませる。iOS の画面（Modal）を開け閉めする途中に次の開け閉めが重なると
// 操作できなくなるため（2026-12-26 の初回起動の固まり）。Modal は開封の演出とショップだけで、どちらも押したときに1つずつ開く
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA } from '@/lib/chara';
import { formatYMD } from '@/lib/dates';
import { newGachaState, pullStarter, type PullResult } from '@/lib/gacha/engine';
import { deleteFileQuietly } from '@/lib/photos';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useStore } from '@/lib/store';
import { autoPlaySong, stopSong } from '@/lib/song-player';
import { homeToTop } from '@/lib/tour-spot';
import { trail } from '@/lib/trail';
import { CHAPTERS, endGuide, giftOshiId, guideNext, guideOpen, guideStep, guideSteps, pauseGuide, register, setGuide, type GuideDraft, type GuideStep } from '@/lib/tutorial';
import { OutsideScreen } from '@/lib/use-visible';

import { BackgroundArt } from '../decor-art';
import { OpenSequence } from '../gacha/open-gate';
import { sfx } from '../gacha/holo';
import { HomePanel } from '../home-look';
import { GachaBack, GiftStep, OfferStep } from './gift';
import { BeatScope, Bubble, Fade, fill, FONT_MAX, GlowButton, PlainButton, Veil } from './parts';
import { RegisterStep } from './register';
import { isTour, TourStep, type Lit } from './tour';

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

/** 前の段の説明が消える時間。消えてから次の段に替える */
const OUT_MS = 130;
/** 章の背景が溶けて替わる時間 */
const CHAPTER_MS = 420;
/** 案内を閉じて、ホームが見えるまで */
const CLOSE_MS = 340;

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
  // 閉じるとき、板の中身が先に消えないように、最後に出した板を覚えておく
  const [card, setCard] = useState<Exclude<Panel, null>>(panel ?? 'pause');
  if (panel && panel !== card) setCard(panel);

  // step は「いるべき段」、view は「いま見えている段」。説明が消えてから view を替え、次の説明が出る用意ができたら見せる。
  // 背景と幕の窓は別の層で、消えずに次へ動く
  const [view, setView] = useState(step);
  const [body] = useState(() => new Animated.Value(0));
  const [ready, setReady] = useState<GuideStep | null>(null);
  const [lamp, setLamp] = useState<Lit | null>(null);
  const [covered, setCovered] = useState(false);
  const here = view === step && !show && (!isTour(view) || ready === view);
  useEffect(() => {
    if (show || view === step) return;
    const a = Animated.timing(body, { toValue: 0, duration: OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true });
    a.start();
    const t = setTimeout(() => {
      body.setValue(0);
      setView(step);
      setReady(null);
    }, OUT_MS + 10);
    return () => clearTimeout(t);
  }, [show, view, step, body]);
  useEffect(() => {
    if (!here) return;
    // 紹介では、窓が説明の後ろを通りすぎてから出す
    const a = Animated.timing(body, { toValue: 1, delay: isTour(view) && !reduce ? 200 : 0, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [here, view, reduce, body]);
  useEffect(() => {
    // 場所を測れない・動きが止まったときも、説明が見えないままにしない
    if (show || view !== step) return;
    const t = setTimeout(() => body.setValue(1), 1400);
    return () => clearTimeout(t);
  }, [show, view, step, body]);

  // 案内ぜんたい。設定やホームから開き直したときはふわっと出し、終わるときはホームに溶けて消える
  const [root] = useState(() => new Animated.Value(data.tutorialDone ? 0 : 1));
  const [closing, setClosing] = useState(false);
  const leaving = useRef(false);
  useEffect(() => {
    const a = Animated.timing(root, { toValue: 1, duration: CLOSE_MS, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [root]);
  const close = (after: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    setClosing(true);
    homeToTop();
    Animated.timing(root, { toValue: 0, duration: CLOSE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    setTimeout(after, CLOSE_MS + 20);
  };
  // 自分で取り込んだ曲は紹介の間も流したままにし（Appleの試聴は曲の段だけ）、ガチャの音と重ならないように、ガチャの章では止める
  const inGift = step === 'gift' || step === 'offer';
  useEffect(() => {
    if (inGift) stopSong();
  }, [inGift]);

  useEffect(() => trail(`案内 ${step}`), [step]);

  const go = useCallback((to: GuideStep) => update((d) => setGuide(d, { step: to, open: true }, CHARA)), [update]);
  const saveDraft = useCallback((draft: GuideDraft) => update((d) => setGuide(d, { draft }, CHARA)), [update]);
  const prev = guideNext(data, CHARA, -1);
  const next = guideNext(data, CHARA, 1);

  /** 終わる。toGacha は、ガチャの画面へ進むとき（ホームの曲は流さない） */
  const finish = (toGacha = false) => {
    const home = data.oshis.find((o) => o.id === data.homeOshiId);
    close(() => {
      let files: string[] = [];
      update((d) => {
        const r = endGuide(d);
        files = r.files;
        return r.data;
      });
      files.forEach(deleteFileQuietly);
      // はじめての人の曲は、ホームが自分で流し始める。見直した人は、ガチャの章で止めた曲を戻す
      if (!toGacha && data.tutorialDone && data.songAutoplay !== false && home) autoPlaySong(home.song);
    });
  };
  const forward = () => {
    Haptics.selectionAsync().catch(() => {});
    if (next) go(next);
    else finish();
  };
  const leave = () => {
    close(() => update((d) => pauseGuide(d, CHARA)));
  };
  /** とばす。確定ガチャがまだなら、つづきはガチャからにする */
  const skipHome = () => {
    if (!steps.includes('gift') || data.gacha?.starterPull) return finish();
    close(() => update((d) => pauseGuide(setGuide(d, { step: 'gift' }, CHARA), CHARA)));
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
    if (!reduce) setLit((n) => n + 1);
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
  const gift = view === 'gift' || view === 'offer';
  const rise = { flex: 1, opacity: body, transform: [{ translateY: body.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] };
  return (
    <Animated.View accessibilityViewIsModal={!closing} pointerEvents={closing ? 'none' : 'auto'} style={[fill, { opacity: root }]}>
      <StatusBar style="light" />
      {/* 背景の層。下から、ホームにかける幕、夜の街、ガチャの背景。幕は一度出したら残す（章が替わる途中で、ホームが明るく透けないように） */}
      <Fade on={!!lamp} ms={CHAPTER_MS}>
        {lamp ? <Veil hole={lamp.hole} radius={lamp.radius} still={reduce} /> : null}
      </Fade>
      <Fade on={!tour && !inGift} ms={CHAPTER_MS} appear={false}>
        <Backdrop />
      </Fade>
      <Fade on={inGift} ms={CHAPTER_MS} appear={false}>
        <GachaBack />
      </Fade>
      <BeatScope still={still}>
        {covered ? null : (
          <View style={{ flex: 1 }} pointerEvents={here ? 'auto' : 'none'} accessibilityElementsHidden={panel !== null} importantForAccessibility={panel ? 'no-hide-descendants' : 'auto'}>
            {isTour(view) ? (
              <Animated.View style={rise}>
                <TourStep step={view} still={still} reduce={reduce} top={insets.top + HEAD} onBack={prev ? () => go(prev) : undefined} onNext={forward} last={!next} onLit={setLamp} onReady={setReady} />
              </Animated.View>
            ) : gift ? (
              <Animated.View style={[rise, { paddingTop: insets.top + HEAD }]}>
                {view === 'gift' ? (
                  <GiftStep still={still} oshi={oshi} opening={!!show} onBack={prev ? () => go(prev) : undefined} onPull={pullGift} onNext={forward} onRegister={steps.includes('photo') ? () => go('photo') : undefined} />
                ) : (
                  <OfferStep
                    still={still}
                    oshi={oshi}
                    onHome={() => finish()}
                    onGacha={() => {
                      // 先にガチャの画面を下に開き、案内が溶けるとそこにいるようにする
                      if (!leaving.current) router.push('/gacha');
                      finish(true);
                    }}
                  />
                )}
              </Animated.View>
            ) : (
              <View style={{ flex: 1, paddingTop: insets.top + HEAD }}>
                <RegisterStep step={view} panel={body} still={still} onDraft={saveDraft} onSave={saveOshi} onGo={go} />
              </View>
            )}
            {/* 開封の画面を閉じたあとは、説明といっしょに出す */}
            <Fade on={!show} appear={false}>
              <Header step={step} steps={steps} top={insets.top} still={reduce} onPause={() => setPanel('pause')} skip={step === 'offer' ? undefined : () => setPanel('skip')} onClose={() => finish()} />
            </Fade>
          </View>
        )}
        <Fade on={!!panel} ms={220}>
          <PanelCard
            panel={card}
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
        </Fade>
      </BeatScope>
      <Flash n={lit} />
      {show ? (
        <OpenSequence
          results={show}
          oshi={oshi}
          backdrop={<GachaBack />}
          onCover={() => setCovered(true)}
          onLeave={() => {
            body.setValue(0);
            setView('offer');
            setCovered(false);
          }}
          onClose={() => {
            pulling.current = false;
            setShow(null);
          }}
        />
      ) : null}
    </Animated.View>
  );
}

/** 上の1行の高さ */
const HEAD = 52;

function Header({ step, steps, top, still, onPause, skip, onClose }: { step: GuideStep; steps: GuideStep[]; top: number; still: boolean; onPause: () => void; skip?: () => void; onClose: () => void }) {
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
              <Meter to={done / mine.length} still={still} />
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

/** 章の進み具合。段が進むと伸びる */
function Meter({ to, still }: { to: number; still: boolean }) {
  const [v] = useState(() => new Animated.Value(to));
  useEffect(() => {
    if (still) return v.setValue(to);
    const a = Animated.timing(v, { toValue: to, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [to, still, v]);
  return (
    <View style={{ height: 5, borderRadius: 3, backgroundColor: '#FFFFFF3D', overflow: 'hidden' }}>
      <Animated.View style={{ height: 5, transformOrigin: 'left', transform: [{ scaleX: v }] }}>
        <LinearGradient colors={['#FFF6C9', '#F2C75C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/** 登録が終わって自分のホームに変わる瞬間の光。n が増えるたびに1回 */
function Flash({ n }: { n: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!n) return;
    const a = Animated.sequence([
      Animated.timing(v, { toValue: 0.34, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    a.start();
    return () => {
      a.stop();
      v.setValue(0);
    };
  }, [n, v]);
  return <Animated.View pointerEvents="none" style={[fill, { backgroundColor: '#FFF6DC', opacity: v }]} />;
}

function PanelCard({ panel, gift, atGift, onContinue, onRestart, onLeave, onGift, onSkipHome }: { panel: Exclude<Panel, null>; gift: boolean; atGift: boolean; onContinue: () => void; onRestart: () => void; onLeave: () => void; onGift: () => void; onSkipHome: () => void }) {
  const line = panel === 'skip' ? '急いでる？\nいいよ、またあとで。' : panel === 'resume' ? 'おかえり。\n続き、ここからだよ。' : 'ゆっくりでいいよ。\n待ってるから。';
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
