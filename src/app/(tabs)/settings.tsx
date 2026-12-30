import DateTimePicker from '@react-native-community/datetimepicker';
import * as Clipboard from 'expo-clipboard';
import { nativeBuildVersion } from 'expo-application';
import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { confirmLockOn } from '@/components/app-lock';
import { TabHeader } from '@/components/tab-header';
import { Button, Card, Chip, Label, s } from '@/components/ui';
import { createBackup, readBackup } from '@/lib/backup';
import { CHARA } from '@/lib/chara';
import { SITE_URL } from '@/lib/config';
import { formatYMD } from '@/lib/dates';
import { ensurePermission, NOTIFY_DAY_CHOICES, notifySettings, rescheduleNotifications } from '@/lib/notifications';
import { PLUS_ON_SALE, PLUS_GOODS, PLUS_TIER_LABEL } from '@/lib/plus';
import { restoreProgress } from '@/lib/restore';
import { useStore } from '@/lib/store';
import { restartGuide, restoredGuide } from '@/lib/tutorial';
import { versionText } from '@/lib/trail-lines';
import { T } from '@/lib/theme';
import { trailText } from '@/lib/trail';

const APP_STORE_ID = '6845780869';
const DAY_LABEL = (d: number) => (d === 0 ? '当日' : d === 1 ? '前日' : `${d}日前`);

