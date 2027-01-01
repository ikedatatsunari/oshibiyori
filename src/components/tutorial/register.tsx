// 案内の登録：写真 → 名前 → 記念日。選んだ写真と名前は、ホームと同じ「白い出窓」にその場で映る
import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { dayCountSince, formatYMD, parseYMD, toLocalDate } from '@/lib/dates';
import { deleteFileQuietly, pickPhoto, storeOshiPhoto } from '@/lib/photos';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { draftDaysLeft, type GuideDraft, type GuideKind, type GuideStep } from '@/lib/tutorial';
import { KIND_LABELS } from '@/lib/types';

import { FramedPhoto } from '../decor';
import { SoftGlow } from '../gacha/card-frame';
import { GoldRing, HomePanel, HomeWindow, STAND_Y } from '../home-look';
import { Chip } from '../ui';
import { Actions, Bubble, FONT_MAX, Glow, GlowButton, PlainButton } from './parts';

const KINDS: GuideKind[] = ['birthday', 'oshi-start', 'debut'];
/** 窓の高さは、幅のこれだけ（ホームの推しの窓と同じ） */
const WINDOW = 0.78;
/** 窓の上の飾りがはみ出す高さ（幅に対して） */
const CREST = 0.09;
/** 龍青が窓の上に飛び出す高さ（幅に対して。ホームと同じ） */
const POP = 0.34;

type Props = {
  step: GuideStep;
  /** 下の説明とボタンの濃さ（0→1）。段の切り替えで案内の土台が動かす */
  panel: Animated.Value;
  still: boolean;
  onDraft: (d: GuideDraft) => void;
  /** 登録して、次の章へ */
  onSave: (d: GuideDraft) => void;
  onGo: (s: GuideStep) => void;
};

export function RegisterStep({ step, panel, still, onDraft, onSave, onGo }: Props) {
  const { data } = useStore();
  const [fresh] = useState<GuideDraft>(() => ({ oshiId: newId(), dayId: newId(), name: '', kind: 'birthday' }));
  const draft = data.tutorial?.draft ?? fresh;
  // 窓は段が変わっても置いたままにするので、写真を選ぶところと名前は、ここで持つ
  const photo = usePhoto(draft, onDraft);
  const [name, setName] = useState(draft.name);
  useEffect(() => {
    if (name === draft.name) return;
    // 打つたびには保存せず、手が止まったら残す（途中で閉じても、続きから打てる）
    const t = setTimeout(() => onDraft({ ...draft, name }), 500);
    return () => clearTimeout(t);
  }, [name, draft, onDraft]);

  const choosing = step === 'photo';
  // 窓は、写真から名前へは置いたまま。龍青から窓へ、窓から小さな写真へは、溶けるように替える
  const short = useWindowDimensions().height < 740;
  const scene = (s: GuideStep) => (s === 'photo' || s === 'name' ? 'window' : s === 'day' ? (short ? 'small' : 'window') : s);
  return (
    <Layout
      panel={panel}
      scene={scene(step)}
      still={still}
      stage={(s, w, h) =>
        s === 'greet' ? (
          h > 120 ? <GreetStage w={w} h={h} /> : null
        ) : h > 170 ? (
          <OshiWindow draft={{ ...draft, name: choosing ? '' : name }} w={w} h={h} onPick={choosing ? photo.pick : undefined} busy={photo.busy} glow={choosing && !draft.photoUri && !photo.busy} />
        ) : h > 44 ? (
          <FramedPhoto oshi={{ name, colors: ['#FF6FA5'], photoUri: draft.photoUri }} size={h - 10} />
        ) : null
      }>
      {step === 'greet' ? (
        <>
          <Bubble still={still} line={`俺は${CHARA.name}。\n推しの大事な日、\n忘れないように覚えとくよ。`} small="入れるのは写真・名前・記念日だけです" />
          <GlowButton title="はじめる" hint="ここをタップ" onPress={() => onGo('photo')} />
        </>
      ) : choosing ? (
        <PhotoStep draft={draft} still={still} photo={photo} onGo={onGo} />
      ) : step === 'name' ? (
        <NameStep name={name} setName={setName} still={still} onGo={onGo} onDone={(n) => onDraft({ ...draft, name: n })} />
      ) : (
        <DayStep draft={draft} still={still} onDraft={onDraft} onGo={onGo} onSave={onSave} />
      )}
    </Layout>
  );
}

