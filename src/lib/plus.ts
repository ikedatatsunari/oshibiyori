/** 推し日和Plus（定期購読） */

/** 販売中か。false の間は購入画面を「制作中」にし、App Store への問い合わせもしない（2026-12-21 ユーザー決定: 1.1.0 から販売する） */
export const PLUS_ON_SALE = true;

/**
 * Plus のプラン（2026-12-21 ユーザー決定: 月額の3段階。無制限のプランは作らない。
 * 2026-12-29 ユーザー決定: 推しの人数を 5・10・20 人に）
 * 同じサブスクリプショングループに入れ、上のプランへの変更・下のプランへの変更は App Store が処理する。
 * 値段は App Store Connect で付ける（仮: 5人 月160円、10人 月300円、20人 月480円。段の順に前の値段のまま）。画面には App Store の値段をそのまま出す。
 * 商品IDは人数どおり（oshi5 は新しく作る。oshi10・oshi20 は前の一覧と同じIDで、人数と値段だけが変わる。oshi30 は使わない）
 */
export const PLUS_TIERS = [
  { sku: 'jp.oshikinenbi.app.plus.oshi5', oshis: 5, yen: 160 },
  { sku: 'jp.oshikinenbi.app.plus.oshi10', oshis: 10, yen: 300 },
  { sku: 'jp.oshikinenbi.app.plus.oshi20', oshis: 20, yen: 480 },
] as const;
export const PLUS_SKUS: string[] = PLUS_TIERS.map((t) => t.sku);
/** いちばん上のプランの人数 */
export const PLUS_MAX_OSHIS = Math.max(...PLUS_TIERS.map((t) => t.oshis));

/** そのプランで登録できる推しの数（Plus の商品でなければ undefined） */
export function tierOshis(sku: string): number | undefined {
  return PLUS_TIERS.find((t) => t.sku === sku)?.oshis;
}

/** 有効な購読の商品IDから、使えるいちばん大きいプランの人数を出す（なければ undefined） */
export function oshisFromSkus(skus: readonly string[]): number | undefined {
  const n = skus.map(tierOshis).filter((x): x is number => typeof x === 'number');
  return n.length ? Math.max(...n) : undefined;
}

/**
 * 購入（プランの変更）が届いたときの案内。
 * 上のプランへはすぐ切り替わるが、下のプランへは今の期間が終わってから切り替わる（App Store の決まり）
 */
export function planChangeMessage(newOshis: number, currentOshis?: number | null): string {
  if (currentOshis && newOshis < currentOshis) {
    return `次の更新日から推し${newOshis}人のプランに変わります。それまでは今のプラン（推し${currentOshis}人まで）のまま使えます。`;
  }
  if (currentOshis && newOshis === currentOshis) return `推し${newOshis}人のプランをご利用中です。`;
  // グッズの上限は、無料版から Plus に入ったときに上がる（プランを上げたときは、もう上がっている）
  return currentOshis
    ? `推しを${newOshis}人まで登録できるようになりました。ありがとうございます！`
    : `推しを${newOshis}人まで、グッズを${PLUS_GOODS}個まで登録できるようになりました。ありがとうございます！`;
}

/** いま登録できる推しの上限（無料は FREE_OSHIS、Plus はプランの人数） */
export function oshiLimit(plusOshis?: number | null): number {
  return plusOshis && plusOshis > FREE_OSHIS ? plusOshis : FREE_OSHIS;
}

/**
 * Plus 向けに作った遠征モード・割り勘精算を出すか。
 * 2026-12-21 ユーザー決定: 遠征・割り勘は今回は出さない
 */
export const PLUS_EXTRAS = false;
/** 無料で登録できる推しの数（同梱のサンプル推しは数えない）。Plus はプランの人数まで */
export const FREE_OSHIS = 2;
/** 無料で登録できるグッズの数（2026-12-26 ユーザー決定）。数え方は lib/goods.ts */
export const FREE_GOODS = 10;
/** Plus で登録できるグッズの数（2026-12-29 ユーザー決定: 有料なら50個まで。どのプランでも同じ） */
export const PLUS_GOODS = 50;

/** Plus の特典（2026-12-21 ユーザー決定: 推しの登録数、2026-12-26・12-29 ユーザー決定: グッズは50個まで） */
export const PLUS_FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: '💞', title: '推しの登録数を増やす', body: `無料版は${FREE_OSHIS}人まで。Plus なら${PLUS_TIERS.map((t) => `${t.oshis}人`).join('・')}の3つのプランから選べます` },
  { icon: '🛍️', title: `グッズを${PLUS_GOODS}個まで登録`, body: `無料版は${FREE_GOODS}個まで。Plus ならどのプランでも${PLUS_GOODS}個まで登録できます` },
];

/** プランの人数を「5人・10人・20人」の形で（画面の文で使う） */
export const PLUS_TIER_LABEL = PLUS_TIERS.map((t) => `${t.oshis}人`).join('・');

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
