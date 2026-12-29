// バックアップから復元するときの、ログインの記録とガチャのデータの合わせ方
import { adoptLoginItems, assignLegacyOwned, grantLogin, newGachaState, restoreGacha, type GachaState } from './gacha/engine.ts';
import { bonusOf, rateDaysOf, restoreLogin } from './login-bonus.ts';
import type { AppData, LoginState } from './types.ts';

type Progress = Pick<AppData, 'login' | 'gacha' | 'homeOshiId' | 'oshis'>;

/** fallbackOshi: 推しが1人もいないときに、推しごとに分ける前の景品を持たせる推し */
export function restoreProgress(device: Progress, backup: Progress, today: string, fallbackOshi: string): { login?: LoginState; gacha: GachaState } {
  // 推しごとに分ける前のデータは、それぞれのホームの推しのものにする
  const own = (d: Progress) => (d.gacha == null ? undefined : assignLegacyOwned(d.gacha, d.homeOshiId ?? d.oshis[0]?.id ?? fallbackOshi));
  const login = restoreLogin(device.login, backup.login);
  // 前の版のログインボーナスでもらったアイテムも、ガチャの持ち物に入れる
  let gacha = adoptLoginItems(restoreGacha(own(device), own(backup)) ?? newGachaState(), login?.owned);
  // 今日の分をこの端末で受け取ったあとに、今日の分がまだのバックアップが土台になったときは、今日の分を足す
  if (login?.last === today && (gacha.loginNotice?.date ?? '') < today) gacha = grantLogin(gacha, today, bonusOf(login.total, rateDaysOf(login)).dia);
  return { login, gacha };
}
