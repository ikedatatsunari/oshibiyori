// 案内の登録：写真 → 名前 → 記念日。選んだ写真と名前は、ホームと同じ「白い出窓」にその場で映る
import DateTimePicker from '@react-native-community/datetimepicker';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
/** 龍青が窓の上に飛び出す高さ（幅に対して。ホームと同じ） */
const POP = 0.34;

type Props = {
  step: GuideStep;
  still: boolean;
  onDraft: (d: GuideDraft) => void;
  /** 登録して、次の章へ */
  onSave: (d: GuideDraft) => void;
  onGo: (s: GuideStep) => void;
};

export function RegisterStep({ step, still, onDraft, onSave, onGo }: Props) {
  const { data } = useStore();
  const [fresh] = useState<GuideDraft>(() => ({ oshiId: newId(), dayId: newId(), name: '', kind: 'birthday' }));
  const draft = data.tutorial?.draft ?? fresh;
  const common = { draft, still, onDraft, onGo };
  return step === 'greet' ? <Greet {...common} /> : step === 'photo' ? <PhotoStep {...common} /> : step === 'name' ? <NameStep {...common} /> : <DayStep {...common} onSave={onSave} />;
}

type StepProps = { draft: GuideDraft; still: boolean; onDraft: (d: GuideDraft) => void; onGo: (s: GuideStep) => void };

/** 上に絵、下に吹き出しと操作。キーボードが出ると下がせり上がり、絵は残った高さに合わせて小さくなる */
function Layout({ stage, children }: { stage: (w: number, h: number) => ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <View style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{size && size.h > 70 ? stage(size.w, size.h) : null}</View>
      </View>
      <View style={{ flexShrink: 1, paddingBottom: insets.bottom + 14 }}>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 34, paddingBottom: 14, gap: 16 }}>
          {children}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function Greet({ still, onGo }: StepProps) {
  return (
    <Layout
      stage={(w, h) => {
        const ww = Math.min(w - 36, (h - 14) / (WINDOW + POP), 460);
        const tall = ww * (WINDOW + POP) - (ww / 2) * STAND_Y;
        return (
          <View style={{ width: ww, height: ww * (WINDOW + POP) }}>
            <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
              <HomeWindow w={ww} h={ww * WINDOW} colors={CHARA.colors}>
                <SoftGlow color="#1A1030" style={{ left: ww * 0.27, width: ww * 0.46, bottom: (ww / 2) * STAND_Y - ww * 0.035, height: ww * 0.085, opacity: 0.75 }} />
              </HomeWindow>
            </View>
            <Image source={CHARA_IMAGES.ryusei_sticker} accessibilityLabel={CHARA.name} contentFit="contain" contentPosition="bottom" style={{ position: 'absolute', left: 0, right: 0, bottom: (ww / 2) * STAND_Y, height: tall }} />
          </View>
        );
      }}>
      <Bubble still={still} line={`……${CHARA.name}だ。\nお前の推しの大事な日は、俺が覚えておく。`} small="入れるのは、写真・名前・記念日の3つだけです。" />
      <GlowButton title="はじめる" hint="ここをタップ" onPress={() => onGo('photo')} />
    </Layout>
  );
}

/** 出窓の中の推し。写真がなければ、選ぶための丸い板 */
function OshiWindow({ draft, w, h, onPick, busy, glow }: { draft: GuideDraft; w: number; h: number; onPick?: () => void; busy?: boolean; glow?: boolean }) {
  const ww = Math.min(w - 36, (h - 12) / WINDOW, 460);
  const wh = ww * WINDOW;
  const photo = wh * 0.62;
  const name = draft.name.trim();
  return (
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
  );
}

function PhotoStep({ draft, still, onDraft, onGo }: StepProps) {
  const { data } = useStore();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<'none' | 'failed' | null>(null);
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

  const has = !!draft.photoUri;
  const line = has ? '……いい顔だ。\n大事にしろ。' : note === 'failed' ? 'その写真は読めなかった。\n別の一枚を選べ。' : note === 'none' ? '急がなくていい。\n写真は、あとからでも入る。' : 'まず、顔だ。\nいちばん好きな一枚を選べ。';
  return (
    <Layout stage={(w, h) => <OshiWindow draft={{ ...draft, name: '' }} w={w} h={h} onPick={pick} busy={busy} glow={!has && !busy} />}>
      <Bubble still={still} line={line} small={has ? undefined : '写真は端末の中だけに保存され、外部に送信されません。'} />
      <Actions onBack={() => onGo('greet')}>
        {has ? <GlowButton title="つぎへ" disabled={busy} onPress={() => onGo('name')} /> : <GlowButton title="写真を選ぶ" hint="ここをタップ" disabled={busy} onPress={pick} />}
      </Actions>
      <PlainButton title={has ? '写真を選び直す' : '写真はあとで'} disabled={busy} onPress={has ? pick : () => onGo('name')} />
    </Layout>
  );
}

function NameStep({ draft, still, onDraft, onGo }: StepProps) {
  const [name, setName] = useState(draft.name);
  const [focused, setFocused] = useState(false);
  const trimmed = name.trim();
  // 打つたびには保存せず、手が止まったら残す（途中で閉じても、続きから打てる）
  useEffect(() => {
    if (name === draft.name) return;
    const t = setTimeout(() => onDraft({ ...draft, name }), 500);
    return () => clearTimeout(t);
  }, [name, draft, onDraft]);
  const next = () => {
    if (!trimmed) return;
    onDraft({ ...draft, name: trimmed });
    onGo('day');
  };
  return (
    <Layout stage={(w, h) => <OshiWindow draft={{ ...draft, name }} w={w} h={h} />}>
      <Bubble still={still} line={trimmed ? `${trimmed}。\n……覚えた。` : '名前を教えろ。\n間違えずに呼ぶ。'} />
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
    </Layout>
  );
}

const LINES: Record<GuideKind, string> = { birthday: '誕生日は、いつだ。', 'oshi-start': 'いつから推してる。', debut: 'デビューした日は、いつだ。' };

function DayStep({ draft, still, onDraft, onGo, onSave }: StepProps & { onSave: (d: GuideDraft) => void }) {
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
  return (
    <Layout
      stage={(w, h) =>
        h > 190 ? (
          <OshiWindow draft={draft} w={w} h={h} />
        ) : (
          <FramedPhoto oshi={{ name: draft.name, colors: ['#FF6FA5'], photoUri: draft.photoUri }} size={Math.min(110, h - 12)} />
        )
      }>
      <Bubble still={still} line={draft.date ? `${m}月${d}日か。\nもう忘れない。` : `${draft.name}の${LINES[draft.kind]}`} small={count} />
      <HomePanel radius={20} style={{ padding: 10, gap: 6, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
          {KINDS.map((k) => (
            <Chip key={k} label={KIND_LABELS[k]} selected={draft.kind === k} onPress={() => pickKind(k)} />
          ))}
        </View>
        <Glow on={!draft.date} radius={14} hint={draft.date ? undefined : '回して選ぶ'} style={{ alignSelf: 'stretch', marginHorizontal: 6 }}>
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
    </Layout>
  );
}
