// マイ祭壇（集めたアイテムを棚に飾る）と痛バ（缶バッジをカバンに並べる）
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as MediaLibrary from 'expo-media-library';
import { router, Stack } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Image as RNImage, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { FocusStatusBar } from '@/components/focus-status-bar';
import { AltarBackdrop, AltarSwatch, altarLook } from '@/components/gacha/altar-bg';
import { useGachaFonts, useGachaOshi } from '@/components/gacha/hooks';
import { Badge, GACHA_IMAGES, GachaItemView, oshiMain, tone, type GachaOshi } from '@/components/gacha/items';
import { OshiChips } from '@/components/gacha/oshi-chips';
import { ALL_ITEMS, ALTAR_BGS, gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { altarBgFor, altarFor, autoAltar, bagBadges, hasAltarBg, newGachaState, ownedFor, setAltarBg, setAltarFor } from '@/lib/gacha/engine';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export default function AltarScreen() {
  const { data, update } = useStore();
  useGachaFonts();
  const home = useGachaOshi();
  const [sel, setSel] = useState<string | undefined>(undefined);
  // 祭壇・痛バは推しごと（推しを選ぶと、その推しで当てたグッズが並ぶ）
  const oshi = data.oshis.find((o) => o.id === sel) ?? home;
  const oshiId = oshi?.id ?? 'ryusei';
  const g = data.gacha ?? newGachaState();
  const bg = altarBgFor(g, oshiId);
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<'altar' | 'bag'>('altar');
  const [pick, setPick] = useState<number | null>(null);
  const shot = useRef<ComponentRef<typeof View>>(null);
  const altar = altarFor(g, oshiId);

  const setAltar = (next: (string | null)[]) => update((d) => ({ ...d, gacha: setAltarFor(d.gacha ?? newGachaState(), oshiId, next) }));
  const save = async () => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) return;
      const uri = await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' });
      await MediaLibrary.Asset.create(uri);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert('保存しました', '写真アプリに保存しました。');
    } catch {
      Alert.alert('保存できませんでした', 'もう一度お試しください。');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#050913' }}>
      <Stack.Screen options={{ title: tab === 'altar' ? 'マイ祭壇' : '痛バ', headerStyle: { backgroundColor: '#050913' }, headerTitleStyle: { color: '#FFF', fontWeight: '800' } }} />
      <FocusStatusBar light />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 60 }}>
        <OshiChips oshis={data.oshis} value={oshiId} onChange={setSel} />
        <View style={{ flexDirection: 'row', backgroundColor: '#FFFFFF14', borderRadius: 12, padding: 3 }}>
          {(['altar', 'bag'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: tab === k ? '#FFFFFF' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', color: tab === k ? '#0A1633' : '#FFFFFFCC' }}>{k === 'altar' ? 'マイ祭壇' : '痛バ'}</Text>
            </Pressable>
          ))}
        </View>

        <View ref={shot} collapsable={false} style={{ borderRadius: 18, overflow: 'hidden' }}>
          {tab === 'altar' ? <Altar ids={altar} oshi={oshi} bg={bg} onSlot={setPick} /> : <Bag badges={bagBadges(g, ALL_ITEMS, oshiId)} oshi={oshi} heart={g.bagLayout === 'heart'} />}
        </View>

        {tab === 'altar' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="おまかせで飾る" onPress={() => setAltar(autoAltar(g, ALL_ITEMS, oshiId))} />
            <Btn label="画像で保存" onPress={save} />
          </View>
        ) : null}
        {tab === 'altar' ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>背景</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {ALTAR_BGS.map((b) => {
                const have = hasAltarBg(g, b.id);
                const on = b.id === bg;
                const sw = Math.min(110, (width - 28) / 3.4);
                return (
                  <Pressable
                    key={b.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`背景「${b.name}」${have ? '' : '、交換所で買えます'}`}
                    onPress={() => (have ? update((d) => ({ ...d, gacha: setAltarBg(d.gacha ?? newGachaState(), oshiId, b.id) })) : router.push('/gacha/exchange'))}
                    style={{ gap: 4, alignItems: 'center' }}>
                    <View style={{ borderRadius: 12, borderWidth: 2, borderColor: on ? '#FFFFFF' : 'transparent', padding: 2 }}>
                      <AltarSwatch bg={b.id} color={oshiMain(oshi)} w={sw} />
                      {!have ? (
                        <View style={{ position: 'absolute', left: 2, top: 2, right: 2, bottom: 2, borderRadius: 10, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 12 }}>🔒 💎{b.dia}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={{ color: on ? '#FFF' : '#FFFFFFAA', fontSize: 11, fontWeight: '700' }}>{b.name}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label={g.bagLayout === 'heart' ? 'きっちり並べる' : 'ハート型に並べる'} onPress={() => update((d) => ({ ...d, gacha: { ...(d.gacha ?? newGachaState()), bagLayout: g.bagLayout === 'heart' ? 'grid' : 'heart' } }))} />
            <Btn label="画像で保存" onPress={save} />
          </View>
        )}
        <Text style={{ color: '#FFFFFF88', fontSize: 12, lineHeight: 18 }}>
          {tab === 'altar' ? '枠をタップして、この推しで当てたグッズを選んで飾れます。マイホームの「模様替え」から3Dの部屋にも飾れます。' : 'この推しで当てた缶バッジを、ダブりも含めて全部並べます。ガチャで缶バッジを集めると、カバンがにぎやかになります。'}
        </Text>
      </ScrollView>

      <Picker
        visible={pick !== null}
        owned={ownedFor(g, oshiId)}
        oshi={oshi}
        onClose={() => setPick(null)}
        onPick={(id) => {
          if (pick === null) return;
          const next = [...altar];
          next[pick] = id;
          setAltar(next);
          setPick(null);
        }}
      />
    </View>
  );
}

function Btn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, borderRadius: 999, overflow: 'hidden' }}>
      <LinearGradient colors={['#BFE3FF', '#3FB4FF']} style={{ paddingVertical: 12, alignItems: 'center' }}>
        <Text style={{ color: '#05264F', fontWeight: '900' }}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );
}

