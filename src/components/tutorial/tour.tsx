// 案内の機能紹介：本物のホームを暗くして、紹介する所だけを明るい窓にする
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA } from '@/lib/chara';
import { ensurePermission } from '@/lib/notifications';
import { autoPlaySong, stopSong } from '@/lib/song-player';
import { isPreview, songSrc } from '@/lib/songs';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { bringSpot, HOME_TOP, homeToTop, type Spot, type SpotRect } from '@/lib/tour-spot';
import type { GuideStep } from '@/lib/tutorial';

import { ItemImg } from '../decor';
import { HOME_ICON_ART, type HomeIconKind } from '../home-icons';
import { HomePanel } from '../home-look';
import { Actions, Bubble, Fade, fill, FONT_MAX, Glow, GlowButton, MOVE_MS, PlainButton, type Hole } from './parts';
import { SongPicker, SongStage, useGuideSong } from './song';

type TourId = 'home' | 'song' | 'count' | 'make' | 'tabs' | 'widget';
const SPOTS: Record<TourId, Spot | 'tabbar' | null> = { home: 'hero', song: 'song', count: 'card', make: 'actions', tabs: 'tabbar', widget: null };

export function isTour(s: GuideStep): s is TourId {
  return s in SPOTS;
}

/** 下のタブの高さ（ホームバーの分を除く） */
const TABBAR = 56;
/** 窓のふちに付ける札。いま話している所の名前 */
const LABELS: Record<TourId, string> = { home: '推しの場所', song: '推しのテーマソング', count: '記念日まで', make: '推し活ボタン', tabs: '画面の切り替え', widget: '' };

/** 照らす窓。幕は案内の土台が描き、窓の場所だけをここから知らせる */
export type Lit = { hole: Hole | null; radius: number };
/** 曲の段で、札の下に置く吹き出しとボタンの高さ。文字を大きくしている人には、そのぶん広く */
const songPanel = (fontScale: number) => 292 + (Math.min(Math.max(fontScale, 1), FONT_MAX) - 1) * 260;

