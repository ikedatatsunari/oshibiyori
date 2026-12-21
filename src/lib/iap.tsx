import { isEligibleForIntroOfferIOS, useIAP, type Purchase } from 'expo-iap';
import { useEffect, useRef, useState } from 'react';

import { PLUS_SKUS, trialLabel } from './plus';
import { useStore } from './store';

const active = (list: Purchase[]) => list.some((p) => PLUS_SKUS.includes(p.productId));

/** 起動時に有効な購読を確認する。確認できたときだけ状態を更新（オフラインでは変えない） */
export function PlusSync() {
  const { update } = useStore();
  // 購入の途中でアプリが閉じた・自動更新が届いたときも、ここで受け取って完了させる
  const { connected, getAvailablePurchases, availablePurchases, finishTransaction } = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (!PLUS_SKUS.includes(purchase.productId)) return;
      update((d) => (d.plus ? d : { ...d, plus: true }));
      await finishTransaction({ purchase, isConsumable: false }).catch(() => {});
    },
  });
  const asked = useRef(false);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (connected && !asked.current) {
      asked.current = true;
      getAvailablePurchases()
        .then(() => setChecked(true))
        .catch(() => {});
    }
  }, [connected, getAvailablePurchases]);
  useEffect(() => {
    if (!checked) return;
    const on = active(availablePurchases);
    update((d) => (d.plus === on ? d : { ...d, plus: on }));
  }, [checked, availablePurchases, update]);
  return null;
}

export type PlusPlan = {
  id: string;
  /** 表示用の値段（App Store の表記そのまま） */
  price: string;
  /** 値段の数値（円で比べる用。取れないときは undefined） */
  amount?: number;
  currency?: string;
  title: string;
  /** 無料体験の長さ（例「7日間」）。無料体験がない・対象外なら undefined */
  trial?: string;
};

export function usePlusShop() {
  const { update } = useStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const iap = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (!PLUS_SKUS.includes(purchase.productId)) return;
      update((d) => ({ ...d, plus: true }));
      setMessage('Plus が使えるようになりました。ありがとうございます！');
      setBusy(false);
      await iap.finishTransaction({ purchase, isConsumable: false }).catch(() => {});
    },
    onPurchaseError: (e) => {
      setBusy(false);
      if (String(e.code) === 'user-cancelled') return;
      setMessage('購入を完了できませんでした。時間をおいてもう一度お試しください。');
    },
  });

  useEffect(() => {
    if (iap.connected) iap.fetchProducts({ skus: PLUS_SKUS, type: 'subs' }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);

  useEffect(() => {
    if (active(iap.availablePurchases)) update((d) => (d.plus ? d : { ...d, plus: true }));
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
    const amount = typeof p.price === 'number' ? p.price : undefined;
    return [{ id, price: p.displayPrice, amount, currency: p.currency, title: p.title, trial }];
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
