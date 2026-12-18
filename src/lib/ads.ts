// 動画を見てダイヤをもらう（Google AdMob のリワード広告）。
// 個人に合わせない広告だけを出す（トラッキングの許可を求めない）。
import { AdEventType, RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';

export const ADS_ON = true;

/** AdMob の広告ユニット（推し日和・ダイヤ動画）。開発中はGoogleのテスト用 */
const UNIT = __DEV__ ? TestIds.REWARDED : 'ca-app-pub-5327914661775344/4115658060';

/** 動画を最後まで見たら true。読み込めない・途中で閉じたら false */
export function showRewardedAd(): Promise<boolean> {
  return new Promise((resolve) => {
    let earned = false;
    let done = false;
    const finish = (v: boolean) => {
      if (done) return;
      done = true;
      subs.forEach((u) => u());
      clearTimeout(timer);
      resolve(v);
    };
    const ad = RewardedAd.createForAdRequest(UNIT, { requestNonPersonalizedAdsOnly: true });
    const subs = [
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        clearTimeout(timer);
        ad.show().catch(() => finish(false));
      }),
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        earned = true;
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => finish(earned)),
      ad.addAdEventListener(AdEventType.ERROR, () => finish(false)),
    ];
    // 15秒たっても読み込めなければあきらめる
    const timer = setTimeout(() => finish(false), 15000);
    try {
      ad.load();
    } catch {
      finish(false);
    }
  });
}
