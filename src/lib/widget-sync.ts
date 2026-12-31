import { Dimensions } from 'react-native';

import OshiWidget, { type OshiWidgetProps } from '../widgets/OshiWidget';
import { CHARA } from './chara';
import { lighten, readableTextColor } from './colors';
import { countdownLabel, formatJP, upcoming, withMilestones } from './dates';
import { placeWidgetSkin } from './photos';
import type { AppData, WidgetStyle } from './types';
import { isWidgetSkin, skinArt, skinFileName, widgetSizes, type SkinArt, type WidgetFam, type WidgetSkinId } from './widget-skin';
import { WIDGET_SKIN_IMAGES } from './widget-skin-images';

export const WIDGET_STYLES: { id: WidgetStyle; label: string }[] = [
  { id: 'gradient', label: '推しカラー' },
  { id: 'pastel', label: 'パステル' },
  { id: 'light', label: 'ホワイト' },
  { id: 'dark', label: 'ダーク' },
  { id: 'ryusei', label: '龍青コラボ' },
];

/** 着せ替えに応じた背景色と文字色 */
export function widgetPalette(style: WidgetStyle | undefined, oshiColors: string[]): { colors: string[]; textColor: string } {
  const base = oshiColors.length ? oshiColors : ['#FF6FA5'];
  switch (style) {
    case 'pastel': {
      const c = base.map((x) => lighten(x, 0.6));
      return { colors: c.length >= 2 ? c : [c[0], lighten(base[0], 0.85)], textColor: '#2B2233' };
    }
    case 'light':
      return { colors: ['#FFFFFF', lighten(base[0], 0.88)], textColor: '#2B2233' };
    case 'dark':
      return { colors: ['#1F1B24', '#2E2838'], textColor: '#FFFFFF' };
    case 'ryusei':
      return { colors: CHARA.theme.bg, textColor: CHARA.theme.text };
    default:
      return { colors: base, textColor: readableTextColor(base[0]) };
  }
}

const DAYS_AHEAD = 30;

/** 着せ替えの絵と置き場所（大きさごと） */
export type WidgetSkinArt = Record<WidgetFam, SkinArt>;

/** 指定日時点でウィジェットに出す内容を作る（純粋関数） */
export function widgetPropsFor(data: AppData, on: Date, skin: WidgetSkinArt | null = null): OshiWidgetProps {
  const items = upcoming(withMilestones(data.anniversaries, !!data.countFromZero), on);
  const oshiId = data.widgetOshiId ?? items[0]?.anniversary.oshiId ?? data.oshis[0]?.id;
  const oshi = data.oshis.find((o) => o.id === oshiId);
  if (!oshi) {
    return { empty: true, name: '', colors: ['#FF6FA5', '#C3A6F7'], textColor: '#FFFFFF', photoUri: '', events: [] };
  }
  const events = items
    .filter((x) => x.anniversary.oshiId === oshi.id)
    .slice(0, 2)
    .map((x) => ({ title: x.anniversary.title, countdown: countdownLabel(x.days), dateLabel: formatJP(x.date), days: x.days }));
  const pal = widgetPalette(data.widgetStyle, oshi.colors);
  return {
    empty: false,
    name: oshi.name,
    colors: pal.colors,
    textColor: pal.textColor,
    photoUri: oshi.widgetPhotoUri ?? '',
    events,
    // null を渡すと iPhone で落ちるので、ないときは入れない
    ...(skin ? { skin } : {}),
  };
}

/** 今日から30日分、毎日0時に切り替わるタイムラインを登録する（アプリを開かなくても「あと○日」が進む） */
export function buildTimeline(data: AppData, now: Date, skin: WidgetSkinArt | null = null) {
  const entries: { date: Date; props: OshiWidgetProps }[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    entries.push({ date: i === 0 ? now : day, props: widgetPropsFor(data, day, skin) });
  }
  return entries;
}

/** 着せ替えの絵をウィジェットから読める場所に置き、この iPhone の大きさに合わせる。置けなければ null（色だけのデザインで出す） */
async function readySkin(id: WidgetSkinId): Promise<WidgetSkinArt | null> {
  const { width, height } = Dimensions.get('screen');
  const size = widgetSizes(width, height);
  const art = async (fam: WidgetFam) => {
    const uri = await placeWidgetSkin(skinFileName(id, fam), WIDGET_SKIN_IMAGES[id][fam]);
    return uri && skinArt(id, fam, size[fam], uri);
  };
  const [s, m] = await Promise.all([art('s'), art('m')]);
  return s && m ? { s, m } : null;
}

let latest = 0;

export async function syncWidget(data: AppData) {
  const me = ++latest;
  const skin = isWidgetSkin(data.widgetItem) ? await readySkin(data.widgetItem).catch(() => null) : null;
  // 絵を写している間に新しい内容が来たら、古い内容で上書きしない
  if (me === latest) OshiWidget.updateTimeline(buildTimeline(data, new Date(), skin));
}
