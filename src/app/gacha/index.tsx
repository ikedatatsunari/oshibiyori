// 推しカードガチャ（毎日1回無料・チケット・ダイヤ）
import { annivLabel } from '@/lib/gacha/anniv-label';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FocusStatusBar } from '@/components/focus-status-bar';
import { HoloCard } from '@/components/gacha/holo';
import { useEquip } from '@/components/gacha/equip-dock';
import { useGachaFonts, useGachaPick } from '@/components/gacha/hooks';
import { CARD_RATIO, GACHA_IMAGES, GachaItemView, RarityTag, ShardIcon, ShopTag } from '@/components/gacha/items';
import { OshiChips } from '@/components/gacha/oshi-chips';
import { OpenSequence } from '@/components/gacha/open-gate';
import { holoFor, Zoom } from '@/components/gacha/open-sequence';
import { ShopSheet } from '@/components/gacha/shop-sheet';
import { OshiAvatar } from '@/components/ui';
import { ADS_ON, showRewardedAd } from '@/lib/ads';
import { formatYMD, upcoming } from '@/lib/dates';
import { CATALOG_ITEMS, GACHA_RARITIES, GACHA_SERIES, GACHA_TYPE_LABELS, gachaItemById, itemSeries, seriesPool, SHARED_SERIES, typeLabel, placeLabel, type GachaItem, type GachaRarity, type GachaType } from '@/lib/gacha/catalog';
import {
  activeBanners,
  annivCooling,
  AD_REWARD,
  adsLeft,
  claimPass,
  collectionProgress,
  DIA_ONE,
  DIA_TEN,
  diamonds,
  formatRate,
  grantAd,
  newGachaState,
  oddsTable,
  ownedFor,
  payFor,
  PITY_MAX,
  pull,
  TEN_COST,
  type PullResult,
} from '@/lib/gacha/engine';
import type { ItemType } from '@/lib/items';
import { useStore } from '@/lib/store';
import type { Oshi } from '@/lib/types';

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export default function GachaScreen() {
  const { data, all, update } = useStore();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  useGachaFonts();
  // 引く推し（どの推しのグッズにするか）。図鑑・交換所・祭壇と同じ選択
  const [oshi, setPickOshi] = useGachaPick();
  const g = data.gacha ?? newGachaState();
  const today = formatYMD(new Date());
  const todays = useMemo(() => upcoming(all, new Date()).filter((x) => x.days === 0), [all]);
  // 今日の記念日（第1弾の画面で案内する。記念日のチケット・UR確定は 2026-12-23 にやめ、記念日ガチャだけが開く）
  const anniv = todays[0];
  const annivOshi = anniv ? data.oshis.find((o) => o.id === anniv.anniversary.oshiId) : undefined;
  const isAnnivDay = !!anniv;
  // 開催中の弾（常設・推しの誕生日・期間限定・復刻）
  const birthdays = useMemo(
    () => data.anniversaries.filter((a) => a.kind === 'birthday' && a.repeatYearly && !a.milestone && data.oshis.some((o) => o.id === a.oshiId)).map((a) => ({ oshiId: a.oshiId, date: a.date })),
    [data.anniversaries, data.oshis],
  );
  // 記念日ガチャ（誕生日以外の毎年の記念日の当日）
  const yearlyAnnivs = useMemo(
    () => data.anniversaries.filter((a) => a.kind !== 'birthday' && a.repeatYearly && !a.milestone && data.oshis.some((o) => o.id === a.oshiId)).map((a) => ({ oshiId: a.oshiId, date: a.date, dateSetAt: a.dateSetAt })),
    [data.anniversaries, data.oshis],
  );
  const banners = activeBanners(today, birthdays, undefined, yearlyAnnivs);
  // アイテムや画像を作る画面から、見たい弾を開いて来たとき
  const wanted = useLocalSearchParams<{ series?: string }>().series;
  const [bannerKey, setBannerKey] = useState<string | null>(SHARED_SERIES.includes(wanted ?? '') ? `${wanted}:` : null);
  const keyOf = (b: (typeof banners)[number]) => `${b.series.id}:${b.oshiId ?? ''}`;
  const banner = banners.find((b) => keyOf(b) === bannerKey) ?? banners[0];
  const pool = seriesPool(banner.series);
  // 着せ替えの弾は、すべての推しで共通（引く推しを選ばない）
  const shared = SHARED_SERIES.includes(banner.series.id);
  // 引いたアイテムを持たせる推し（誕生日ガチャはその推し、ほかはホームの推し）
  const bannerOshi = (banner.oshiId ? data.oshis.find((o) => o.id === banner.oshiId) : undefined) ?? oshi;
  // 推しがいないときは、交換所・祭壇と同じく龍青のものにする（図鑑が分かれないように）
  const pullOshiId = bannerOshi?.id ?? 'ryusei';
  // 記念日の案内は第1弾の画面に出す（誕生日ガチャの画面ではその案内を優先）
  const isAnniv = isAnnivDay && !shared && banner.series.kind !== 'birthday' && banner.series.kind !== 'anniversary';
  const [results, setResults] = useState<PullResult[] | null>(null);
  const [lastShards, setLastShards] = useState<{ dupes: number; shards: number } | null>(null);
  const [run, setRun] = useState(0);
  const [sheet, setSheet] = useState<'odds' | 'book' | 'shop' | null>(null);
  const shards = g.shards ?? 0;
  // 上の1行に入りきらないときは、見出しの「ガチャ」が切れないよう、かけらを省く（下の交換所でも見られる）
  const digit = 8.6 * Math.min(fontScale, HEAD_SCALE);
  const len = (n: number) => n.toLocaleString('ja-JP').length;
  const shardsFit = width >= 273 + digit * (len(shards) + len(g.tickets) + len(diamonds(g)));


  const pay1 = payFor(g, 1, today);
  const pay10 = payFor(g, 10, today);
  const free = pay1 === 'free';
  const adLeft = adsLeft(g, today);
  // 動画の読み込み中（最大15秒）にもう一度押されても、2本目を頼まない。
  // 守りは ref（同じ瞬間の二度タップでも止まる）、薄く表示するのは state
  const adLoading = useRef(false);
  const [adBusy, setAdBusy] = useState(false);

  // 推し活パスの毎日分を受け取る
  useEffect(() => {
    update((d) => {
      const c = claimPass(d.gacha ?? newGachaState(), formatYMD(new Date()));
      return c ? { ...d, gacha: c } : d;
    });
  }, [update]);

  const watchAd = async () => {
    if (!ADS_ON) {
      Alert.alert('準備中です', '動画を見てダイヤをもらう機能は、次のアップデートで始まります。');
      return;
    }
    if (adLeft <= 0 || adLoading.current) return;
    adLoading.current = true;
    setAdBusy(true);
    const ok = await showRewardedAd().finally(() => {
      adLoading.current = false;
      setAdBusy(false);
    });
    if (!ok) {
      Alert.alert('ダイヤはもらえませんでした', '動画を最後まで見るともらえます。動画が出ないときは、少し時間をおいてお試しください。');
      return;
    }
    update((d) => {
      const n = grantAd(d.gacha ?? newGachaState(), formatYMD(new Date()));
      return n ? { ...d, gacha: n } : d;
    });
  };
  const { have, all: total } = collectionProgress(g, pool, pullOshiId);

  // 開封演出のあいだは次を引けない（二度押しで2回分の演出が出て、1回分しか残らないのを防ぐ）
  const pulling = useRef(false);

  const doPull = (count: 1 | 10, confirmed = false) => {
    if (pulling.current) return;
    const day = formatYMD(new Date());
    // ダイヤでの10回開封は確認してから（💎1,000を使うため）
    if (count === 10 && !confirmed && payFor(data.gacha ?? newGachaState(), 10, day) === 'diamond') {
      Alert.alert('ダイヤで10回開封しますか？', `💎${DIA_TEN.toLocaleString('ja-JP')}を使います。無償のダイヤから先に使います。`, [
        { text: 'やめる', style: 'cancel' },
        { text: '開封する', onPress: () => doPull(10, true) },
      ]);
      return;
    }
    // 画面の古い状態ではなく、いまのデータから引く（直前に届いた購入や広告のダイヤを消さない）
    let out = null as ReturnType<typeof pull> | null;
    update((d) => {
      const base = d.gacha ?? newGachaState();
      // 記念日ガチャのカードには、引いた日の記念日の名前と◯周年を残す（あとで見る日で変わらないように）
      const cardText = banner.series.kind === 'anniversary' ? annivLabel(d.anniversaries, pullOshiId, day) : undefined;
      const r = pull(base, count, { today: day, oshiId: pullOshiId, pool, cardText });
      out = r;
      return r === 'no-tickets' ? d : { ...d, gacha: r.state };
    });
    const r = out as ReturnType<typeof pull> | null;
    if (!r || r === 'no-tickets') {
      Alert.alert('ダイヤが足りません', `1回は💎${DIA_ONE}、10回は💎${DIA_TEN}です。ログインボーナスや動画でもダイヤがもらえます。`, [
        { text: 'とじる', style: 'cancel' },
        { text: 'ショップへ', onPress: () => setSheet('shop') },
      ]);
      return;
    }
    pulling.current = true;
    setLastShards(null);
    setResults(r.results);
    setRun((n) => n + 1);
  };

  const cw = Math.min(width * 0.6, 260);
  const featured = gachaItemById(banner.series.featured) ?? pool[pool.length - 1];

  return (
    <View style={{ flex: 1, backgroundColor: '#020815' }}>
      <FocusStatusBar light />
      <Image source={GACHA_IMAGES.bg} style={fill} contentFit="cover" />
      <LinearGradient colors={['#02081599', '#02081522', '#020815EE']} locations={[0, 0.4, 1]} style={fill} />

      {/* 上：もどる・推し・チケット */}
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="もどる" onPress={() => router.back()} hitSlop={10} style={pill}>
          <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '800', marginTop: -2 }}>‹</Text>
        </Pressable>
        {oshi && width >= 420 ? <OshiAvatar oshi={oshi} size={34} /> : null}
        <Text maxFontSizeMultiplier={HEAD_SCALE} style={{ flexGrow: 1, flexShrink: 0, marginLeft: 4, color: '#FFF', fontWeight: '900', fontSize: 16 }} numberOfLines={1}>
          ガチャ
        </Text>
        {shardsFit ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`かけら${shards}個、交換所を開く`} onPress={() => router.push('/gacha/exchange')} style={[pill, { flexDirection: 'row', gap: 3, paddingHorizontal: 9 }]}>
            <ShardIcon size={14} />
            <Text maxFontSizeMultiplier={HEAD_SCALE} style={{ color: '#C9FFF0', fontWeight: '900', fontSize: 14 }}>{shards.toLocaleString('ja-JP')}</Text>
          </Pressable>
        ) : null}
        <View style={[pill, { flexDirection: 'row', gap: 4, paddingHorizontal: 10 }]} accessibilityLabel={`チケット${g.tickets}枚`}>
          <Text style={{ fontSize: 12 }}>🎫</Text>
          <Text maxFontSizeMultiplier={HEAD_SCALE} style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 14 }}>{g.tickets}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`ダイヤ${diamonds(g)}個、ショップを開く`} onPress={() => setSheet('shop')} style={[pill, { flexDirection: 'row', gap: 4, paddingLeft: 10, paddingRight: 4 }]}>
          <Text style={{ fontSize: 12 }}>💎</Text>
          <Text maxFontSizeMultiplier={HEAD_SCALE} style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>{diamonds(g).toLocaleString('ja-JP')}</Text>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#FF5C9A', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#FFF', fontWeight: '900', marginTop: -1 }}>＋</Text>
          </View>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 200, gap: 12 }}>
        {/* 開催中の弾が2つ以上なら切り替え */}
        {banners.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {banners.map((b) => {
              const on = keyOf(b) === keyOf(banner);
              const who = b.oshiId ? data.oshis.find((o) => o.id === b.oshiId)?.name : undefined;
              return (
                <Pressable key={keyOf(b)} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setBannerKey(keyOf(b))} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? '#FFFFFF' : '#FFFFFF1A', borderWidth: 1, borderColor: on ? '#FFFFFF' : '#FFFFFF33' }}>
                  <Text style={{ color: on ? '#0A1633' : '#FFFFFFCC', fontWeight: '800', fontSize: 13 }} numberOfLines={1}>
                    {b.series.kind === 'birthday' && who ? `🎂 ${who}` : b.series.kind === 'anniversary' && who ? `💐 ${who}` : b.series.tab ?? b.series.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* 引く推し（誕生日ガチャはその推しに決まっている） */}
        {banner.series.kind !== 'birthday' && banner.series.kind !== 'anniversary' && !shared && data.oshis.length > 1 ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: '#BFE3FF', fontSize: 12, fontWeight: '700' }}>だれのグッズを引きますか</Text>
            <OshiChips oshis={data.oshis} value={oshi?.id} onChange={setPickOshi} />
          </View>
        ) : null}

        {/* イベントバナー */}
        <LinearGradient colors={isAnniv || banner.series.kind === 'anniversary' ? ['#FF7AB6', '#C49CFF', '#6CC4FF'] : banner.series.kind === 'birthday' ? ['#FFB86B', '#FF7AB6', '#C49CFF'] : ['#10306B', '#1E9BFF', '#10306B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 1.5 }}>
          <View style={{ borderRadius: 15, backgroundColor: '#050913CC', padding: 12, gap: 2 }}>
            <Text style={{ color: '#BFE3FF', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>{isAnniv ? '記念日スペシャル' : banner.until ? `${Number(banner.until.slice(5, 7))}/${Number(banner.until.slice(8, 10))}まで開催` : '開催中'}</Text>
            <Text style={{ color: '#FFF', fontSize: 18, fontWeight: '900' }}>
              {isAnniv ? `今日は${annivOshi?.name ?? '推し'}の${anniv?.anniversary.title ?? '記念日'}` : banner.series.kind === 'birthday' || banner.series.kind === 'anniversary' ? `${bannerOshi?.name ?? '推し'}の${banner.series.title}` : banner.series.title}
            </Text>
            <Text style={{ color: '#FFFFFFCC', fontSize: 12 }}>
              {isAnniv
                ? banners.some((b) => b.series.kind === 'anniversary')
                  ? '今日だけの記念日ガチャを開催中（上の💐から）'
                  : banners.some((b) => b.series.kind === 'birthday')
                    ? banner.series.sub
                    : todays.some((x) => x.anniversary.kind !== 'birthday' && x.anniversary.repeatYearly && !x.anniversary.milestone && annivCooling(x.anniversary.dateSetAt, today))
                      ? '記念日ガチャは、記念日の追加・日付変更から7日後から開きます'
                      : banner.series.sub
                : banner.series.sub}
            </Text>
          </View>
        </LinearGradient>

        {/* 目玉のカード */}
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <HoloCard w={cw} h={cw * CARD_RATIO} rarity={featured.rarity} holo={holoFor(featured.type)}>
            <GachaItemView item={featured} oshi={bannerOshi} w={cw} />
          </HoloCard>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
            <RarityTag r={featured.rarity} size={13} />
            <Text style={{ color: '#FFF', fontWeight: '800' }}>{featured.name} ほか全{total}種</Text>
          </View>
          {shared ? (
            <Text style={{ color: '#BFE3FF', fontSize: 11, marginTop: 4 }}>当たったアイテムは、すべての推しで使えます</Text>
          ) : bannerOshi ? (
            <Text style={{ color: '#BFE3FF', fontSize: 11, marginTop: 4 }}>当たったグッズは{bannerOshi.name}の図鑑に入ります</Text>
          ) : null}
        </View>

        {/* 提供割合・図鑑・天井 */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SubBtn label="提供割合" onPress={() => setSheet('odds')} />
          <SubBtn label={`図鑑 ${have}/${total}`} onPress={() => setSheet('book')} />
          <SubBtn label="祭壇・痛バ" onPress={() => router.push('/gacha/altar')} />
          <SubBtn label="交換所" onPress={() => router.push('/gacha/exchange')} />
        </View>
        {lastShards ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/gacha/exchange')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#8EF0C41F', borderWidth: 1, borderColor: '#8EF0C466', borderRadius: 12, padding: 10 }}>
            <ShardIcon size={18} />
            <Text style={{ flex: 1, color: '#C9FFF0', fontWeight: '800', fontSize: 12 }}>
              ダブり{lastShards.dupes}枚がかけら{lastShards.shards}個になりました（いま{shards}個）
            </Text>
            <Text style={{ color: '#C9FFF0', fontWeight: '900' }}>交換所 ›</Text>
          </Pressable>
        ) : null}
        <View style={{ backgroundColor: '#FFFFFF14', borderRadius: 12, padding: 10, gap: 6 }}>
          <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>
            SSR以上確定まで あと<Text style={{ color: '#FFD36B', fontWeight: '900' }}>{PITY_MAX - g.pity}</Text>回
          </Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: '#FFFFFF22', overflow: 'hidden' }}>
            <LinearGradient colors={['#FFE9A3', '#F2C75C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${(g.pity / PITY_MAX) * 100}%`, height: 6 }} />
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={watchAd} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF14', borderRadius: 12, padding: 10, opacity: adLeft > 0 && !adBusy ? 1 : 0.5 }}>
          <Text style={{ fontSize: 20 }}>🎬</Text>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>動画を見て 💎{AD_REWARD}</Text>
            <Text style={{ color: '#BFE3FF', fontSize: 11 }}>{ADS_ON ? `今日はあと${adLeft}回` : '準備中'}</Text>
          </View>
          <Text style={{ color: '#FFE9A3', fontWeight: '900' }}>›</Text>
        </Pressable>
        {g.loginNotice?.date === today ? (
          <Text style={{ color: '#8EF0C4', fontSize: 12, fontWeight: '700' }}>
            今日のログインボーナス 💎{g.loginNotice.dia}を受け取りました
          </Text>
        ) : null}
        <Text style={{ color: '#FFFFFF88', fontSize: 11, lineHeight: 16 }}>
          毎日1回は無料。チケット → ダイヤの順に使います。ダイヤはログインボーナス・動画でももらえます。推しの記念日の当日は記念日ガチャが開きます。同じグッズがダブる（推しのグッズは同じ推しで）と「かけら」になり、交換所で好きなグッズと交換できます。
        </Text>
      </ScrollView>

      {/* 下：1回 / 10回 */}
      <LinearGradient colors={['#02081500', '#020815']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 30, paddingBottom: insets.bottom + 14, paddingHorizontal: 14 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PullBtn
            title="1回開封"
            sub={free ? '今日は無料' : pay1 === 'ticket' ? '🎫 1' : `💎 ${DIA_ONE}`}
            colors={['#BFE3FF', '#3FB4FF', '#1E6FD9']}
            ink="#05264F"
            badge={free ? 'FREE' : undefined}
            onPress={() => doPull(1)}
          />
          <PullBtn title="10回開封" sub={`${pay10 === 'ticket' ? `🎫 ${TEN_COST}` : `💎 ${DIA_TEN.toLocaleString('ja-JP')}`}・SSR以上1枚確定`} colors={['#FFF6C9', '#F2C75C', '#C98E1F']} ink="#4A2E00" onPress={() => doPull(10)} />
        </View>
      </LinearGradient>

      {results ? (
        <OpenSequence
          key={run}
          results={results}
          oshi={bannerOshi}
          onClose={() => {
            pulling.current = false;
            const dupes = results.filter((r) => r.shards);
            setLastShards(dupes.length ? { dupes: dupes.length, shards: dupes.reduce((a, r) => a + (r.shards ?? 0), 0) } : null);
            setResults(null);
          }}
        />
      ) : null}
      <OddsSheet visible={sheet === 'odds'} pool={pool} title={banner.series.title} onClose={() => setSheet(null)} />
      <ShopSheet visible={sheet === 'shop'} onClose={() => setSheet(null)} />
      <BookSheet visible={sheet === 'book'} oshis={data.oshis} value={oshi?.id} onPick={setPickOshi} ownedOf={(id) => ownedFor(g, id)} onClose={() => setSheet(null)} />
    </View>
  );
}

/** 上の1行の字は、文字を大きくする設定でもここまで */
const HEAD_SCALE = 1.15;
const pill = { height: 36, minWidth: 36, borderRadius: 18, backgroundColor: '#FFFFFF1F', borderWidth: 1, borderColor: '#FFFFFF40', alignItems: 'center', justifyContent: 'center' } as const;

function SubBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: '#FFFFFF1A', borderWidth: 1, borderColor: '#FFFFFF33', alignItems: 'center' }}>
      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function PullBtn({ title, sub, colors, ink, badge, onPress }: { title: string; sub: string; colors: [string, string, ...string[]]; ink: string; badge?: string; onPress: () => void }) {
  const { width } = useWindowDimensions();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}、${sub}`} onPress={onPress} style={({ pressed }) => ({ flex: 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={{ borderRadius: 18, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: '#FFFFFFAA', shadowColor: colors[1], shadowOpacity: 0.7, shadowRadius: 12 }}>
        <Text style={{ color: ink, fontWeight: '900', fontSize: 18 }}>{title}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontWeight: '700', fontSize: width < 350 ? 9.5 : 11, opacity: 0.85 }}>{sub}</Text>
      </LinearGradient>
      {badge ? (
        <View style={{ position: 'absolute', top: -8, right: 10, backgroundColor: '#FF5C9A', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}>
          <Text style={{ color: '#FFF', fontWeight: '900', fontSize: 11 }}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#0A1633' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
          <Text style={{ flex: 1, color: '#FFF', fontWeight: '900', fontSize: 18 }}>{title}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <Text style={{ color: '#BFE3FF', fontWeight: '800' }}>とじる</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

function OddsSheet({ visible, pool, title, onClose }: { visible: boolean; pool: GachaItem[]; title: string; onClose: () => void }) {
  return (
    <Sheet visible={visible} title={`提供割合（${title}）`} onClose={onClose}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 22, paddingBottom: 40 }}>
        <Text style={{ color: '#BFE3FF', fontSize: 12, lineHeight: 18 }}>
          1回は💎100またはチケット1枚、10回は💎1,000またはチケット10枚。ダイヤは無償分から先に使います。確定枠の割合は下にのせています。
        </Text>
        <OddsBlock pool={pool} title="通常の1枚" note="下の確定枠に当たらないときの割合です。" />
        <OddsBlock
          pool={pool}
          title="SSR以上確定の枠"
          note="10回開封の10枚目（それまでの9枚にSSR以上がないとき）と、SSR以上が9回続けて出なかった次の1回（天井）はこの割合です。"
          floor={2}
        />
      </ScrollView>
    </Sheet>
  );
}

function OddsBlock({ pool, title, note, floor = 0 }: { pool: GachaItem[]; title: string; note: string; floor?: GachaRarity }) {
  const table = oddsTable(pool, floor);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 4 }}>
        <Text style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 15 }}>{title}</Text>
        <Text style={{ color: '#BFE3FF', fontSize: 12, lineHeight: 18 }}>{note}</Text>
      </View>
      {table.map((r) => (
        <View key={r.label} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <RarityTag r={r.rarity} size={14} />
            <Text style={{ color: '#FFF', fontWeight: '900' }}>{formatRate(r.rate)}</Text>
          </View>
          {r.items.map((x) => (
            <View key={x.item.id} style={{ flexDirection: 'row', paddingLeft: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#FFFFFFCC', fontSize: 13 }}>
                  {x.item.name}（{typeLabel(x.item)}）
                </Text>
                {placeLabel(x.item) ? <Text style={{ color: '#BFE3FFB3', fontSize: 11 }}>{placeLabel(x.item)}</Text> : null}
              </View>
              <Text style={{ color: '#FFFFFFCC', fontSize: 13 }}>{x.rate.toFixed(2)}%</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const TYPES: GachaType[] = ['frame', 'badge', 'cheki', 'uchiwa', 'sticker'];
const DECO_TYPES: ItemType[] = ['template', 'font', 'frame', 'sticker', 'background', 'effect', 'room', 'prop'];

/** 図鑑（推しごと・弾ごと） */
function BookSheet({ visible, oshis, value, onPick, ownedOf, onClose }: { visible: boolean; oshis: Oshi[]; value?: string; onPick: (id: string) => void; ownedOf: (oshiId: string | undefined) => Record<string, number>; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const w = (width - 32 - 8 * 3) / 4;
  const [zoom, setZoom] = useState<PullResult[] | null>(null);
  const oshiId = value;
  const session = useEquip(oshiId ?? 'ryusei');
  const oshi = oshis.find((o) => o.id === oshiId);
  const owned = ownedOf(oshiId);
  const cell = (it: GachaItem) =>
    owned[it.id] ? (
      <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={it.name} onPress={() => setZoom([{ item: it, isNew: false }])}>
        <GachaItemView item={it} oshi={oshi} w={w} />
        {owned[it.id] > 1 ? (
          <View style={{ position: 'absolute', right: 3, bottom: 3, backgroundColor: '#000A', borderRadius: 6, paddingHorizontal: 5 }}>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '800' }}>×{owned[it.id]}</Text>
          </View>
        ) : null}
      </Pressable>
    ) : (
      <View key={it.id} accessibilityLabel={`${it.name}（まだ持っていません）`} style={{ width: w, height: w * CARD_RATIO, borderRadius: w * 0.05, backgroundColor: '#FFFFFF10', borderWidth: 1, borderColor: '#FFFFFF22', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
        <Text style={{ color: '#FFFFFF55', fontSize: w * 0.3, fontWeight: '900' }}>？</Text>
        {itemSeries(it) === 'shop' ? <ShopTag size={9} /> : <Text style={{ color: '#FFFFFF66', fontSize: 10, fontWeight: '800' }}>{GACHA_RARITIES[it.rarity].label}</Text>}
      </View>
    );
  return (
    <Sheet visible={visible} title={oshi ? `${oshi.name}の図鑑` : '図鑑'} onClose={onClose}>
      <View style={{ paddingHorizontal: 16 }}>
        <OshiChips oshis={oshis} value={oshiId} onChange={onPick} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }}>
        {GACHA_SERIES.map((sr) => {
          const items = CATALOG_ITEMS.filter((i) => itemSeries(i) === sr.id);
          if (!items.length) return null;
          const n = items.filter((i) => owned[i.id]).length;
          return (
            <View key={sr.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ color: '#FFE9A3', fontWeight: '900', fontSize: 15 }}>{sr.title}</Text>
                <Text style={{ color: '#BFE3FF', fontWeight: '800' }}>
                  {n}/{items.length}
                </Text>
              </View>
              {sr.id === 'vol1' ? (
                TYPES.map((t) => {
                  const list = items.filter((i) => i.type === t).sort((a, b) => a.rarity - b.rarity);
                  return (
                    <View key={t} style={{ gap: 6 }}>
                      <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                        {GACHA_TYPE_LABELS[t]}　<Text style={{ color: '#BFE3FF' }}>{list.filter((i) => owned[i.id]).length}/{list.length}</Text>
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>{list.map(cell)}</View>
                    </View>
                  );
                })
              ) : SHARED_SERIES.includes(sr.id) ? (
                DECO_TYPES.map((t) => {
                  const list = items.filter((i) => i.deco === t).sort((a, b) => a.rarity - b.rarity);
                  if (!list.length) return null;
                  return (
                    <View key={t} style={{ gap: 6 }}>
                      <View>
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                          {typeLabel(list[0])}　<Text style={{ color: '#BFE3FF' }}>{list.filter((i) => owned[i.id]).length}/{list.length}</Text>
                        </Text>
                        <Text style={{ color: '#FFFFFFB3', fontSize: 11 }}>{placeLabel(list[0])}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.map(cell)}</View>
                    </View>
                  );
                })
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[...items].sort((a, b) => a.rarity - b.rarity).map(cell)}</View>
              )}
              {SHARED_SERIES.includes(sr.id) ? <Text style={{ color: '#FFFFFF88', fontSize: 11 }}>すべての推しで共通です。</Text> : null}
              {sr.kind === 'birthday' ? <Text style={{ color: '#FFFFFF88', fontSize: 11 }}>推しの誕生日から7日間のガチャで出ます。</Text> : null}
              {sr.kind === 'anniversary' ? <Text style={{ color: '#FFFFFF88', fontSize: 11 }}>推しの記念日（誕生日以外）の当日だけのガチャで出ます。</Text> : null}
              {sr.kind === 'shop' ? <Text style={{ color: '#FFFFFF88', fontSize: 11 }}>交換所の「ダイヤで買う」で、確率なしで買えます。</Text> : null}
            </View>
          );
        })}
      </ScrollView>
      {zoom ? <Zoom session={session} results={zoom} index={0} oshi={oshi} onIndex={() => {}} onClose={() => setZoom(null)} /> : null}
    </Sheet>
  );
}
