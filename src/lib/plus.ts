/** 推し日和Plus（定期購読） */

/** 販売中か。false の間は購入画面を「制作中」にし、App Store への問い合わせもしない（2026-12 ユーザー決定: 初回公開は無料、Plusは次のバージョンから） */
export const PLUS_ON_SALE = false;

export const PLUS_MONTHLY = 'jp.oshikinenbi.app.plus.monthly';
export const PLUS_YEARLY = 'jp.oshikinenbi.app.plus.yearly';
export const PLUS_SKUS = [PLUS_MONTHLY, PLUS_YEARLY];

/** 無料で使える上限 */
export const FREE_LIVES = 3;
export const FREE_TRIES = 1;

export type PlusFeature = 'itabag' | 'trade' | 'live' | 'trip';

export const PLUS_FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: '👜', title: '痛バ配置シミュレーター', body: '缶バッジを並べて配置を試し、画像で保存' },
  { icon: '🔁', title: '求・譲画像メーカー', body: 'グッズから交換募集の画像をワンタップで' },
  { icon: '🎤', title: 'ライブ参戦記録', body: 'セトリ・座席・同行者・感想を何公演でも' },
  { icon: '🧳', title: '遠征モード', body: '予定表・持ち物チェック・前日のお知らせ' },
  { icon: '💴', title: '割り勘精算', body: '立て替えを入れるだけで誰がいくら払うか計算' },
];
