import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { ColorPicker } from '@/components/color-picker';
import { Button, Card, Chip, Field, Label, OshiAvatar, s } from '@/components/ui';
import { ensurePermission } from '@/lib/notifications';
import { deleteFileQuietly, pickPhoto, storeOshiPhoto } from '@/lib/photos';
import { CHARA } from '@/lib/chara';
import { canAddOshi, countedOshis } from '@/lib/oshi-limit';
import { removeOshiMessage } from '@/lib/oshi-ops';
import { FREE_OSHIS, PLUS_MAX_OSHIS, PLUS_ON_SALE, oshiLimit } from '@/lib/plus';
import { charaTouched, onlyChara } from '@/lib/starter';
import { newId, useOshi, useStore } from '@/lib/store';
import { T } from '@/lib/theme';

export default function EditOshi() {
  const { ready } = useStore();
  // 保存データを読み終える前には上限を判定しない
  return ready ? <EditOshiGate /> : null;
}

function EditOshiGate() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useOshi(id);
  const { data } = useStore();
  // 開いたときに一度だけ判定する（登録した直後に案内へ切り替わらないように）
  const [blocked] = useState(() => !existing && !canAddOshi(data.oshis, data.plus ? data.plusOshis : undefined, CHARA.id));
  return blocked ? <OshiLimitNotice /> : <EditOshiForm />;
}

/** 推しの上限に達したときの案内（登録済みの推しはそのまま。追加だけ止める） */
function OshiLimitNotice() {
  const { data } = useStore();
  const plusOshis = data.plus ? data.plusOshis : undefined;
  const limit = oshiLimit(plusOshis);
  const over = countedOshis(data.oshis, CHARA.id) > limit;
  const top = limit >= PLUS_MAX_OSHIS;
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { alignItems: 'stretch', paddingTop: 32, gap: 16 }]}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 56 }}>💞</Text>
        <Text style={{ fontSize: 20, fontWeight: '900', color: T.text, textAlign: 'center' }}>
          {plusOshis ? `いまのプランで登録できる推しは${limit}人までです` : `無料版で登録できる推しは${FREE_OSHIS}人までです`}
        </Text>
        <Text style={[s.sub, { textAlign: 'center', lineHeight: 20 }]}>
          {!PLUS_ON_SALE
            ? '推しをもっと登録できる「推し日和 Plus」を、次のバージョンでご用意します。'
            : top
              ? `${PLUS_MAX_OSHIS}人がいちばん上のプランです。ほかの推しを削除すると、新しい推しを追加できます。`
              : plusOshis
                ? `上のプランに変えると、推しを最大${PLUS_MAX_OSHIS}人まで登録できます。`
                : `推し日和 Plus なら、10人・20人・${PLUS_MAX_OSHIS}人のプランから選べます。`}
        </Text>
      </View>
      <Card style={{ gap: 6 }}>
        <Text style={{ color: T.text, fontSize: 13 }}>・グループ（箱推し）も1人と数えます</Text>
        <Text style={{ color: T.text, fontSize: 13 }}>・公式キャラの{CHARA.shortName}は数に入りません</Text>
        {over ? <Text style={{ color: T.text, fontSize: 13 }}>・これまでに登録した推しは、そのまま使えます</Text> : null}
        <Text style={{ color: T.text, fontSize: 13 }}>・登録済みの推しの編集はいつでもできます</Text>
      </Card>
      {top && PLUS_ON_SALE ? null : <Button title={PLUS_ON_SALE ? (plusOshis ? 'プランを見る' : 'Plus を見る') : 'Plus について見る'} onPress={() => router.replace('/plus')} />}
      <Button title="もどる" kind={top && PLUS_ON_SALE ? 'primary' : 'secondary'} onPress={() => router.back()} />
    </ScrollView>
  );
}

