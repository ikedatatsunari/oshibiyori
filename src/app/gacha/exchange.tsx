// 交換所：ダブりでたまった「かけら」で好きなグッズと交換する／ダイヤで確率なしに直接買う
import * as Haptics from 'expo-haptics';
import { annivLabel } from '@/lib/gacha/anniv-label';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { FocusStatusBar } from '@/components/focus-status-bar';
import { AltarSwatch } from '@/components/gacha/altar-bg';
import { useGachaFonts, useGachaPick } from '@/components/gacha/hooks';
import { GachaItemView, oshiMain, RarityTag, ShardIcon } from '@/components/gacha/items';
import { OshiChips } from '@/components/gacha/oshi-chips';
import { ShopSheet } from '@/components/gacha/shop-sheet';
import { formatYMD } from '@/lib/dates';
import { ALTAR_BGS, GACHA_RARITIES, isShared, SHOP_ITEMS, typeLabel, placeLabel, type GachaItem, type GachaRarity } from '@/lib/gacha/catalog';
import {
  activeBanners,
  buyAltarBg,
  buyShopItem,
  buyShopSet,
  SHOP_SETS,
  shopSetPrice,
  diamonds,
  exchangeable,
  exchangeItem,
  hasAltarBg,
  newGachaState,
  ownedFor,
  setAltarBg,
  SHARD_COST,
  SHARD_GAIN,
  SHOP_ITEM_DIA,
} from '@/lib/gacha/engine';
import { ITEM_USES } from '@/lib/items';
import { useStore } from '@/lib/store';

