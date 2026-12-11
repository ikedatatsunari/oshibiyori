import * as Notifications from 'expo-notifications';

import { NOTIFY_HOUR } from './config';
import { upcoming, withMilestones, yearsAt } from './dates';
import { todoAlerts } from './todos';
import type { Anniversary, AppData } from './types';

// iOS は予約できる通知が最大64件。余裕を持って60件までにする
const MAX_PENDING = 60;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

function milestone(a: Anniversary, on: Date): string {
  if (!a.repeatYearly || a.noYear) return '';
  const n = yearsAt(a.date, on);
  if (n <= 0) return '';
  return a.kind === 'birthday' ? `（${n}歳）` : `（${n}周年）`;
}

export function buildMessages(data: AppData, today: Date) {
  const names = new Map(data.oshis.map((o) => [o.id, o.name]));
  const out: { at: Date; title: string; body: string; anniversaryId: string; oshiId: string }[] = [];
  for (const item of upcoming(withMilestones(data.anniversaries), today)) {
    if (item.days > 365) continue;
    const a = item.anniversary;
    const name = names.get(a.oshiId) ?? '推し';
    const dayAt = new Date(item.date.getFullYear(), item.date.getMonth(), item.date.getDate(), NOTIFY_HOUR);
    const eveAt = new Date(dayAt.getTime() - 86_400_000);
    const m = milestone(a, item.date);
    // キリ番は「〇〇を推して100日目」と読めるようにする
    const what = a.milestone && a.kind === 'oshi-start' ? `${name}を${a.title}` : `${name}の${a.title}${m}`;
    const lead = a.milestone && a.kind === 'oshi-start' ? ['明日で', '今日で'] : ['明日は', '今日は'];
    if (eveAt > new Date()) {
      out.push({ at: eveAt, title: `${lead[0]}${what}`, body: '前日のうちに画像を準備しておこう', anniversaryId: a.id, oshiId: a.oshiId });
    }
    if (dayAt > new Date()) {
      out.push({ at: dayAt, title: `${lead[1]}${what} 🎉`, body: 'タップしてお祝い画像を作ろう', anniversaryId: a.id, oshiId: a.oshiId });
    }
  }
  // 締切つきのやること：前日と3時間前
  for (const t of data.todos ?? []) {
    for (const al of todoAlerts(t, new Date())) {
      const name = t.oshiId ? names.get(t.oshiId) : undefined;
      out.push({
        at: al.at,
        title: al.kind === 'day' ? `明日締切：${t.title}` : `あと3時間で締切：${t.title}`,
        body: name ? `${name}の推し活、忘れずに！` : '忘れずに！',
        anniversaryId: '',
        oshiId: t.oshiId ?? '',
      });
    }
  }
  return out.sort((x, y) => x.at.getTime() - y.at.getTime()).slice(0, MAX_PENDING);
}

let running: Promise<void> | null = null;

export async function rescheduleNotifications(data: AppData) {
  // 連続保存で予約が重複しないよう直列化
  const prev = running;
  const job = (async () => {
    if (prev) await prev.catch(() => {});
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const m of buildMessages(data, new Date())) {
      await Notifications.scheduleNotificationAsync({
        content: { title: m.title, body: m.body, data: { anniversaryId: m.anniversaryId, oshiId: m.oshiId } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: m.at },
      });
    }
  })();
  running = job;
  return job;
}
