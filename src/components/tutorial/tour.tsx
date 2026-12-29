// 案内の機能紹介：本物のホームを暗くして、紹介する所だけを明るい窓にする
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CHARA } from '@/lib/chara';
import { ensurePermission } from '@/lib/notifications';
import { useStore } from '@/lib/store';
import { T } from '@/lib/theme';
import { bringSpot, HOME_TOP, homeToTop, type Spot, type SpotRect } from '@/lib/tour-spot';
import type { GuideStep } from '@/lib/tutorial';

import { ItemImg } from '../decor';
import { HomePanel } from '../home-look';
import { Actions, Bubble, fill, FONT_MAX, Glow, GlowButton, PlainButton } from './parts';

type TourId = 'home' | 'count' | 'make' | 'tabs' | 'widget';
const SPOTS: Record<TourId, Spot | 'tabbar' | null> = { home: 'hero', count: 'card', make: 'actions', tabs: 'tabbar', widget: null };

export function isTour(s: GuideStep): s is TourId {
  return s in SPOTS;
}

/** 下のタブの高さ（ホームバーの分を除く） */
const TABBAR = 56;
const SHADE = '#050913D0';
/** 窓のまわりの幕の太さ。どこに窓があっても画面をおおう */
const VEIL = 3000;

export function TourStep({ step, still, top, onBack, onNext, last }: { step: TourId; still: boolean; top: number; onBack?: () => void; onNext: () => void; last: boolean }) {
  const { data } = useStore();
  const { width, height } = useWindowDimensions();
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
        homeToTop();
        return spot === 'tabbar' ? { x: 0, y: height - insets.bottom - TABBAR, w: width, h: insets.bottom + TABBAR } : null;
      }
      return bringSpot(spot, top + (spot === 'hero' ? 38 : 14), insets.top + HOME_TOP, !still);
    })()
      .catch(() => null)
      .then((rect) => live && setFound({ step, rect }));
    return () => {
      live = false;
    };
    // still は動かし方だけなので、変わっても測り直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, top, width, height, insets.top, insets.bottom, oshi?.id]);

  const ready = found?.step === step;
  const raw = ready ? found.rect : null;
  const pad = step === 'tabs' ? 0 : 6;
  // 説明の板は、窓が下のほうにあれば上に、そうでなければ下に置く
  const above = step === 'tabs' || (!!raw && raw.y > height * 0.5);
  const low = above ? height - 4 : height - panelH - 10;
  // 窓の上の飾りは、推しの窓の枠より少し上に出る
  const y = raw ? Math.max(top + 4, raw.y - (step === 'home' ? 34 : pad)) : 0;
  const hole = raw && { x: Math.max(4, raw.x - pad), y, w: Math.min(width - 8, raw.w + pad * 2), h: Math.max(40, Math.min(raw.y + raw.h + pad, low) - y) };
  const r = step === 'tabs' ? 20 : 24;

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
      line: mine ? `ここが、${name}の場所だ。\n開くたびに会える。` : '今は俺が立ってる。\nお前の推しが来たら代わる。',
      small: mine ? '写真は「編集」から変えられます' : 'ホームの「自分の推しに変える」から、いつでも登録できます',
      button: <GlowButton title="つぎへ" hint="ここをタップ" onPress={onNext} />,
    },
    count: {
      line: hasDay ? 'あと何日かは、ここで数える。\n前の日と当日に知らせる。' : '記念日を入れたら数える。\n前の日と当日に知らせる。',
      small: '100日・1000日のキリ番も数えます',
      button: <GlowButton title="通知を受け取る" disabled={asking} onPress={askNotify} />,
      other: <PlainButton title="通知はあとで" disabled={asking} onPress={onNext} />,
    },
    make: {
      line: '推し活は、\nここから全部できる。',
      small: '画像づくり・グッズ・ライブ・祭壇・痛バ',
      button: <GlowButton title="つぎへ" onPress={onNext} />,
    },
    tabs: {
      line: '下のタブで切り替えろ。\nマイホームは、3Dの部屋だ。',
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
      line: 'iPhoneの画面にも出せる。\n毎日、顔が目に入る。',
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
      {/* 幕。太いふちの、まん中だけを窓にする */}
      {hole ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: hole.x - VEIL, top: hole.y - VEIL, width: hole.w + VEIL * 2, height: hole.h + VEIL * 2, borderWidth: VEIL, borderRadius: VEIL + r, borderColor: SHADE }} />
      ) : (
        <View style={[fill, { backgroundColor: SHADE }]} />
      )}
      {hole ? (
        <Glow halo={false} radius={r} style={{ position: 'absolute', left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />
      ) : null}
      <View
        onLayout={(e) => setPanelH(e.nativeEvent.layout.height)}
        style={[
          { position: 'absolute', left: 0, right: 0, paddingHorizontal: 18, gap: 16 },
          step === 'widget' ? { top: top + 10, bottom: insets.bottom + 14, justifyContent: 'center' } : above ? { bottom: raw ? height - y + 26 : insets.bottom + 14 } : { bottom: 0, paddingBottom: insets.bottom + 14, paddingTop: 8 },
        ]}>
        <Bubble still={still} line={body.line} small={body.small} />
        {body.extra}
        {ready ? <Actions onBack={onBack}>{body.button}</Actions> : <ActivityIndicator color="#FFFFFF" style={{ height: 52 }} />}
        {body.other}
      </View>
    </View>
  );
}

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
