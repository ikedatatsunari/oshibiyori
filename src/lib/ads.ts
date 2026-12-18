// 動画を見てダイヤをもらう（Google AdMob のリワード広告）。
// 個人に合わせない広告だけを出す（トラッキングの許可を求めない）。
import { getAppleStoreEnvironmentAsync } from 'expo-application';
import { AdEventType, RewardedAd, RewardedAdEventType, TestIds } from 'react-native-google-mobile-ads';

export const ADS_ON = true;

const LIVE_UNIT = 'ca-app-pub-5327914661775344/4115658060';

/**
 * AdMob の広告ユニット（推し日和・ダイヤ動画）。
 * 開発中・TestFlight・App Store審査中（sandbox）はGoogleのテスト広告にする。
 * 自分で本物の広告を見たり押したりすると AdMob の規約違反になるため。
 */
let unit: Promise<string> | null = null;
function adUnit(): Promise<string> {
  if (__DEV__) return Promise.resolve(TestIds.REWARDED);
  unit ??= getAppleStoreEnvironmentAsync()
    .then((env) => (env === 'production' ? LIVE_UNIT : TestIds.REWARDED))
    .catch(() => TestIds.REWARDED);
  return unit;
}

/** 動画を最後まで見たら true。読み込めない・途中で閉じたら false */
export async function showRewardedAd(): Promise<boolean> {
  const UNIT = await adUnit();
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
