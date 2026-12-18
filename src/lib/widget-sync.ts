import OshiWidget, { type OshiWidgetProps } from '../widgets/OshiWidget';
import { CHARA } from './chara';
import { lighten, readableTextColor } from './colors';
import { countdownLabel, formatJP, upcoming, withMilestones } from './dates';
import type { AppData, WidgetStyle } from './types';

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

/** 指定日時点でウィジェットに出す内容を作る（純粋関数。テスト対象） */
export function widgetPropsFor(data: AppData, on: Date): OshiWidgetProps {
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
  };
}

/** 今日から30日分、毎日0時に切り替わるタイムラインを登録する（アプリを開かなくても「あと○日」が進む） */
export function buildTimeline(data: AppData, now: Date) {
  const entries: { date: Date; props: OshiWidgetProps }[] = [];
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    entries.push({ date: i === 0 ? now : day, props: widgetPropsFor(data, day) });
  }
  return entries;
}

export function syncWidget(data: AppData) {
  OshiWidget.updateTimeline(buildTimeline(data, new Date()));
}
