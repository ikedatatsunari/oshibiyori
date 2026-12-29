import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button, Card, Chip, Label, s } from '@/components/ui';
import { yen } from '@/lib/logs';
import { ME, settle, totalOf } from '@/lib/lives';
import { deleteFileQuietly, pickPhoto, storeLogPhoto } from '@/lib/photos';
import { PLUS_EXTRAS } from '@/lib/plus';
import { newId, useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import type { Live } from '@/lib/types';

type Tab = 'trip' | 'money' | 'log';

const inputStyle = { flex: 1, backgroundColor: T.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: T.text } as const;

function AddRow({ placeholder, onAdd, extra }: { placeholder: string; onAdd: (v: string) => void; extra?: React.ReactNode }) {
  const [v, setV] = useState('');
  const go = () => {
    if (!v.trim()) return;
    onAdd(v.trim());
    setV('');
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      {extra}
      <TextInput value={v} onChangeText={setV} placeholder={placeholder} onSubmitEditing={go} returnKeyType="done" style={inputStyle} />
      <Button title="追加" onPress={go} disabled={!v.trim()} />
    </View>
  );
}

export default function LiveDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, update } = useStore();
  const live = data.lives?.find((l) => l.id === id);
  const [tab, setTab] = useState<Tab>(() => (!PLUS_EXTRAS || (live && new Date(live.date).getTime() < Date.now()) ? 'log' : 'trip'));
  const [time, setTime] = useState('');
  const [amount, setAmount] = useState('');
  const [payer, setPayer] = useState(ME);
  const [among, setAmong] = useState<string[]>([]);
  if (!live) return null;
  const set = (p: Partial<Live>) => update((d) => ({ ...d, lives: (d.lives ?? []).map((l) => (l.id === live.id ? { ...l, ...p } : l)) }));
  const members = [ME, ...live.companions];
  const transfers = settle(live.expenses, members);
  const d = new Date(live.date);

  const copySettle = async () => {
    const lines = [`【${live.title} 精算】`, ...live.expenses.map((e) => `・${e.label} ${yen(e.amount)}（${e.payer}立替）`), `合計 ${yen(totalOf(live))}`, '', ...transfers.map((t) => `${t.from} → ${t.to}：${yen(t.amount)}`)];
    await Clipboard.setStringAsync(lines.join('\n'));
    Alert.alert('コピーしました', 'LINEなどに貼り付けて送れます。');
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 80 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Stack.Screen
        options={{
          title: live.title,
          headerRight: () => (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.push({ pathname: '/live/edit', params: { id: live.id } })}>
              <Text style={{ color: T.accent, fontWeight: '800' }}>編集</Text>
            </Pressable>
          ),
        }}
      />
      <Card style={{ gap: 4 }}>
        <Text style={{ fontSize: 18, fontWeight: '900', color: T.text }}>{live.title}</Text>
        <Text style={{ color: T.sub }}>
          {d.getFullYear()}/{d.getMonth() + 1}/{d.getDate()} {d.getHours()}:{String(d.getMinutes()).padStart(2, '0')} 開演{live.venue ? ` · ${live.venue}` : ''}
        </Text>
        {live.seat ? <Text style={{ color: T.text }}>🎫 {live.seat}</Text> : null}
        {live.companions.length ? <Text style={{ color: T.text }}>👭 {live.companions.join('、')}</Text> : null}
      </Card>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {PLUS_EXTRAS ? (
          <>
            <Chip label="🧳 遠征" selected={tab === 'trip'} onPress={() => setTab('trip')} />
            <Chip label="💴 精算" selected={tab === 'money'} onPress={() => setTab('money')} />
            <Chip label="📝 参戦記録" selected={tab === 'log'} onPress={() => setTab('log')} />
          </>
        ) : null}
      </View>

      {(tab === 'trip' || tab === 'money') && !data.plus ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
          <Text style={{ fontSize: 40 }}>{tab === 'trip' ? '🧳' : '💴'}</Text>
          <Text style={{ fontWeight: '800', color: T.text }}>{tab === 'trip' ? '遠征モードは Plus の機能です' : '割り勘精算は Plus の機能です'}</Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>予定表・持ち物チェック・前日のお知らせ・{'\n'}立て替えの精算がまとめて使えます。</Text>
          <Button title="Plus を見る" onPress={() => router.push('/plus')} />
        </Card>
      ) : null}

      {tab === 'trip' && data.plus ? (
        <>
          <Label>予定</Label>
          <Card style={{ gap: 10 }}>
            {live.plan.length ? (
              [...live.plan]
                .sort((a, b) => a.time.localeCompare(b.time))
                .map((p) => (
                  <Pressable key={p.key} onLongPress={() => set({ plan: live.plan.filter((x) => x.key !== p.key) })} style={{ flexDirection: 'row', gap: 12 }}>
                    <Text style={{ width: 48, fontWeight: '800', color: T.accent }}>{p.time}</Text>
                    <View style={{ width: 2, backgroundColor: T.accentSoft }} />
                    <Text style={{ flex: 1, color: T.text }}>{p.text}</Text>
                  </Pressable>
                ))
            ) : (
              <Text style={{ color: T.sub }}>例：「8:12 新幹線 のぞみ」「15:00 グッズ列」「16:30 ホテルチェックイン」</Text>
            )}
          </Card>
          <AddRow
            placeholder="内容（長押しで削除）"
            extra={<TextInput value={time} onChangeText={setTime} placeholder="9:00" keyboardType="numbers-and-punctuation" style={[inputStyle, { flex: 0, width: 64 }]} />}
            onAdd={(v) => {
              set({ plan: [...live.plan, { key: newId(), time: time.trim() || '--:--', text: v }] });
              setTime('');
            }}
          />

          <Label>
            持ち物（{live.items.filter((i) => i.done).length}/{live.items.length}）
          </Label>
          <Card style={{ gap: 2 }}>
            {live.items.map((i) => (
              <Pressable key={i.key} accessibilityRole="checkbox" accessibilityState={{ checked: i.done }} onPress={() => set({ items: live.items.map((x) => (x.key === i.key ? { ...x, done: !x.done } : x)) })} onLongPress={() => set({ items: live.items.filter((x) => x.key !== i.key) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <Text style={{ fontSize: 18 }}>{i.done ? '✅' : '⬜️'}</Text>
                <Text style={{ flex: 1, color: i.done ? T.sub : T.text, textDecorationLine: i.done ? 'line-through' : 'none' }}>{i.text}</Text>
              </Pressable>
            ))}
          </Card>
          <AddRow placeholder="持ち物を追加（長押しで削除）" onAdd={(v) => set({ items: [...live.items, { key: newId(), text: v, done: false }] })} />
        </>
      ) : null}

      {tab === 'money' && data.plus ? (
        <>
          <Card style={{ gap: 8 }}>
            {live.expenses.length ? (
              live.expenses.map((e) => (
                <Pressable key={e.key} onLongPress={() => set({ expenses: live.expenses.filter((x) => x.key !== e.key) })} style={{ flexDirection: 'row', gap: 8 }}>
                  <Text style={{ flex: 1, color: T.text }} numberOfLines={1}>
                    {e.label}
                    <Text style={{ color: T.sub, fontSize: 12 }}>
                      {' '}
                      {e.payer}立替{e.among.length && e.among.length < members.length ? `・${e.among.join('、')}で割る` : ''}
                    </Text>
                  </Text>
                  <Text style={{ fontWeight: '800', color: T.text }}>{yen(e.amount)}</Text>
                </Pressable>
              ))
            ) : (
              <Text style={{ color: T.sub }}>交通費・宿代・グッズの代理購入などを入れると、誰が誰にいくら払えばいいか計算します。</Text>
            )}
            {live.expenses.length ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: T.accentSoft, paddingTop: 8 }}>
                <Text style={{ fontWeight: '800', color: T.text }}>合計</Text>
                <Text style={{ fontWeight: '900', color: T.accent }}>{yen(totalOf(live))}</Text>
              </View>
            ) : null}
          </Card>

          {members.length > 1 ? (
            <>
              <Label>立て替えた人</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {members.map((m) => (
                  <Chip key={m} label={m} selected={payer === m} onPress={() => setPayer(m)} />
                ))}
              </View>
              <Label>割る人（選ばなければ全員）</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {members.map((m) => (
                  <Chip key={m} label={m} selected={among.includes(m)} onPress={() => setAmong((x) => (x.includes(m) ? x.filter((y) => y !== m) : [...x, m]))} />
                ))}
              </View>
            </>
          ) : (
            <Text style={s.sub}>同行者を登録すると割り勘できます（右上の「編集」から）。</Text>
          )}
          <AddRow
            placeholder="内容（例：ホテル）"
            extra={<TextInput value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ''))} placeholder="金額" keyboardType="number-pad" style={[inputStyle, { flex: 0, width: 96 }]} />}
            onAdd={(v) => {
              const a = Number(amount);
              if (!a) return Alert.alert('金額を入れてください');
              set({ expenses: [...live.expenses, { key: newId(), label: v, amount: a, payer, among }] });
              setAmount('');
            }}
          />

          {transfers.length ? (
            <>
              <Label>精算</Label>
              <Card style={{ gap: 8 }}>
                {transfers.map((t, i) => (
                  <Text key={i} style={{ color: T.text, fontSize: 15 }}>
                    {t.from} → {t.to}　<Text style={{ fontWeight: '900', color: T.accent }}>{yen(t.amount)}</Text>
                  </Text>
                ))}
              </Card>
              <Button title="精算メモをコピー" kind="secondary" onPress={copySettle} />
            </>
          ) : null}
        </>
      ) : null}

      {tab === 'log' ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              const uri = await pickPhoto(false);
              if (!uri) return;
              const old = live.photoUri;
              set({ photoUri: await storeLogPhoto(live.id, uri) });
              // 前の写真のファイルは残さない
              deleteFileQuietly(old);
            }}>
            {live.photoUri ? (
              <Image source={{ uri: live.photoUri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 18 }} contentFit="cover" />
            ) : (
              <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
                <Text style={{ fontSize: 30 }}>📸</Text>
                <Text style={{ color: T.sub }}>チケットや会場の写真を追加</Text>
              </Card>
            )}
          </Pressable>
          <Label>セトリ（{live.setlist.length}曲）</Label>
          <Card style={{ gap: 6 }}>
            {live.setlist.length ? (
              live.setlist.map((song, i) => (
                <Pressable key={`${i}-${song}`} onLongPress={() => set({ setlist: live.setlist.filter((_, j) => j !== i) })} style={{ flexDirection: 'row', gap: 10 }}>
                  <Text style={{ width: 26, color: T.accent, fontWeight: '800', textAlign: 'right' }}>{i + 1}</Text>
                  <Text style={{ flex: 1, color: T.text }}>{song}</Text>
                </Pressable>
              ))
            ) : (
              <Text style={{ color: T.sub }}>曲名を順番に追加していきます（長押しで削除）</Text>
            )}
          </Card>
          <AddRow placeholder="曲名（改行区切りの貼り付けもOK）" onAdd={(v) => set({ setlist: [...live.setlist, ...v.split(/\n+/).map((x) => x.replace(/^\s*\d+[.．)]\s*/, '').trim()).filter(Boolean)] })} />
          <Label>感想</Label>
          <TextInput value={live.memo ?? ''} onChangeText={(v) => set({ memo: v })} multiline placeholder="ファンサ、MC、忘れたくない瞬間…" style={[inputStyle, { minHeight: 140, textAlignVertical: 'top' }]} maxLength={4000} />
        </>
      ) : null}
    </ScrollView>
  );
}
