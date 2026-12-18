// 広告を見てダイヤをもらう（リワード広告）。
// 広告SDK（Google AdMob）はユーザーのAdMobアカウントとアプリIDが用意できてから入れる。
// それまでは ADS_ON=false で「準備中」と表示し、広告もダイヤも出さない。

export const ADS_ON = false;

/** リワード広告を最後まで見たら true */
export async function showRewardedAd(): Promise<boolean> {
  if (!ADS_ON) return false;
  return false;
}