/** 上に絵、下に吹き出しと操作。キーボードが出ると下がせり上がり、絵は残った高さに合わせて小さくなる */
function Layout({ stage, scene, panel, still, children }: { stage: (scene: string, w: number, h: number) => ReactNode; /** 絵の種類。変わると、前の絵に重ねて溶けるように替える */ scene: string; panel: Animated.Value; still: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // 絵が替わるときは、前の絵を前の大きさのまま残し、次の絵が上に出てから消す（間に何もない画面をはさまない）
  const [now, setNow] = useState(scene);
  const [ghost, setGhost] = useState<{ scene: string; w: number; h: number } | null>(null);
  const [mix] = useState(() => new Animated.Value(1));
  if (scene !== now) {
    setNow(scene);
    setGhost(size && { scene: now, ...size });
  }
  useLayoutEffect(() => {
    if (!ghost) return;
    mix.setValue(0);
    Animated.timing(mix, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    // 動きが途中で止まっても、絵が半分のまま残らないように、時間でも終わらせる
    const t = setTimeout(() => {
      mix.setValue(1);
      setGhost(null);
    }, 480);
    return () => clearTimeout(t);
  }, [ghost, mix]);
  // 下の高さが変わると絵の場所と大きさも変わる。跳ばずに、前の場所から滑らせる
  const h = size?.h ?? 0;
  const from = useRef(0);
  const [move] = useState(() => ({ y: new Animated.Value(0), s: new Animated.Value(1) }));
  useLayoutEffect(() => {
    const old = from.current;
    from.current = h;
    if (!old || !h || old === h || still) return;
    move.y.setValue((old - h) / 2);
    move.s.setValue(Math.min(1.35, Math.max(0.7, old / h)));
    const a = Animated.parallel([move.y, move.s].map((v, i) => Animated.timing(v, { toValue: i, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true })));
    a.start();
    return () => {
      a.stop();
      move.y.setValue(0);
      move.s.setValue(1);
    };
  }, [h, still, move]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={{ flex: 1, minHeight: 0, overflow: ghost ? 'visible' : 'hidden' }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {ghost ? (
          <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', left: 0, top: 0, width: ghost.w, height: ghost.h, alignItems: 'center', justifyContent: 'center', opacity: mix.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0] }) }}>{stage(ghost.scene, ghost.w, ghost.h)}</Animated.View>
        ) : null}
        {size ? (
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: size.w, height: size.h, alignItems: 'center', justifyContent: 'center', opacity: mix.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: move.y }, { scale: move.s }] }}>{stage(scene, size.w, size.h)}</Animated.View>
        ) : null}
      </View>
      <Animated.View style={{ flexShrink: 1, paddingBottom: insets.bottom + 14, opacity: panel, transform: [{ translateY: panel.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 34, paddingBottom: 14, gap: 16 }}>
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

function GreetStage({ w, h }: { w: number; h: number }) {
  const ww = Math.min(w - 36, (h - 14) / (WINDOW + POP), 460);
  const foot = (ww / 2) * STAND_Y;
  return (
    <View style={{ width: ww, height: ww * (WINDOW + POP) }}>
      <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <HomeWindow w={ww} h={ww * WINDOW} colors={CHARA.colors}>
          <SoftGlow color="#1A1030" style={{ left: ww * 0.27, width: ww * 0.46, bottom: foot - ww * 0.035, height: ww * 0.085, opacity: 0.75 }} />
        </HomeWindow>
      </View>
      <Image source={CHARA_IMAGES.ryusei_sticker} accessibilityLabel={CHARA.name} contentFit="contain" contentPosition="bottom" style={{ position: 'absolute', left: 0, right: 0, bottom: foot, height: ww * (WINDOW + POP) - foot }} />
    </View>
  );
}

/** 出窓の中の推し。写真がなければ、選ぶための丸い板 */
function OshiWindow({ draft, w, h, onPick, busy, glow }: { draft: GuideDraft; w: number; h: number; onPick?: () => void; busy?: boolean; glow?: boolean }) {
  // 窓の上の飾りは、窓の高さより少し上に出る
  const ww = Math.min(w - 40, (h - 8) / (WINDOW + CREST), 460);
  const wh = ww * WINDOW;
  const photo = wh * 0.62;
  const name = draft.name.trim();
  return (
    <View style={{ paddingTop: ww * CREST }}>
    <HomeWindow w={ww} h={wh} colors={['#FF6FA5']}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: wh * 0.06, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        {draft.photoUri || (name && !onPick) ? (
          <Pressable disabled={!onPick || busy} accessibilityRole={onPick ? 'button' : 'image'} accessibilityLabel={onPick ? '写真を選び直す' : `${name || '推し'}の写真`} onPress={onPick}>
            <FramedPhoto oshi={{ name, colors: ['#FF6FA5'], photoUri: draft.photoUri }} size={photo} />
          </Pressable>
        ) : (
          <Glow on={!!glow} radius={photo / 2}>
            <Pressable accessibilityRole="button" accessibilityLabel="写真を選ぶ" disabled={!onPick || busy} onPress={onPick} style={{ width: photo, height: photo, borderRadius: photo / 2, backgroundColor: '#FFFBF5', alignItems: 'center', justifyContent: 'center' }}>
              <GoldRing size={photo} width={3} />
              <Text allowFontScaling={false} style={{ color: '#D92B78', fontSize: photo * 0.42, lineHeight: photo * 0.5, fontWeight: '300' }}>
                ＋
              </Text>
              <Text allowFontScaling={false} style={{ color: T.text, fontWeight: '800', fontSize: Math.max(10, photo * 0.1) }}>推しの写真</Text>
            </Pressable>
          </Glow>
        )}
        {busy ? <ActivityIndicator size="large" color="#FFFFFF" style={{ position: 'absolute' }} /> : null}
      </View>
      {name ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: wh * 0.02, alignItems: 'center' }}>
          <HomePanel radius={12} rim={1.6} style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            <Text allowFontScaling={false} numberOfLines={1} style={{ maxWidth: ww * 0.7, color: '#B3246A', fontWeight: '900', fontSize: Math.max(13, wh * 0.085) }}>
              {name}
            </Text>
          </HomePanel>
        </View>
      ) : null}
    </HomeWindow>
    </View>
  );
}

