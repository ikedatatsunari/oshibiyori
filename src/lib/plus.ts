/** 推し日和Plus（定期購読） */

/** 販売中か。false の間は購入画面を「制作中」にし、App Store への問い合わせもしない（2026-12-21 ユーザー決定: 1.1.0 から販売する） */
export const PLUS_ON_SALE = true;

export const PLUS_MONTHLY = 'jp.oshikinenbi.app.plus.monthly';
export const PLUS_YEARLY = 'jp.oshikinenbi.app.plus.yearly';
export const PLUS_SKUS = [PLUS_MONTHLY, PLUS_YEARLY];

/**
 * Plus 向けに作った遠征モード・割り勘精算を出すか。
 * 2026-12-21 ユーザー決定: Plus は最初は推しの登録上限の解除だけ。ほかの機能は付けない（遠征・割り勘は今回は出さない）
 */
export const PLUS_EXTRAS = false;
/** 無料で登録できる推しの数（同梱のサンプル推しは数えない）。Plus は無制限 */
export const FREE_OSHIS = 2;

/** Plus の特典（2026-12-21 ユーザー決定: 最初は推しの登録上限の解除だけ） */
export const PLUS_FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: '💞', title: '推しを無制限に登録', body: `無料版は${FREE_OSHIS}人まで。Plus なら何人でも登録できます` },
];

/** 無料体験の長さ（App Store の「お試しオファー」から作る）。無料体験でなければ null */
export function trialLabel(offer?: { paymentMode?: string | null; period?: { unit: string; value: number } | null; periodCount?: number | null } | null): string | null {
  if (!offer || offer.paymentMode !== 'free-trial' || !offer.period) return null;
  const n = Math.max(1, offer.period.value) * Math.max(1, offer.periodCount ?? 1);
  switch (offer.period.unit) {
    case 'day':
      return `${n}日間`;
    case 'week':
      return `${n * 7}日間`;
    case 'month':
      return `${n}か月間`;
    case 'year':
      return `${n}年間`;
    default:
      return null;
  }
}

/** 年額プランの「月あたり」と「何か月分おトク」。円で値段が取れたときだけ（取れなければ null） */
export function yearlyDeal(monthly?: number | null, yearly?: number | null): { perMonth: number; savedMonths: number } | null {
  if (!yearly || yearly <= 0) return null;
  const perMonth = Math.floor(yearly / 12);
  const savedMonths = monthly && monthly > 0 ? Math.floor((monthly * 12 - yearly) / monthly) : 0;
  return { perMonth, savedMonths: Math.max(0, savedMonths) };
}