export function TourStep({ step, still, reduce, top, onBack, onNext, last, onLit, onReady }: { step: TourId; still: boolean; /** 視差効果を減らす */ reduce: boolean; top: number; onBack?: () => void; onNext: () => void; last: boolean; onLit: (l: Lit) => void; /** 窓の行き先が決まり、説明を出してよい */ onReady: (s: TourId) => void }) {
  const { data } = useStore();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const oshi = data.oshis.find((o) => o.id === data.homeOshiId) ?? data.oshis[0];
  const mine = !!oshi && oshi.id !== CHARA.id;
  const hasDay = data.anniversaries.some((a) => a.oshiId === oshi?.id);
  const [panelH, setPanelH] = useState(0);
  const [found, setFound] = useState<{ step: TourId; rect: SpotRect | null } | null>(null);
  const [asking, setAsking] = useState(false);

  // 紹介する所が見える位置までホームを動かして、場所を測る。測れなければ、窓なしで説明だけ出す
  useEffect(() => {
    let live = true;
    const spot = SPOTS[step];
    (async () => {
      if (spot === null || spot === 'tabbar') {
        homeToTop(!reduce);
        return spot === 'tabbar' ? { x: 0, y: height - insets.bottom - TABBAR, w: width, h: insets.bottom + TABBAR } : null;
      }
      // ボタンは下のほうに置き、上に1つずつの説明を並べる
      // 曲の札は、下の説明に隠れない高さまで。上の推しの窓もいっしょに照らす
      const place = (h: number) => (spot === 'actions' ? height - insets.bottom - TABBAR - 16 - h : spot === 'song' ? height - insets.bottom - songPanel(fontScale) - h : top + (spot === 'hero' ? 38 : 22));
      return bringSpot(spot, place, insets.top + HOME_TOP, !reduce, (rect) => live && setFound({ step, rect }));
    })()
      .catch(() => null)
      .then((rect) => live && setFound({ step, rect }));
    return () => {
      live = false;
    };
    // 曲を選ぶとホームの札の高さが変わるので、曲が変わったら測り直す。reduce は動かし方だけなので、変わっても測り直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, top, width, height, insets.top, insets.bottom, oshi?.id, songSrc(oshi?.song)]);

  const ready = found?.step === step;
  const raw = ready ? found.rect : null;
  const pad = step === 'tabs' ? 0 : 6;
  // 説明の板は、窓が下のほうにあれば上に、そうでなければ下に置く
  const above = step === 'tabs' || (step !== 'song' && !!raw && raw.y > height * 0.5);
  const low = above ? height - 4 : height - panelH - 10;
  // 窓の上の飾りは、推しの窓の枠より少し上に出る
  const y = raw ? (step === 'song' ? top + 4 : Math.max(top + 4, raw.y - (step === 'home' ? 34 : pad))) : 0;
  // 幕の継ぎ目に線が出ないように、窓は切りのよい場所に置く
  const left = raw ? Math.round(Math.max(4, raw.x - pad)) : 0;
  const up = Math.round(y);
  const hole = raw && { x: left, y: up, w: Math.round(Math.min(width - left * 2, raw.w + pad * 2)), h: Math.round(Math.max(52, Math.min(raw.y + raw.h + pad, low) - y)) };
  const r = step === 'tabs' ? 20 : 24;
  const [hx, hy, hw, hh] = hole ? [hole.x, hole.y, hole.w, hole.h] : [0, 0, 0, 0];
  const lit = !!hole;
  useLayoutEffect(() => {
    if (!ready) return;
    onLit({ hole: lit ? { x: hx, y: hy, w: hw, h: hh } : null, radius: r });
    onReady(step);
  }, [ready, step, lit, hx, hy, hw, hh, r, onLit, onReady]);

  const song = useGuideSong(oshi, step === 'song');
  const [picking, setPicking] = useState(false);

  const askNotify = async () => {
    if (asking) return;
    setAsking(true);
    await ensurePermission().catch(() => false);
    setAsking(false);
    onNext();
  };

  const name = oshi?.name ?? '推し';
  const body: { line: string; small?: string; extra?: ReactNode; button: ReactNode; other?: ReactNode } = {
    home: {
      line: mine ? `ほら、${name}の場所。\n開いたら、まずここで会える。` : '今は俺が立ってるけど、\n推しが来たらゆずるよ。',
      small: mine ? '写真は「編集」から変えられます' : 'ホームの「自分の推しに変える」から、いつでも登録できます',
      button: <GlowButton title="つぎへ" hint="ここをタップ" onPress={onNext} />,
    },
    song: {
      line: oshi?.song && song.heard ? (isPreview(oshi.song) ? 'いい曲だね。\n聴きたくなったら、ここの▶。' : 'いい曲だね。\n次からこれで始まるよ。') : song.heard ? 'こんなふうに、\n推しの曲をここに置けるんだ。' : 'で、ここ。俺のお気に入り。\n推しの曲を流せるんだ。',
      small: song.heard ? (oshi?.song ? '曲は、写真の下の札から変えられます' : mine ? '聞こえないときは、消音スイッチを確認' : '推しを登録したら、好きな曲を選べます') : '推しごとに1曲、決められます',
      button: !song.heard || song.fresh ? <GlowButton title={oshi?.song ? (song.fresh ? '▶ 試聴してみる' : 'この推しの曲を流す') : '見本を聴いてみる'} hint="ここをタップ" onPress={song.listen} /> : mine && !oshi?.song ? <GlowButton title="推しの曲をさがす" onPress={() => { song.stop(); setPicking(true); }} /> : <GlowButton title="つぎへ" onPress={onNext} />,
      other: !song.heard || song.fresh || (mine && !oshi?.song) ? <PlainButton title={song.heard && !oshi?.song ? '曲はあとで' : '聴かずにつぎへ'} onPress={onNext} /> : mine && oshi?.song ? <PlainButton title="ほかの曲にする" onPress={() => { song.stop(); setPicking(true); }} /> : undefined,
    },
    count: {
      line: hasDay ? 'あと何日か、ここに出るよ。\n前の日と当日に声かける。' : '記念日を入れたら数えるよ。\n前の日と当日に声かける。',
      small: '100日・1000日のキリ番も数えます',
      button: <GlowButton title="通知を受け取る" disabled={asking} onPress={askNotify} />,
      other: <PlainButton title="通知はあとで" disabled={asking} onPress={onNext} />,
    },
    make: {
      line: 'やりたいことは、\nだいたいここにある。',
      extra: (
        <HomePanel radius={20} style={{ paddingVertical: 6, paddingHorizontal: 12 }}>
          {MAKE.map(([kind, title, text]) => (
            <View key={kind} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 }}>
              <Image source={HOME_ICON_ART[kind]} contentFit="contain" style={{ width: 34, height: 34 }} />
              <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={FONT_MAX} style={{ width: 84, color: T.text, fontWeight: '900', fontSize: 14 }}>
                {title}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={FONT_MAX} style={{ flex: 1, color: T.sub, fontSize: 12 }}>
                {text}
              </Text>
            </View>
          ))}
        </HomePanel>
      ),
      button: <GlowButton title="つぎへ" onPress={onNext} />,
    },
    tabs: {
      line: 'ほかの画面は、下から。\nマイホームは3Dの部屋だよ。',
      extra: (
        <Rows
          rows={[
            ['shortcake', 'カレンダー', '記念日・締切・ライブをまとめて見る'],
            ['couch_and_lamp', 'マイホーム', '推しとグッズを3Dの部屋に飾る'],
            ['love_letter', '記録', '推し活の思い出と出費を残す'],
          ]}
        />
      ),
      button: <GlowButton title="つぎへ" onPress={onNext} />,
    },
    widget: {
      line: '待ち受けにも置けるよ。\nアプリを開かなくても会える。',
      extra: (
        <Rows
          rows={[
            ['mobile_phone', '1. 長押し', 'ホーム画面の何もない所を長押し'],
            ['sparkles', '2. 編集', '左上の「編集」→「ウィジェットを追加」'],
            ['heart_with_ribbon', '3. 推し日和', '「推し日和」を選んで追加'],
          ]}
        />
      ),
      button: <GlowButton title={last ? 'おわる' : '最後の贈り物へ'} onPress={onNext} />,
    },
  }[step];

  return (
    <View style={fill}>
      {step === 'song' && hole && raw ? <SongStage hole={hole} chip={raw} oshi={oshi} on={song.on} still={reduce} /> : null}
      {hole ? (
        <LateIn key={step} now={reduce}>
          <Glow halo={false} radius={r} style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />
          <SpotLabel text={LABELS[step]} x={hole.x + 14} y={hole.y - (above ? 22 : 10)} />
        </LateIn>
      ) : null}
      <View
        onLayout={(e) => setPanelH(e.nativeEvent.layout.height)}
        style={[
          { position: 'absolute', left: 0, right: 0, paddingHorizontal: 18, gap: 16 },
          step === 'widget' ? { top: top + 10, bottom: insets.bottom + 14, justifyContent: 'center' } : above ? { bottom: raw ? height - y + 36 : insets.bottom + 14 } : { bottom: 0, paddingBottom: insets.bottom + 14, paddingTop: 8 },
        ]}>
        <Bubble still={still} line={body.line} small={body.small} />
        {body.extra}
        <Actions onBack={onBack}>{body.button}</Actions>
        {body.other}
      </View>
      {oshi && mine ? (
        <Fade on={picking && step === 'song'}>
          <SongPicker
            oshi={oshi}
            top={top}
            onDone={(s) => {
              setPicking(false);
              // 取り込んだ曲はすぐ流し、検索で選んだ曲は▶を待つ
              stopSong();
              void autoPlaySong(s);
            }}
          />
        </Fade>
      ) : null}
    </View>
  );
}

