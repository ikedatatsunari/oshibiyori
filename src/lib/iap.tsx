import { isEligibleForIntroOfferIOS, useIAP, type Purchase } from 'expo-iap';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { PLUS_SKUS, oshisFromSkus, planChangeMessage, tierOshis, trialLabel } from './plus';
import { purchaseErrorMessage } from './purchase-errors';
import { useStore } from './store';
import type { AppData } from './types';

/** 有効な購読から、加入中のプランの人数を出す（なければ undefined） */
const activeOshis = (list: Purchase[]) => oshisFromSkus(list.map((p) => p.productId));

/** 加入状態を保存する（変わったときだけ） */
const withPlus = (d: AppData, oshis: number | undefined): AppData =>
  d.plusOshis === oshis && d.plus === !!oshis ? d : { ...d, plus: !!oshis, plusOshis: oshis };

/** 起動時に有効な購読を確認する。確認できたときだけ状態を更新（オフラインでは変えない） */
export function PlusSync() {
  const { update } = useStore();
  // 購入の途中でアプリが閉じた・自動更新・プランの変更が届いたときも、ここで受け取って完了させ、加入状態を確かめ直す
  const { connected, getAvailablePurchases, availablePurchases, finishTransaction } = useIAP({
    onPurchaseSuccess: async (purchase) => {
      const n = tierOshis(purchase.productId);
      if (!n) return;
      // 上のプランに変えたときはすぐ反映（下のプランへの変更は、確かめ直しで反映）
      update((d) => ((d.plusOshis ?? 0) >= n ? d : withPlus(d, n)));
      await finishTransaction({ purchase, isConsumable: false }).catch(() => {});
      recheck();
    },
  });
  const asked = useRef(false);
  const [checked, setChecked] = useState(false);
  // 確かめ直した回数（結果が前と同じ配列でも、もう一度反映させるため）
  const [round, setRound] = useState(0);
  const recheck = () =>
    getAvailablePurchases()
      .then(() => {
        setChecked(true);
        setRound((r) => r + 1);
      })
      .catch(() => {});
  useEffect(() => {
    if (connected && !asked.current) {
      asked.current = true;
      recheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);
  // アプリに戻ってきたときも確かめ直す（開いたまま期限が切れた・解約した・プランが変わった場合）
  useEffect(() => {
    if (!connected) return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') recheck();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);
  useEffect(() => {
    if (!checked) return;
    const n = activeOshis(availablePurchases);
    update((d) => withPlus(d, n));
  }, [checked, round, availablePurchases, update]);
  return null;
}

export type PlusPlan = {
  id: string;
  /** 表示用の値段（App Store の表記そのまま） */
  price: string;
  /** このプランで登録できる推しの数 */
  oshis: number;
  title: string;
  /** 無料体験の長さ（例「7日間」）。無料体験がない・対象外なら undefined */
  trial?: string;
};

export function usePlusShop() {
  const { update, data } = useStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // 購入が届いた時点の加入プラン（下げたのか上げたのかで案内を変える）
  const currentRef = useRef<number | undefined>(undefined);
  const currentOshis = data.plus ? data.plusOshis : undefined;
  useEffect(() => {
    currentRef.current = currentOshis;
  }, [currentOshis]);
  const iap = useIAP({
    onPurchaseSuccess: async (purchase) => {
      const n = tierOshis(purchase.productId);
      if (!n) return;
      const current = currentRef.current;
      // 上のプランへはすぐ反映。下のプランへは今の期間が終わるまで今のまま（確かめ直しで切り替わる）
      update((d) => ((d.plusOshis ?? 0) >= n ? d : withPlus(d, n)));
      setMessage(planChangeMessage(n, current));
      setBusy(false);
      await iap.finishTransaction({ purchase, isConsumable: false }).catch(() => {});
    },
    onPurchaseError: (e) => {
      setBusy(false);
      const msg = purchaseErrorMessage(e.code, 'plus');
      if (msg) setMessage(msg);
    },
  });

  useEffect(() => {
    if (iap.connected) iap.fetchProducts({ skus: PLUS_SKUS, type: 'subs' }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);

  useEffect(() => {
    const n = activeOshis(iap.availablePurchases);
    if (n) update((d) => ((d.plusOshis ?? 0) === n ? d : withPlus(d, n)));
  }, [iap.availablePurchases, update]);

  // 無料体験は、はじめて購読する人だけ。対象外の人に「無料で試す」と出さないよう App Store に確かめる
  const group = iap.subscriptions.find((x) => PLUS_SKUS.includes(x.id) && 'subscriptionGroupIdIOS' in x && x.subscriptionGroupIdIOS);
  const groupId = group && 'subscriptionGroupIdIOS' in group ? group.subscriptionGroupIdIOS ?? undefined : undefined;
  const [eligible, setEligible] = useState(false);
  useEffect(() => {
    if (!groupId) return;
    let live = true;
    Promise.resolve(isEligibleForIntroOfferIOS(groupId))
      .then((ok) => live && setEligible(!!ok))
      .catch(() => live && setEligible(false));
    return () => {
      live = false;
    };
  }, [groupId]);

  const plans: PlusPlan[] = PLUS_SKUS.flatMap((id) => {
    const p = iap.subscriptions.find((x) => x.id === id);
    if (!p) return [];
    const offer = p.subscriptionOffers?.find((o) => o.paymentMode === 'free-trial');
    const trial = eligible ? trialLabel(offer) ?? undefined : undefined;
    return [{ id, price: p.displayPrice, oshis: tierOshis(id) ?? 0, title: p.title, trial }];
  });

  return {
    available: iap.connected && plans.length > 0,
    plans,
    busy,
    message,
    buy: (sku: string) => {
      setBusy(true);
      setMessage(null);
      iap.requestPurchase({ request: { apple: { sku } }, type: 'subs' }).catch(() => setBusy(false));
    },
    restore: () => {
      setBusy(true);
      setMessage(null);
      iap
        .restorePurchases()
        .then(() => iap.getAvailablePurchases())
        .then(() => setMessage('購入履歴を確認しました。有効な購読があれば Plus に切り替わります。'))
        .catch(() => setMessage('購入履歴を確認できませんでした。'))
        .finally(() => setBusy(false));
    },
  };
}
