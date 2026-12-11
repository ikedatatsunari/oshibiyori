import OshiWidget, { type OshiWidgetProps } from '../widgets/OshiWidget';
import { readableTextColor } from './colors';
import { countdownLabel, formatJP, upcoming, withMilestones } from './dates';
import type { AppData } from './types';

const DAYS_AHEAD = 30;

/** 指定日時点でウィジェットに出す内容を作る（純粋関数。テスト対象） */
export function widgetPropsFor(data: AppData, on: Date): OshiWidgetProps {
  const items = upcoming(withMilestones(data.anniversaries), on);
  const oshiId = data.widgetOshiId ?? items[0]?.anniversary.oshiId ?? data.oshis[0]?.id;
  const oshi = data.oshis.find((o) => o.id === oshiId);
  if (!oshi) {
    return { empty: true, name: '', colors: ['#FF6FA5', '#C3A6F7'], textColor: '#FFFFFF', photoUri: '', events: [] };
  }
  const events = items
    .filter((x) => x.anniversary.oshiId === oshi.id)
    .slice(0, 2)
    .map((x) => ({ title: x.anniversary.title, countdown: countdownLabel(x.days), dateLabel: formatJP(x.date), days: x.days }));
  const colors = oshi.colors.length ? oshi.colors : ['#FF6FA5'];
  return {
    empty: false,
    name: oshi.name,
    colors,
    textColor: readableTextColor(colors[0]),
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