/* ───────── 祭壇 ───────── */
function Altar({ ids, oshi, bg, onSlot }: { ids: (string | null)[]; oshi?: GachaOshi; bg: string; onSlot: (i: number) => void }) {
  const { width } = useWindowDimensions();
  const W = width - 28;
  const slot = (W - 40) / 3;
  const c = oshiMain(oshi);
  const look = altarLook(bg);
  return (
    <View style={{ width: W, paddingBottom: 18 }}>
      <AltarBackdrop bg={bg} color={c} />
      {/* 電飾 */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10 }}>
        {Array.from({ length: 11 }, (_, i) => (
          <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i % 2 ? '#FFE9A3' : tone(c, 0.4), shadowColor: i % 2 ? '#FFD36B' : c, shadowOpacity: 1, shadowRadius: 6, marginTop: Math.sin(i / 1.6) * 3 }} />
        ))}
      </View>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ marginTop: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, alignItems: 'flex-end' }}>
            {[0, 1, 2].map((col) => {
              const i = row * 3 + col;
              const it = gachaItemById(ids[i] ?? undefined);
              return (
                <Pressable key={col} accessibilityRole="button" accessibilityLabel={it ? `${it.name}（変更）` : '空いている枠に飾る'} onPress={() => onSlot(i)} style={{ width: slot, height: slot * 1.4, alignItems: 'center', justifyContent: 'flex-end' }}>
                  {/* スポットライト */}
                  <LinearGradient colors={['#FFF3D600', '#FFF3D633']} style={{ position: 'absolute', left: slot * 0.1, right: slot * 0.1, top: 0, bottom: 0, borderTopLeftRadius: slot, borderTopRightRadius: slot }} />
                  {it ? (
                    <View style={{ transform: [{ scale: 0.92 }], shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 6, shadowOffset: { width: 0, height: 6 } }}>
                      <GachaItemView item={it} oshi={oshi} w={slot * 0.92} bare={it.type !== 'frame'} />
                    </View>
                  ) : (
                    <View style={{ width: slot * 0.7, height: slot * 0.9, marginBottom: 8, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FFFFFF44', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: '#FFFFFF66', fontSize: 22 }}>＋</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          {/* 棚板（木目＋手前のふち＋影） */}
          <View style={{ height: 16, marginHorizontal: 4 }}>
            <LinearGradient colors={look.shelf} style={{ height: 7, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />
            <LinearGradient colors={look.lip} style={{ height: 9, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 }} />
            <LinearGradient colors={['#00000066', '#00000000']} style={{ height: 10 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/* ───────── 痛バ ───────── */
// ハート型の位置（7×6の格子からハートの内側だけ）
const HEART = (() => {
  const pts: { x: number; y: number }[] = [];
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 7; c++) {
      const x = ((c - 3) / 3.2) * 1.25;
      const y = -((r - 2.2) / 3) * 1.25;
      if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0) pts.push({ x: c, y: r });
    }
  return pts;
})();

function Bag({ badges, oshi, heart }: { badges: GachaItem[]; oshi?: GachaOshi; heart: boolean }) {
  const { width } = useWindowDimensions();
  const W = width - 28;
  const c = oshiMain(oshi);
  const bodyW = W * 0.88;
  const bodyH = bodyW * 0.92;
  const winW = bodyW * 0.84;
  const winH = bodyH * 0.72;
  const cols = heart ? 7 : 5;
  const d = heart ? winW / 7.2 : winW / 5.3;
  const slots = heart ? HEART.length : Math.floor(winH / (d * 1.04)) * cols;
  const list = badges.slice(0, slots);

  return (
    <View style={{ width: W, height: bodyH + W * 0.42, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 16 }}>
      <LinearGradient colors={['#1B2A4A', '#0A1633']} style={fill} />
      {/* 持ち手（2本）＋ステッチ */}
      {[-1, 1].map((s) => (
        <View key={s} style={{ position: 'absolute', top: W * 0.06, left: W / 2 - bodyW * 0.34 + s * bodyW * 0.08, width: bodyW * 0.68, height: bodyW * 0.62, borderRadius: bodyW * 0.34, borderWidth: bodyW * 0.045, borderColor: tone(c, -0.35) }}>
          <View style={{ ...fill, margin: bodyW * 0.012, borderRadius: bodyW * 0.34, borderWidth: 1, borderColor: '#FFFFFF55', borderStyle: 'dashed' }} />
        </View>
      ))}
      {/* 本体 */}
      <View style={{ width: bodyW, height: bodyH, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 10 } }}>
        <LinearGradient colors={[tone(c, -0.1), tone(c, -0.35), tone(c, -0.5)]} style={{ ...fill, borderRadius: bodyW * 0.06, borderTopLeftRadius: bodyW * 0.03, borderTopRightRadius: bodyW * 0.03 }} />
        {/* 布の織り目 */}
        <RNImage source={GACHA_IMAGES.fabric} resizeMode="repeat" style={{ ...fill, borderRadius: bodyW * 0.06, opacity: 0.45 }} />
        {/* ステッチ */}
        <View style={{ ...fill, margin: bodyW * 0.022, borderRadius: bodyW * 0.045, borderWidth: 1.5, borderColor: '#FFFFFF66', borderStyle: 'dashed' }} />
        {/* ファスナー */}
        <View style={{ position: 'absolute', top: bodyH * 0.035, left: bodyW * 0.06, right: bodyW * 0.06, height: 7, borderRadius: 2, backgroundColor: '#2B2B2B', borderWidth: 2, borderStyle: 'dotted', borderColor: '#D9D9D9' }} />
        <LinearGradient colors={['#F2F2F2', '#9AA0A8', '#D9DEE5']} style={{ position: 'absolute', top: bodyH * 0.025, right: bodyW * 0.12, width: 12, height: 24, borderRadius: 4, borderWidth: 1, borderColor: '#5A5F66' }} />
        {/* Dカン */}
        {[0.17, 0.83].map((x) => (
          <LinearGradient key={x} colors={['#FFFFFF', '#B8BEC7', '#7E858F', '#E3E7EC']} style={{ position: 'absolute', top: -bodyW * 0.03, left: bodyW * x - 11, width: 22, height: 16, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderWidth: 1, borderColor: '#5A5F66' }} />
        ))}
        {/* 透明窓（フェルトの台紙＋PVCの反射） */}
        <View style={{ position: 'absolute', left: (bodyW - winW) / 2, top: bodyH * 0.14, width: winW, height: winH, borderRadius: bodyW * 0.04, overflow: 'hidden', borderWidth: 3, borderColor: tone(c, -0.55) }}>
          <LinearGradient colors={[tone(c, 0.72), tone(c, 0.55)]} style={fill} />
          <RNImage source={GACHA_IMAGES.fabric} resizeMode="repeat" style={{ ...fill, opacity: 0.25 }} />
          {list.map((it, i) => {
            const p = heart ? HEART[i] : { x: i % cols, y: Math.floor(i / cols) };
            const ox = (winW - cols * d * 1.0) / 2;
            const oy = heart ? (winH - 6 * d) / 2 : (winH - Math.ceil(slots / cols) * d * 1.04) / 2;
            return (
              <View key={i} style={{ position: 'absolute', left: ox + p.x * d, top: oy + p.y * d * (heart ? 1 : 1.04) }}>
                <Badge item={it} oshi={oshi} d={d * 0.96} />
              </View>
            );
          })}
          {list.length === 0 ? (
            <View style={[fill, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ color: `${tone(c, -0.5)}AA`, fontWeight: '800' }}>缶バッジを集めて飾ろう</Text>
            </View>
          ) : null}
          {/* PVCの反射 */}
          <LinearGradient colors={['#FFFFFF55', '#FFFFFF00', '#FFFFFF00', '#FFFFFF22']} locations={[0, 0.3, 0.75, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          <View style={{ position: 'absolute', left: -winW * 0.2, top: winH * 0.1, width: winW * 1.4, height: 10, backgroundColor: '#FFFFFF33', transform: [{ rotate: '-24deg' }] }} />
        </View>
        {/* 底のマチ */}
        <LinearGradient colors={[tone(c, -0.45), tone(c, -0.6)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: bodyH * 0.07, borderBottomLeftRadius: bodyW * 0.06, borderBottomRightRadius: bodyW * 0.06 }} />
        <View style={{ position: 'absolute', left: bodyW * 0.04, right: bodyW * 0.04, bottom: bodyH * 0.035, borderTopWidth: 1, borderColor: '#FFFFFF44', borderStyle: 'dashed' }} />
      </View>
    </View>
  );
}

/* ───────── 飾るアイテムを選ぶ ───────── */
function Picker({ visible, owned, oshi, onClose, onPick }: { visible: boolean; owned: Record<string, number>; oshi?: GachaOshi; onClose: () => void; onPick: (id: string | null) => void }) {
  const { width } = useWindowDimensions();
  const w = (width - 32 - 8 * 3) / 4;
  const mine = ALL_ITEMS.filter((i) => owned[i.id]).sort((a, b) => b.rarity - a.rarity);
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0A1633' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <Text style={{ flex: 1, color: '#FFF', fontWeight: '900', fontSize: 18 }}>飾るアイテム</Text>
          <Pressable accessibilityRole="button" onPress={() => onPick(null)} hitSlop={10} style={{ marginRight: 18 }}>
            <Text style={{ color: T.accent, fontWeight: '800' }}>外す</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <Text style={{ color: '#BFE3FF', fontWeight: '800' }}>とじる</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {mine.length === 0 ? <Text style={{ color: '#FFFFFFAA' }}>まだアイテムがありません。ガチャで集めましょう。</Text> : null}
          {mine.map((it) => (
            <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={it.name} onPress={() => onPick(it.id)}>
              <GachaItemView item={it} oshi={oshi} w={w} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}