export default function ExchangeScreen() {
  const { data, update } = useStore();
  useGachaFonts();
  const { width } = useWindowDimensions();
  const g = data.gacha ?? newGachaState();
  // 祭壇の「背景」から来たときは、ダイヤの売り場を開く
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'shards' | 'dia'>(params.tab === 'dia' ? 'dia' : 'shards');
  const [shop, setShop] = useState(false);
  // かけらで交換する物の種類：推しごとのグッズか、どの推しでも使える着せ替えか
  const [kind, setKind] = useState<'goods' | 'deco'>('goods');
  // ガチャ・図鑑・祭壇と同じ選択
  const [oshi, setPick] = useGachaPick();
  const oshiId = oshi?.id ?? 'ryusei';
  const owned = ownedFor(g, oshiId);
  const shards = g.shards ?? 0;
  const dia = diamonds(g);
  const today = formatYMD(new Date());
  const birthdays = useMemo(
    () => data.anniversaries.filter((a) => a.kind === 'birthday' && a.repeatYearly && !a.milestone).map((a) => ({ oshiId: a.oshiId, date: a.date })),
    [data.anniversaries],
  );
  // 誕生日ガチャのグッズは、その推しの誕生日のあいだ、その推しにだけ交換できる
  const yearlyAnnivs = useMemo(
    () => data.anniversaries.filter((a) => a.kind !== 'birthday' && a.repeatYearly && !a.milestone).map((a) => ({ oshiId: a.oshiId, date: a.date, dateSetAt: a.dateSetAt })),
    [data.anniversaries],
  );
  const list = exchangeable(activeBanners(today, birthdays, undefined, yearlyAnnivs), oshiId);
  const deco = tab === 'shards' && kind === 'deco';
  const shown = list.filter((i) => isShared(i.id) === deco);
  const w = (width - 28 - 8 * 2) / 3;
  const who = oshi?.name ?? '推し';

  const noDia = () =>
    Alert.alert('ダイヤが足りません', 'ログインボーナスや動画でもダイヤがもらえます。', [
      { text: 'とじる', style: 'cancel' },
      { text: 'ダイヤを買う', onPress: () => setShop(true) },
    ]);

  // 成功したときだけ振動で知らせる。失敗（直前にかけら・ダイヤが減った等）はお知らせだけ
  const done = (ok: boolean, title: string, msg: string) => {
    if (ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    else Alert.alert(title, msg);
  };

  const exchange = (it: GachaItem) => {
    const cost = SHARD_COST[it.rarity];
    if (shards < cost) {
      Alert.alert('かけらが足りません', `あと${cost - shards}個です。同じ推しで同じグッズがダブると、かけらがたまります。`);
      return;
    }
    const dupe = (owned[it.id] ?? 0) > 0;
    Alert.alert(`${it.name}と交換しますか？`, isShared(it.id)
      ? `かけら${cost}個を使います。${typeLabel(it)}です（${placeLabel(it)}）。どの推しでも使えます。${dupe ? '\nもう持っているので、ダブりになり、かけらには戻りません。' : ''}`
      : `かけら${cost}個を使います。${who}の図鑑に入ります。${dupe ? `\n${who}はもう持っているので、ダブりになり、かけらには戻りません。` : ''}`, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '交換する',
        onPress: () => {
          let ok = false;
          update((d) => {
            const r = exchangeItem(d.gacha ?? newGachaState(), it.id, oshiId, list, annivLabel(d.anniversaries, oshiId, today));
            ok = typeof r !== 'string';
            return typeof r === 'string' ? d : { ...d, gacha: r };
          });
          done(ok, '交換できませんでした', 'かけらの数が変わったかもしれません。もう一度お試しください。');
        },
      },
    ]);
  };

  const buyItem = (it: GachaItem) => {
    if ((owned[it.id] ?? 0) > 0) return;
    if (dia < SHOP_ITEM_DIA) return noDia();
    Alert.alert(`${it.name}を買いますか？`, `💎${SHOP_ITEM_DIA}を使います（無償のダイヤから先に使います）。${who}の図鑑に入ります。`, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '買う',
        onPress: () => {
          let ok = false;
          update((d) => {
            const r = buyShopItem(d.gacha ?? newGachaState(), it.id, oshiId);
            ok = typeof r !== 'string';
            return typeof r === 'string' ? d : { ...d, gacha: r };
          });
          done(ok, '買えませんでした', 'ダイヤの数が変わったか、もう持っているかもしれません。');
        },
      },
    ]);
  };

  const buySet = (setId: string) => {
    const set = SHOP_SETS.find((x) => x.id === setId);
    const { dia: price, missing } = shopSetPrice(g, setId, oshiId);
    if (!set || !missing.length) return;
    if (dia < price) return noDia();
    Alert.alert(`${set.name}を買いますか？`, `💎${price}で、まだ持っていない${missing.length}色が${who}の図鑑に入ります（無償のダイヤから先に使います）。`, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '買う',
        onPress: () => {
          let ok = false;
          update((d) => {
            const r = buyShopSet(d.gacha ?? newGachaState(), setId, oshiId);
            ok = typeof r !== 'string';
            return typeof r === 'string' ? d : { ...d, gacha: r };
          });
          done(ok, '買えませんでした', 'ダイヤの数が変わったか、もう持っているかもしれません。');
        },
      },
    ]);
  };

  /** 買った背景を、いま選んでいる推しの祭壇に使う */
  const applyBg = (bg: (typeof ALTAR_BGS)[number], bought = false) =>
    Alert.alert(bought ? `「${bg.name}」を買いました` : `「${bg.name}」を使いますか？`, `${who}の祭壇の背景にします。あとから祭壇の画面でも選べます。`, [
      { text: 'あとで', style: 'cancel' },
      {
        text: '祭壇に使う',
        onPress: () => {
          update((d) => ({ ...d, gacha: setAltarBg(d.gacha ?? newGachaState(), oshiId, bg.id) }));
          router.dismissTo('/gacha/altar');
        },
      },
    ]);

  const buyBg = (bg: (typeof ALTAR_BGS)[number]) => {
    if (hasAltarBg(g, bg.id)) return applyBg(bg);
    if (dia < bg.dia) return noDia();
    Alert.alert(`祭壇の背景「${bg.name}」を買いますか？`, `💎${bg.dia}を使います（無償のダイヤから先に使います）。すべての推しの祭壇で使えます。`, [
      { text: 'やめる', style: 'cancel' },
      {
        text: '買う',
        onPress: () => {
          let ok = false;
          update((d) => {
            const r = buyAltarBg(d.gacha ?? newGachaState(), bg.id);
            ok = typeof r !== 'string';
            return typeof r === 'string' ? d : { ...d, gacha: r };
          });
          done(ok, '買えませんでした', 'ダイヤの数が変わったか、もう持っているかもしれません。');
          if (ok) applyBg(bg, true);
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#050913' }}>
      <FocusStatusBar light />
      <Stack.Screen options={{ title: '交換所', headerStyle: { backgroundColor: '#050913' }, headerTitleStyle: { color: '#FFF', fontWeight: '800' } }} />
      <ScrollView contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: 60 }}>
        {/* 持っているかけら・ダイヤ */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Stat icon={<ShardIcon size={20} />} label="かけら" value={shards} color="#C9FFF0" />
          <Pressable accessibilityRole="button" accessibilityLabel={`ダイヤ${dia}個、ダイヤを買う`} onPress={() => setShop(true)} style={{ flex: 1 }}>
            <Stat icon={<Text style={{ fontSize: 16 }}>💎</Text>} label="ダイヤ" value={dia} color="#FFFFFF" plus />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: '#FFFFFF14', borderRadius: 12, padding: 3 }}>
          {(['shards', 'dia'] as const).map((k) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: tab === k ? '#FFFFFF' : 'transparent', alignItems: 'center' }}>
              <Text style={{ fontWeight: '800', color: tab === k ? '#0A1633' : '#FFFFFFCC' }}>{k === 'shards' ? 'かけらで交換' : 'ダイヤで買う'}</Text>
            </Pressable>
          ))}
        </View>

        {tab === 'shards' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['goods', 'deco'] as const).map((k) => (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} hitSlop={4} style={{ flex: 1, minHeight: 40, borderRadius: 999, borderWidth: 1.5, borderColor: kind === k ? '#8EF0C4' : '#FFFFFF33', backgroundColor: kind === k ? '#8EF0C426' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={1.4} style={{ fontWeight: '800', fontSize: 13, color: kind === k ? '#8EF0C4' : '#FFFFFFB3' }}>{k === 'goods' ? '推しのグッズ' : '着せ替え'}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {deco ? null : (
          <View style={{ gap: 6 }}>
            <Text style={{ color: '#BFE3FF', fontSize: 12, fontWeight: '700' }}>だれのグッズにしますか</Text>
            <OshiChips oshis={data.oshis} value={oshiId} onChange={setPick} />
          </View>
        )}

        {tab === 'shards' ? (
          <>
            <View style={{ backgroundColor: '#FFFFFF10', borderRadius: 12, padding: 10, gap: 4 }}>
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '800' }}>{deco ? '着せ替えは、どの推しでも使えます' : '同じ推しで同じグッズがダブると、かけらになります'}</Text>
              <Text style={{ color: '#FFFFFFAA', fontSize: 11, lineHeight: 16 }}>
                ダブり1枚で R {SHARD_GAIN[0]}・SR {SHARD_GAIN[1]}・SSR {SHARD_GAIN[2]}・UR {SHARD_GAIN[3]}個。{deco ? 'テンプレート・フォント・背景・スタンプ・お部屋などを、選んで手に入れられます。' : 'ダブったグッズもそのまま残ります（痛バに並びます）。期間限定のグッズは開催中だけ、誕生日・記念日のグッズはその推しの誕生日ガチャ・記念日ガチャのあいだだけ交換できます。'}
              </Text>
            </View>
            {([3, 2, 1, 0] as GachaRarity[]).map((r) => {
              const items = shown.filter((i) => i.rarity === r);
              if (!items.length) return null;
              return (
                <View key={r} style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <RarityTag r={r} size={13} />
                    <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>かけら {SHARD_COST[r]}個</Text>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {items.map((it) => (
                      <Cell key={it.id} item={it} oshi={oshi} w={w} have={owned[it.id] ?? 0} onPress={() => exchange(it)} dim={shards < SHARD_COST[r]} price={<Price shard n={SHARD_COST[r]} />} />
                    ))}
                  </View>
                </View>
              );
            })}
          </>
        ) : (
          <>
            <View style={{ backgroundColor: '#FFFFFF10', borderRadius: 12, padding: 10 }}>
              <Text style={{ color: '#FFFFFFAA', fontSize: 11, lineHeight: 16 }}>確率なしで、選んだものがそのまま手に入ります。ダイヤは無償のものから先に使います。</Text>
            </View>
            <Text style={{ color: '#FFE9A3', fontWeight: '900' }}>ふちの色違いトレカ</Text>
            {SHOP_SETS.map((set) => {
              const { dia: price, missing } = shopSetPrice(g, set.id, oshiId);
              const names = set.items.map((id) => SHOP_ITEMS.find((i) => i.id === id)?.name.replace('ふちトレカ', '') ?? '').join('・');
              return (
                <Pressable
                  key={set.id}
                  accessibilityRole="button"
                  accessibilityLabel={missing.length ? `${set.name}、ダイヤ${price}` : `${set.name}（全部持っています）`}
                  onPress={() => buySet(set.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, padding: 10, backgroundColor: '#FFFFFF14', borderWidth: 1, borderColor: '#FFE9A355', opacity: missing.length && dia < price ? 0.6 : 1 }}>
                  <View style={{ flexDirection: 'row' }}>
                    {set.items.map((id, i) => {
                      const it = SHOP_ITEMS.find((x) => x.id === id);
                      return it ? (
                        <View key={id} style={{ marginLeft: i ? -w * 0.22 : 0, transform: [{ rotate: `${(i - 1) * 8}deg` }] }}>
                          <GachaItemView item={it} oshi={oshi} w={w * 0.42} />
                        </View>
                      ) : null;
                    })}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>{set.name}</Text>
                    <Text style={{ color: '#FFFFFFAA', fontSize: 11 }}>{names}</Text>
                    {missing.length ? (
                      <>
                        <Price n={price} />
                        {price < SHOP_ITEM_DIA * missing.length ? <Text style={{ color: '#FFB8D6', fontSize: 11, fontWeight: '800' }}>1枚ずつより💎{SHOP_ITEM_DIA * missing.length - price}おトク</Text> : null}
                      </>
                    ) : (
                      <Owned />
                    )}
                  </View>
                </Pressable>
              );
            })}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SHOP_ITEMS.map((it) => {
                const have = (owned[it.id] ?? 0) > 0;
                return <Cell key={it.id} item={it} oshi={oshi} w={w} have={0} done={have} onPress={() => buyItem(it)} dim={!have && dia < SHOP_ITEM_DIA} price={have ? <Owned /> : <Price n={SHOP_ITEM_DIA} />} />;
              })}
            </View>
            <Text style={{ color: '#FFE9A3', fontWeight: '900' }}>祭壇の背景</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {ALTAR_BGS.filter((b) => b.dia > 0).map((bg) => {
                const have = hasAltarBg(g, bg.id);
                return (
                  <Pressable key={bg.id} accessibilityRole="button" accessibilityLabel={`${bg.name}${have ? '（持っています。タップで祭壇に使う）' : `、ダイヤ${bg.dia}`}`} onPress={() => buyBg(bg)} style={{ width: (width - 28 - 8) / 2, gap: 6, opacity: !have && dia < bg.dia ? 0.6 : 1 }}>
                    <AltarSwatch bg={bg.id} color={oshiMain(oshi)} w={(width - 28 - 8) / 2} />
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ flex: 1, color: '#FFF', fontWeight: '800', fontSize: 12 }} numberOfLines={1}>
                        {bg.name}
                      </Text>
                      {have ? <Owned /> : <Price n={bg.dia} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: '#FFFFFF88', fontSize: 11, lineHeight: 16 }}>買った背景はすべての推しの祭壇で使えます。祭壇の画面の「背景」でいつでも替えられます。</Text>
          </>
        )}
      </ScrollView>
      <ShopSheet visible={shop} onClose={() => setShop(false)} />
    </View>
  );
}

