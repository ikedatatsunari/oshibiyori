// ログインボーナス（ダイヤだけ。2026-12-26 オーナーの決定）。画面から切り離した計算（node --test で確認）
//
// ・はじめの7日：合計日数で数える。休んでも続きからもらえ、7日で💎1,000（10回開封1回分）
// ・8日目から：1日💎20 × 付与率。付与率は連続ログインで上がり、休むと1日につき1段だけ下がる（はじめには戻らない）
// ・合計日数の節目：1回だけ上乗せ
import { diffDays, formatYMD, parseYMD, toLocalDate } from './dates.ts';
import { guideOpen } from './tutorial.ts';
import type { AppData, LoginState } from './types.ts';

/** 1〜7日目のダイヤ */
export const FIRST_WEEK = [100, 100, 150, 100, 150, 100, 300] as const;

/** 8日目からの、付与率をかける前のダイヤ */
export const LOGIN_BASE = 20;

/** 付与率の段。from: 連続ログインの日数。上限の1日💎40は、推し活パスの毎日分（💎50）より少なくしておく */
export const RATE_TIERS: { from: number; rate: number }[] = [
  { from: 1, rate: 1 },
  { from: 3, rate: 1.25 },
  { from: 7, rate: 1.5 },
  { from: 14, rate: 1.75 },
  { from: 30, rate: 2 },
];

/** 合計ログイン日数の節目に上乗せするダイヤ（前の版の3日目と、7日連続ごとの分は、はじめの7日と付与率にまとめた） */
export const LOGIN_MILESTONES: Record<number, number> = { 10: 300, 30: 500, 50: 500, 100: 1000, 200: 1000, 365: 2000 };

export type LoginBonus = {
  /** もらうダイヤの合計（節目の分も入れて） */
  dia: number;
  /** はじめの7日の何日目か。8日目からは undefined */
  firstWeek?: number;
  /** 付与率の段（RATE_TIERS の番号） */
  tier: number;
  /** 節目の上乗せ */
  milestone: number;
};

export function tierOf(rateDays: number): number {
  return Math.max(0, RATE_TIERS.findLastIndex((t) => rateDays >= t.from));
}

/** その日のボーナス。total: 合計ログイン日数、rateDays: 付与率の日数 */
export function bonusOf(total: number, rateDays: number): LoginBonus {
  const tier = tierOf(rateDays);
  const milestone = LOGIN_MILESTONES[total] ?? 0;
  if (total <= FIRST_WEEK.length) return { dia: FIRST_WEEK[Math.max(1, total) - 1] + milestone, firstWeek: Math.max(1, total), tier, milestone };
  return { dia: Math.round(LOGIN_BASE * RATE_TIERS[tier].rate) + milestone, tier, milestone };
}

const EMPTY_LOGIN: LoginState = { total: 0, streak: 0, owned: [] };

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

/** 付与率の日数。前の版のデータにはないので、連続日数をそのまま使う */
export function rateDaysOf(state: LoginState | undefined): number {
  return count(state?.rateDays ?? state?.streak);
}

/** 今日のログインを記録し、もらえるボーナスを返す。同じ日は何も起きない（null） */
export function recordLogin(state: LoginState | undefined, today: Date): { state: LoginState; bonus: LoginBonus; missed: number } | null {
  const cur = state ?? EMPTY_LOGIN;
  const t = formatYMD(today);
  // 同じ日、または前にもらった日より前の日付（端末の時計を戻したとき）は数えない
  if (cur.last && t <= cur.last) return null;
  const missed = cur.last ? diffDays(toLocalDate(parseYMD(cur.last)), today) - 1 : 0;
  const total = count(cur.total) + 1;
  const streak = cur.last && missed === 0 ? count(cur.streak) + 1 : 1;
  const before = rateDaysOf(cur);
  const rateDays = missed === 0 ? before + 1 : RATE_TIERS[Math.max(0, tierOf(before) - missed)].from;
  return { state: { ...cur, total, streak, rateDays, last: t }, bonus: bonusOf(total, rateDays), missed };
}

/**
 * 受け取り画面を出してよいか。onTabs: いま見えているのが下のタブの画面か。
 * 登録画面などを開いている間は出さず、タブの画面に戻ったときに出す（日付が変わってアプリに戻ったときも同じ）
 */
export function shouldShowLoginBonus(d: Pick<AppData, 'gacha' | 'login' | 'oshis' | 'tutorial' | 'tutorialDone'>, onTabs: boolean): boolean {
  const notice = d.gacha?.loginNotice;
  return onTabs && !guideOpen(d) && d.oshis.length > 0 && !!notice?.unseen && !!d.login && notice.date === d.login.last;
}

/** 明日も開いたときのボーナス */
export function tomorrowBonus(state: LoginState | undefined): LoginBonus {
  return bonusOf(count(state?.total) + 1, rateDaysOf(state) + 1);
}

/** 次の段の付与率と、あと何日か。いちばん上なら null */
export function nextTier(rateDays: number): { rate: number; inDays: number } | null {
  const t = RATE_TIERS[tierOf(rateDays) + 1];
  return t ? { rate: t.rate, inDays: t.from - rateDays } : null;
}

/**
 * 今日を含む7日分の並び（1〜7日目、8〜14日目…）。これからの日は、毎日開いたときの量。
 * 過ぎた日の量は残していないので、はじめの7日のほかは undefined
 */
export function bonusWeek(total: number, rateDays: number): { day: number; state: 'done' | 'today' | 'next'; bonus?: LoginBonus }[] {
  const start = Math.floor((Math.max(1, total) - 1) / 7) * 7 + 1;
  return Array.from({ length: 7 }, (_, i) => {
    const day = start + i;
    const ahead = day - total;
    if (ahead < 0) return { day, state: 'done', bonus: day <= FIRST_WEEK.length ? bonusOf(day, 1) : undefined };
    return { day, state: ahead === 0 ? 'today' : 'next', bonus: bonusOf(day, rateDays + ahead) };
  });
}

/**
 * バックアップを復元するときのログインの記録。合計日数は多いほうを使い（はじめの7日を二度もらえないように）、
 * もらったアイテムはどちらも残す。新しい機種で先に開いていても、続いていれば連続日数をつなぐ
 */
export function restoreLogin(current: LoginState | undefined, backup: LoginState | undefined): LoginState | undefined {
  if (!current?.last || !backup?.last) {
    const only = current?.last ? current : (backup ?? current);
    return only && { ...only, owned: [...new Set([...(current?.owned ?? []), ...(backup?.owned ?? [])])] };
  }
  const [older, newer] = current.last < backup.last ? [current, backup] : [backup, current];
  // 古いほうの最後の日から、新しいほうの最後の日まで
  const gap = diffDays(toLocalDate(parseYMD(older.last!)), toLocalDate(parseYMD(newer.last!)));
  // 新しいほうの連続が、古いほうの最後の日（かその次の日）から切れずに続いている
  const joined = count(newer.streak) >= gap;
  const join = (a: number, b: number) => (joined ? Math.max(b, a + gap) : b);
  return {
    total: Math.max(count(current.total), count(backup.total)),
    streak: join(count(older.streak), count(newer.streak)),
    rateDays: join(rateDaysOf(older), rateDaysOf(newer)),
    last: newer.last,
    owned: [...new Set([...(current.owned ?? []), ...(backup.owned ?? [])])],
  };
}