type Photo = { pick: () => Promise<void>; busy: boolean; note: 'none' | 'failed' | null };

/** 写真を選んで端末に保存し、下書きに入れる */
function usePhoto(draft: GuideDraft, onDraft: (d: GuideDraft) => void): Photo {
  const { data } = useStore();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Photo['note']>(null);
  const picking = useRef(false);
  const pick = async () => {
    // 写真を選ぶ画面を2つ開かない
    if (picking.current) return;
    picking.current = true;
    try {
      const uri = await pickPhoto();
      if (!uri) return setNote(draft.photoUri ? null : 'none');
      setBusy(true);
      const stored = await storeOshiPhoto(draft.oshiId, uri);
      // 登録ずみの推しの写真は、登録し直すまで消さない（lib/tutorial.ts の register が消す分を返す）
      if (!data.oshis.some((o) => o.id === draft.oshiId)) [draft.photoUri, draft.widgetPhotoUri].forEach(deleteFileQuietly);
      onDraft({ ...draft, ...stored });
      setNote(null);
    } catch {
      setNote('failed');
    } finally {
      picking.current = false;
      setBusy(false);
    }
  };
  return { pick, busy, note };
}

function PhotoStep({ draft, still, photo: { pick, busy, note }, onGo }: { draft: GuideDraft; still: boolean; photo: Photo; onGo: Props['onGo'] }) {
  const has = !!draft.photoUri;
  const line = note === 'failed' ? 'あれ、この写真は開けないな。\n別のにしてみて。' : has ? 'お、いい顔してる。\nこの写真、飾っておくね。' : note === 'none' ? '写真はあとでもいいよ。\n気が向いたら入れて。' : 'まず、写真から。\nいちばん好きなやつ、見せて。';
  return (
    <>
      <Bubble still={still} line={line} small={has ? undefined : '写真は端末の中だけに保存されます'} />
      <Actions onBack={() => onGo('greet')}>
        {has ? <GlowButton title="つぎへ" disabled={busy} onPress={() => onGo('name')} /> : <GlowButton title="写真を選ぶ" hint="ここをタップ" disabled={busy} onPress={pick} />}
      </Actions>
      <PlainButton title={has ? '写真を選び直す' : '写真はあとで'} disabled={busy} onPress={has ? pick : () => onGo('name')} />
    </>
  );
}