function Stat({ icon, label, value, color, plus }: { icon: React.ReactNode; label: string; value: number; color: string; plus?: boolean }) {
  return (
    <LinearGradient colors={['#FFFFFF1F', '#FFFFFF0A']} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#FFFFFF2A' }}>
      {icon}
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#FFFFFFAA', fontSize: 11, fontWeight: '700' }}>{label}</Text>
        <Text style={{ color, fontSize: 20, fontWeight: '900' }}>{value.toLocaleString('ja-JP')}</Text>
      </View>
      {plus ? (
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#FF5C9A', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#FFF', fontWeight: '900', marginTop: -1 }}>＋</Text>
        </View>
      ) : null}
    </LinearGradient>
  );
}

function Price({ n, shard }: { n: number; shard?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      {shard ? <ShardIcon size={12} /> : <Text style={{ fontSize: 10 }}>💎</Text>}
      <Text style={{ color: shard ? '#C9FFF0' : '#FFFFFF', fontWeight: '900', fontSize: 12 }}>{n.toLocaleString('ja-JP')}</Text>
    </View>
  );
}

function Owned() {
  return <Text style={{ color: '#8EF0C4', fontWeight: '900', fontSize: 11 }}>持っています</Text>;
}

function Cell({ item, oshi, w, have, done, dim, price, onPress }: { item: GachaItem; oshi?: Parameters<typeof GachaItemView>[0]['oshi']; w: number; have: number; done?: boolean; dim?: boolean; price: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}（${GACHA_RARITIES[item.rarity].label}）${item.deco ? `、${typeLabel(item)}、${placeLabel(item)}` : ''}${have ? `、${have}個持っています` : ''}`} onPress={onPress} style={({ pressed }) => ({ width: w, gap: 4, opacity: dim ? 0.55 : 1, transform: [{ scale: pressed && !done ? 0.96 : 1 }] })}>
      <View>
        <GachaItemView item={item} oshi={oshi} w={w} />
        {have ? (
          <View style={{ position: 'absolute', right: 4, top: 4, backgroundColor: '#000A', borderRadius: 6, paddingHorizontal: 5 }}>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>所持{have}</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: '#FFFFFFDD', fontSize: 11, fontWeight: '700' }} numberOfLines={1}>
        {item.name}
      </Text>
      {item.deco ? (
        // 使う場所が2行になる種類と並んでも、値段の高さがそろうようにする
        <View style={{ minHeight: 40 }}>
          <Text style={{ color: '#BFE3FF', fontSize: 10, lineHeight: 13, fontWeight: '700' }}>{typeLabel(item)}</Text>
          <Text style={{ color: '#FFFFFFB3', fontSize: 10, lineHeight: 13 }}>{ITEM_USES[item.deco]}</Text>
        </View>
      ) : null}
      {price}
    </Pressable>
  );
}