export default function Settings() {
  const { data, update, addChara } = useStore();
  const hasChara = data.oshis.some((o) => o.id === CHARA.id);
  const ns = notifySettings(data);
  const [busy, setBusy] = useState<string | null>(null);
  const time = new Date(2000, 0, 1, ns.hour, ns.minute);

  const setNotify = (patch: Partial<typeof ns>) => update((d) => ({ ...d, notify: { ...notifySettings(d), ...patch } }));

  // 案内はホームの上に重ねて出すので、ホームに移ってから開く
  const openGuide = () => {
    router.navigate('/');
    update((d) => restartGuide(d, CHARA));
  };

  const backup = async () => {
    setBusy('backup');
    try {
      const r = await createBackup(data);
      await Sharing.shareAsync(r.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: 'バックアップを保存' });
    } catch {
      Alert.alert('バックアップを作れませんでした', 'もう一度お試しください。');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'public.zip-archive', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    setBusy('restore');
    try {
      const info = await readBackup(res.assets[0].uri);
      const when = new Date(info.createdAt);
      setBusy(null);
      Alert.alert(
        'このバックアップで置き換えますか？',
        `${when.getFullYear()}/${when.getMonth() + 1}/${when.getDate()} 作成・推し${info.data.oshis.length}人・写真${info.photos}枚\n今のデータは上書きされます（ガチャのダイヤ・チケット・購入履歴は、この端末で遊んだ分が新しければこの端末のものを残します）。`,
        [
          { text: 'キャンセル', style: 'cancel' },
          {
            text: '復元する',
            style: 'destructive',
            onPress: async () => {
              setBusy('restore');
              try {
                const { data: restored, unreadable } = await info.apply();
                // ガチャのダイヤ・購入履歴は、この端末のほうが進んでいればこの端末のものを残す（lib/restore.ts）
                update((d) => ({
                  ...restored,
                  // Plus の加入状態は App Store の購入から決まるので、バックアップの値ではなくこの端末のものを使う
                  plus: d.plus,
                  plusOshis: d.plusOshis,
                  tutorial: restoredGuide(restored.tutorial),
                  ...restoreProgress(d, restored, formatYMD(new Date()), CHARA.id),
                }));
                Alert.alert(
                  '復元しました',
                  unreadable ? `読み込めない写真が${unreadable}枚ありました。その写真は出ませんが、記録はそのまま残しています。` : undefined,
                );
              } catch {
                Alert.alert('復元できませんでした', 'もう一度お試しください。');
              } finally {
                setBusy(null);
              }
            },
          },
        ],
      );
    } catch (e) {
      setBusy(null);
      Alert.alert('ファイルを読めませんでした', e instanceof Error ? e.message : '推し日和で作ったバックアップ（zip）を選んでください。');
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingTop: 0, paddingBottom: 120 }]}>
      <View style={{ marginHorizontal: -16 }}>
        <TabHeader title="設定" />
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/plus')}>
        <LinearGradient colors={['#FF8DB8', '#B69CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 30 }}>👑</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>{data.plus ? `推し日和 Plus 利用中（推し${data.plusOshis ?? ''}人まで）` : PLUS_ON_SALE ? '推し日和 Plus' : '推し日和 Plus（制作中）'}</Text>
            <Text style={{ color: '#fff', fontSize: 12 }}>{data.plus ? 'プランの変更・購読の管理はこちら' : PLUS_ON_SALE ? `推しを${PLUS_TIER_LABEL}まで、グッズを${PLUS_GOODS}個まで登録できるプラン` : '推しをもっと登録できるプラン　次のバージョンで登場'}</Text>
          </View>
          <Text style={{ color: '#fff', fontSize: 20 }}>›</Text>
        </LinearGradient>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.push('/kisekae')}>
        <LinearGradient colors={['#FFE3EF', '#E8E0FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 30 }}>🎨</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: T.text, fontWeight: '900', fontSize: 16 }}>きせかえ</Text>
            <Text style={{ color: T.sub, fontSize: 12 }}>ホームの背景・エフェクト・フォント、ウィジェットのデザイン</Text>
          </View>
          <Text style={{ color: T.sub, fontSize: 20 }}>›</Text>
        </LinearGradient>
      </Pressable>
      <Card style={{ gap: 10 }}>
        <Text style={s.h2}>公式キャラクター {CHARA.name}</Text>
        <Text style={s.sub}>「{CHARA.catch}」</Text>
        <Button title={`${CHARA.shortName}に使い方を聞く`} kind="secondary" onPress={openGuide} />
        {hasChara ? null : <Button title={`${CHARA.shortName}を推しに追加する`} kind="secondary" onPress={addChara} />}
      </Card>
      <Text style={s.h2}>通知</Text>
      <Card style={{ gap: 12 }}>
        <Label>記念日の何日前に知らせる？（複数選べます）</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {NOTIFY_DAY_CHOICES.map((d) => {
            const on = ns.days.includes(d);
            return (
              <Chip
                key={d}
                label={DAY_LABEL(d)}
                selected={on}
                onPress={() => {
                  const days = on ? ns.days.filter((x) => x !== d) : [...ns.days, d].sort((a, b) => b - a);
                  setNotify({ days });
                  if (!on) ensurePermission().catch(() => false);
                }}
              />
            );
          })}
        </View>
        {ns.days.length === 0 ? <Text style={s.sub}>記念日の通知はオフになっています（締切・ライブの通知は届きます）</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: T.text, fontWeight: '700' }}>通知の時刻</Text>
          <DateTimePicker value={time} mode="time" minuteInterval={5} locale="ja-JP" onValueChange={(_e, d) => d && setNotify({ hour: d.getHours(), minute: d.getMinutes() })} />
        </View>
        <Pressable accessibilityRole="button" onPress={() => ensurePermission().then((ok) => (ok ? rescheduleNotifications(data).then(() => Alert.alert('通知を設定し直しました')) : Alert.alert('通知がオフです', '設定アプリ →「通知」→「推し日和」で許可してください。', [{ text: '閉じる', style: 'cancel' }, { text: '設定を開く', onPress: () => Linking.openSettings() }])))}>
          <Text style={{ color: T.accent, fontWeight: '700' }}>通知が届かないときは：設定し直す</Text>
        </Pressable>
      </Card>

      <Text style={s.h2}>ロック</Text>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, color: T.text, fontWeight: '700' }}>Face ID / パスコードでロック</Text>
          <Switch
            accessibilityLabel="Face ID / パスコードでロック"
            value={!!data.lock}
            trackColor={{ true: T.accent }}
            onValueChange={async (v) => {
              if (!v) return update((d) => ({ ...d, lock: false }));
              const ok = await confirmLockOn().catch(() => false);
              if (ok === 'unavailable') return Alert.alert('ロックを使えません', 'iPhoneの設定でパスコードまたはFace IDを設定してください。');
              if (ok) update((d) => ({ ...d, lock: true }));
            }}
          />
        </View>
        <Text style={s.sub}>オンにすると、アプリを開くたびにFace ID（使えないときはiPhoneのパスコード）で解除します。</Text>
      </Card>

      <Text style={s.h2}>日数の数え方</Text>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ flex: 1, color: T.text, fontWeight: '700' }}>推し始めた日を0日目にする</Text>
          <Switch accessibilityLabel="推し始めた日を0日目にする" value={!!data.countFromZero} onValueChange={(v) => update((d) => ({ ...d, countFromZero: v }))} trackColor={{ true: T.accent }} />
        </View>
        <Text style={s.sub}>オンにすると推し始めた日が0日目（翌日が1日目）、オフなら推し始めた日が1日目です。100日などのキリ番の日もこれに合わせて変わります。表示する言葉は、推しの編集画面の「推した日数の表示」で変えられます。</Text>
      </Card>

      <Text style={s.h2}>データ</Text>
      <Card style={{ gap: 4, paddingVertical: 6 }}>
        <Row label="バックアップを作る" sub="写真ごと1つのファイルにまとめ、ファイルアプリやiCloud Driveに保存できます" onPress={backup} busy={busy === 'backup'} />
        <Row label="バックアップから復元" sub="機種変更のときなど、保存したファイルから元に戻します" onPress={restore} busy={busy === 'restore'} />
        <Row label="Oshibana から引っ越す" onPress={() => router.push('/import')} />
      </Card>

      <Text style={s.h2}>このアプリについて</Text>
      <Card style={{ gap: 4, paddingVertical: 6 }}>
        <Row label="レビューで応援する" sub="星やひとことがとても励みになります" onPress={() => Linking.openURL(`https://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`)} />
        <Row label="お問い合わせ・よくある質問" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/support.html`)} />
        <Row label="利用規約" onPress={() => router.push({ pathname: '/about', params: { doc: 'terms' } })} />
        <Row label="プライバシーポリシー" onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/privacy.html`)} />
        <Row label="ライセンス" onPress={() => router.push({ pathname: '/about', params: { doc: 'licenses' } })} />
        <Row
          label="動作の記録をコピー"
          sub="固まった・おかしいと感じたとき、サポートに送ると原因を調べやすくなります。推しの名前や写真は入りません"
          onPress={() => Clipboard.setStringAsync(trailText()).then(() => Alert.alert('コピーしました'), () => Alert.alert('コピーできませんでした'))}
        />
      </Card>
      <Text style={[s.sub, { textAlign: 'center' }]}>推し日和 ver {versionText(Constants.expoConfig?.version ?? '', nativeBuildVersion)}</Text>
    </ScrollView>
  );
}

function Row({ label, sub, onPress, busy }: { label: string; sub?: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: T.text, fontWeight: '700' }}>{label}</Text>
        {sub ? <Text style={[s.sub, { fontSize: 12 }]}>{sub}</Text> : null}
      </View>
      {busy ? <ActivityIndicator /> : <Text style={{ color: T.sub, fontSize: 18 }}>›</Text>}
    </Pressable>
  );
}