/** 光るふちと札は、窓が着いてから出す */
function LateIn({ now, children }: { now: boolean; children: ReactNode }) {
  const [on, setOn] = useState(now);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), now ? 0 : MOVE_MS - 60);
    return () => clearTimeout(t);
  }, [now]);
  return <Fade on={on} ms={200}>{children}</Fade>;
}

/** 窓の左上に付ける、金の札 */
function SpotLabel({ text, x, y }: { text: string; x: number; y: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, borderRadius: 999, backgroundColor: '#FFE08A', borderWidth: 1.5, borderColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 3 }}>
      <Text allowFontScaling={false} style={{ color: '#4A2E00', fontWeight: '900', fontSize: 13 }}>
        {text}
      </Text>
    </View>
  );
}

const MAKE: [kind: HomeIconKind, title: string, text: string][] = [
  ['create', '画像を作る', '推しの写真を飾って画像に'],
  ['goods', 'グッズ', '持っているグッズを写真で残す'],
  ['live', 'ライブ', '公演の日程を登録する'],
  ['altar', '祭壇・痛バ', 'ガチャで当てたグッズを飾る'],
  ['kisekae', 'きせかえ', 'ホームとウィジェットを変える'],
];

function Rows({ rows }: { rows: [icon: string, title: string, text: string][] }) {
  return (
    <HomePanel radius={20} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
      {rows.map(([icon, title, text]) => (
        <View key={title} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
          <ItemImg name={icon} size={38} />
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.text, fontWeight: '900', fontSize: 15 }}>
              {title}
            </Text>
            <Text maxFontSizeMultiplier={FONT_MAX} style={{ color: T.sub, fontSize: 12 }}>
              {text}
            </Text>
          </View>
        </View>
      ))}
    </HomePanel>
  );
}