function NameStep({ name, setName, still, onGo, onDone }: { name: string; setName: (s: string) => void; still: boolean; onGo: Props['onGo']; onDone: (name: string) => void }) {
  const [focused, setFocused] = useState(false);
  const trimmed = name.trim();
  const next = () => {
    if (!trimmed) return;
    setName(trimmed);
    onDone(trimmed);
    onGo('day');
  };
  return (
    <>
      <Bubble still={still} mark={trimmed ? 'in' : 'ask'} line={trimmed ? `${trimmed}、か。\nうん、覚えた。` : 'なんて呼んでる？\n名前、教えて。'} />
      <Glow on={!trimmed} radius={16} hint={focused ? undefined : 'ここに入力'}>
        <TextInput
          value={name}
          onChangeText={setName}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={next}
          returnKeyType="done"
          accessibilityLabel="推しの名前"
          placeholder="例：ひかり"
          placeholderTextColor="#8D8296"
          maxLength={30}
          maxFontSizeMultiplier={FONT_MAX}
          style={{ backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 2, borderColor: '#E6BE6A', paddingHorizontal: 16, paddingVertical: 13, fontSize: 19, fontWeight: '800', color: T.text, textAlign: 'center' }}
        />
      </Glow>
      <Actions onBack={() => onGo('photo')}>
        <GlowButton title="つぎへ" disabled={!trimmed} onPress={next} />
      </Actions>
      {trimmed || focused ? null : <PlainButton title="推しの登録はあとで" onPress={() => onGo('home')} />}
    </>
  );
}

const ASK: Record<GuideKind, (name: string) => string> = { birthday: (n) => `${n}の誕生日、\nいつ？`, 'oshi-start': (n) => `${n}を推し始めたの、\nいつ？`, debut: (n) => `${n}のデビューは、\nいつ？` };

function DayStep({ draft, still, onDraft, onGo, onSave }: { draft: GuideDraft } & Omit<Props, 'step' | 'to' | 'panel'>) {
  const [now] = useState(() => new Date());
  const today = formatYMD(now);
  const value = draft.date ? toLocalDate(parseYMD(draft.date)) : now;
  const pickKind = (kind: GuideKind) => {
    if (kind === draft.kind) return;
    // 推し始めた日は「今日から」がふつうなので、はじめから今日にしておく。ほかは、日を選ぶまで決まっていない
    const auto = draft.date === today;
    const date = kind === 'oshi-start' ? (draft.date ?? today) : auto ? undefined : draft.date;
    onDraft({ ...draft, kind, date });
  };
  const left = draftDaysLeft(draft, now);
  const [m, d] = (draft.date ?? '').split('-').slice(1).map(Number);
  const count = draft.date ? (draft.kind === 'oshi-start' ? `推して ${dayCountSince(draft.date, now).toLocaleString('ja-JP')}日目` : left === 0 ? `${KIND_LABELS[draft.kind]}は 今日！` : `${KIND_LABELS[draft.kind]}まで あと${left}日`) : undefined;
  const said = draft.kind === 'oshi-start' && draft.date === today ? '今日からか。\nいい日に始めたね。' : left === 0 && draft.kind !== 'oshi-start' ? '今日じゃん。\nおめでとう。' : `${m}月${d}日。\nもう忘れないよ。`;
  return (
    <>
      <Bubble still={still} mark={draft.date ? said : draft.kind} line={draft.date ? said : ASK[draft.kind](draft.name)} small={count} />
      <HomePanel radius={20} style={{ padding: 10, gap: 6, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
          {KINDS.map((k) => (
            <Chip key={k} label={KIND_LABELS[k]} selected={draft.kind === k} onPress={() => pickKind(k)} />
          ))}
        </View>
        <Glow on={!draft.date} radius={14} hint={draft.date ? undefined : '回して選ぶ'} style={{ alignSelf: 'stretch', marginHorizontal: 6, marginTop: draft.date ? 0 : 20 }}>
          <View style={{ height: 150, borderRadius: 14, backgroundColor: '#FFFFFF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            <DateTimePicker
              value={value}
              mode="date"
              display="spinner"
              locale="ja-JP"
              themeVariant="light"
              minimumDate={new Date(1900, 0, 1)}
              maximumDate={draft.kind === 'oshi-start' ? now : new Date(now.getFullYear(), 11, 31)}
              onValueChange={(_e, v) => v && onDraft({ ...draft, date: formatYMD(v) })}
              style={{ height: 150 }}
            />
          </View>
        </Glow>
        {draft.kind === 'birthday' ? (
          <Text maxFontSizeMultiplier={1.2} style={{ color: T.sub, fontSize: 11 }}>
            生まれ年がわからないときは、今年のままで大丈夫です
          </Text>
        ) : null}
      </HomePanel>
      <Actions onBack={() => onGo('name')}>
        <GlowButton title="登録する" disabled={!draft.date} onPress={() => onSave(draft)} />
      </Actions>
      <PlainButton title="記念日はあとで" onPress={() => onSave({ ...draft, date: undefined })} />
    </>
  );
}
