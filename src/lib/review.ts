import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

const KEY = 'review-asked-at';
const INTERVAL_DAYS = 120;

/**
 * 「良かった」と感じた直後にだけ、App Store の評価をお願いする。
 * iOS 側でも年3回までに制限されるが、こちらでも120日に1回、ログイン3日目以降に絞る。
 */
export async function askReviewAtGoodMoment(loginDays: number) {
  try {
    if (loginDays < 3) return;
    const last = Number((await AsyncStorage.getItem(KEY)) ?? 0);
    if (last && Date.now() - last < INTERVAL_DAYS * 86400000) return;
    if (!(await StoreReview.hasAction())) return;
    await AsyncStorage.setItem(KEY, String(Date.now()));
    // 保存完了の案内などが閉じてから出す
    setTimeout(() => StoreReview.requestReview().catch(() => {}), 1200);
  } catch {
    // 評価のお願いは失敗しても何もしない
  }
}