function EditOshiForm() {
  const { id, group, first, swap } = useLocalSearchParams<{ id?: string; group?: string; first?: string; swap?: string }>();
  const existing = useOshi(id);
  const { saveOshi, deleteOshi, swapChara, data } = useStore();
  const [name, setName] = useState(existing?.name ?? '');
  const [colors, setColors] = useState<string[]>(existing?.colors ?? []);
  const [photo, setPhoto] = useState<{ photoUri?: string; widgetPhotoUri?: string }>({
    photoUri: existing?.photoUri,
    widgetPhotoUri: existing?.widgetPhotoUri,
  });
  const [busy, setBusy] = useState(false);
  // 推しが龍青だけの間は、入れ替えて登録できる
  const [canSwap] = useState(() => !existing && onlyChara(data, CHARA.id));
  const touched = canSwap && charaTouched(data, CHARA);
  // はじめての登録は、名前・写真・色だけですぐ終わるようにする
  const [more, setMore] = useState(!canSwap || group === '1');
  const [replace, setReplace] = useState(canSwap && (swap === '1' || first === '1'));
  const [countBefore, setCountBefore] = useState(existing?.countText?.before ?? '');
  const [countAfter, setCountAfter] = useState(existing?.countText?.after ?? '');
  const [likes, setLikes] = useState<string[]>(existing?.likes?.length ? existing.likes : ['']);
  const [isGroup, setIsGroup] = useState(!!existing?.memberIds || group === '1');
  const [memberIds, setMemberIds] = useState<string[]>(existing?.memberIds ?? []);
  const candidates = data.oshis.filter((o) => !o.memberIds && o.id !== existing?.id);
  // 画面を開いたときに決める（描画のたびに作ると、保存を2回押したとき推しが2人できる）
  const [oshiId] = useState(() => existing?.id ?? id ?? newId());

  const choosePhoto = async () => {
    const uri = await pickPhoto();
    if (!uri) return;
    setBusy(true);
    try {
      const stored = await storeOshiPhoto(oshiId, uri);
      setPhoto(stored);
    } catch {
      Alert.alert('写真を読み込めませんでした', '別の写真でお試しください。');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (existing && existing.photoUri !== photo.photoUri) {
      deleteFileQuietly(existing.photoUri);
      deleteFileQuietly(existing.widgetPhotoUri);
    }
    const photoChanged = !!existing && existing.photoUri !== photo.photoUri;
    const put = replace ? swapChara : saveOshi;
    put({
      // 切り抜き・テーマソング・SNSなど、この画面で扱わない項目は残す
      ...existing,
      // 写真を変えたら、ホームにも新しい写真を出す（作った画像の設定は外す）
      heroUri: photoChanged ? undefined : existing?.heroUri,
      likes: likes.map((x) => x.trim()).filter(Boolean).length ? likes.map((x) => x.trim()).filter(Boolean) : undefined,
      countText: countBefore.trim() || countAfter.trim() ? { before: countBefore.trim() || undefined, after: countAfter.trim() || undefined } : undefined,
      id: oshiId,
      name: name.trim(),
      colors: colors.length ? colors : ['#FF6FA5'],
      photoUri: photo.photoUri,
      widgetPhotoUri: photo.widgetPhotoUri,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      memberIds: isGroup ? memberIds.filter((m) => candidates.some((c) => c.id === m)) : undefined,
      decor: existing?.decor,
    });
    if (!existing) {
      // 自分の推しを初めて登録したら: 通知の許可 → そのまま記念日の登録へ（最初の数分で「あと何日」まで届ける）
      const firstOwn = first === '1' || !data.oshis.some((o) => o.id !== CHARA.id);
      if (firstOwn) {
        await ensurePermission().catch(() => false);
        router.replace({ pathname: '/anniversary/edit', params: { oshiId, first: '1', ...(replace ? { home: '1' } : {}) } });
      } else {
        router.replace({ pathname: '/oshi/[id]', params: { id: oshiId } });
      }
    } else {
      router.back();
    }
  };

  const remove = () => {
    Alert.alert(`${existing?.name}を削除しますか？`, removeOshiMessage(data, oshiId), [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: () => {
          deleteOshi(oshiId);
          router.dismissTo('/');
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Pressable onPress={choosePhoto} disabled={busy}>
            <OshiAvatar oshi={{ name, colors, photoUri: photo.photoUri }} size={112} />
            {busy ? <ActivityIndicator style={{ position: 'absolute', top: 44, left: 44 }} /> : null}
          </Pressable>
          <Pressable onPress={choosePhoto} disabled={busy}>
            <Text style={{ color: T.accent, fontWeight: '700' }}>{photo.photoUri ? '写真を変更' : '写真を選ぶ'}</Text>
          </Pressable>
          <Text style={[s.sub, { fontSize: 11 }]}>写真は端末の中だけに保存され、外部に送信されません</Text>
        </View>
        <Field label={isGroup ? 'グループ名' : '推しの名前'} value={name} onChangeText={setName} placeholder={isGroup ? '例：ほしぞらステージ' : '例：ひかり'} maxLength={30} />
        {canSwap ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>{CHARA.shortName}と入れ替える</Text>
              <Text style={s.sub}>
{!replace
                  ? `${CHARA.shortName}も推しに残したまま登録します`
                  : `登録すると、${CHARA.shortName}の場所があなたの推しに変わります。飾りつけと、${CHARA.shortName}で集めた景品・祭壇・ストーリーは、あなたの推しに引きつぎます。${touched ? `${CHARA.shortName}に自分で付けた写真・記念日・テーマソングなどは消えます。` : ''}${CHARA.shortName}は設定からまた呼べます`}
              </Text>
            </View>
            <Switch accessibilityLabel={`${CHARA.shortName}と入れ替える`} value={replace} onValueChange={setReplace} trackColor={{ true: T.accent }} />
          </Card>
        ) : null}
        {more ? (
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: T.text, fontWeight: '700' }}>グループ（箱推し）として登録</Text>
                <Text style={s.sub}>結成日やデビュー日をグループで管理し、メンバーをまとめて表示します</Text>
              </View>
              <Switch accessibilityLabel="グループとして登録" value={isGroup} onValueChange={setIsGroup} trackColor={{ true: T.accent }} />
            </View>
            {isGroup ? (
              candidates.length ? (
                <>
                  <Label>メンバー（登録済みの推しから選ぶ）</Label>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {candidates.map((o) => {
                      const on = memberIds.includes(o.id);
                      return <Chip key={o.id} label={o.name} selected={on} onPress={() => setMemberIds(on ? memberIds.filter((x) => x !== o.id) : [...memberIds, o.id])} />;
                    })}
                  </View>
                </>
              ) : (
                <Text style={s.sub}>メンバーを個別に登録すると、ここで選べるようになります（あとからでもOK）</Text>
              )
            ) : null}
          </Card>
        ) : null}
        <ColorPicker value={colors} onChange={setColors} />
        {more ? (
          <>
            <Label>推しの好きなもの</Label>
            <Card style={{ gap: 8 }}>
              {likes.map((v, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TextInput
                    value={v}
                    onChangeText={(x) => setLikes(likes.map((y, j) => (j === i ? x : y)))}
                    placeholder={['例：いちごミルク', '例：猫', '例：夜の散歩'][i % 3]}
                    placeholderTextColor={T.sub}
                    maxLength={24}
                    accessibilityLabel={`好きなもの${i + 1}`}
                    style={{ flex: 1, backgroundColor: T.bg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: T.text, fontSize: 15 }}
                  />
                  {likes.length > 1 ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="この行を消す" hitSlop={8} onPress={() => setLikes(likes.filter((_, j) => j !== i))}>
                      <Text style={{ color: T.sub, fontSize: 18 }}>×</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {likes.length < 10 ? (
                <Pressable accessibilityRole="button" onPress={() => setLikes([...likes, ''])}>
                  <Text style={{ color: T.accent, fontWeight: '700' }}>＋ 好きなものを追加</Text>
                </Pressable>
              ) : null}
            </Card>
            <Label>推した日数の表示</Label>
            <Card style={{ gap: 10 }}>
              <View style={{ alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: T.accentSoft }}>
                <Text style={{ color: T.text, fontWeight: '800' }}>{name.trim() || '推しの名前'}</Text>
                <Text style={{ color: T.text }}>{countBefore.trim() || '推して'}</Text>
                <Text style={{ color: T.accent, fontSize: 28, fontWeight: '900' }}>
                  123<Text style={{ fontSize: 16 }}>{countAfter.trim() || '日目'}</Text>
                </Text>
              </View>
              <Field label="日数の前の言葉" value={countBefore} onChangeText={setCountBefore} placeholder="推して" maxLength={16} />
              <Field label="日数の後ろの言葉" value={countAfter} onChangeText={setCountAfter} placeholder="日目" maxLength={16} />
              <Text style={s.sub}>例：「と出会って」「日」、「を推して」「日になりました」</Text>
            </Card>
            <Label>プレビュー</Label>
            <View style={{ flexDirection: 'row', height: 40, borderRadius: 12, overflow: 'hidden' }}>
              {(colors.length ? colors : ['#FF6FA5']).map((c, i) => (
                <View key={i} style={{ flex: 1, backgroundColor: c }} />
              ))}
            </View>
          </>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setMore(true)} style={{ alignItems: 'center', paddingVertical: 6 }}>
            <Text style={{ color: T.accent, fontWeight: '700' }}>グループ・好きなもの・日数の言葉も決める</Text>
            <Text style={[s.sub, { fontSize: 11 }]}>あとから編集でも決められます</Text>
          </Pressable>
        )}
        <Button title={existing ? '保存する' : replace ? '入れ替えて登録する' : '登録する'} onPress={save} disabled={!name.trim() || busy} />
        {existing ? <Button title="この推しを削除" kind="danger" onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
