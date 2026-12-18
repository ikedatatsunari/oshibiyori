import { useIAP, type Purchase } from 'expo-iap';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { FREE_TRIES, PLUS_SKUS } from './plus';
import { useStore } from './store';

const active = (list: Purchase[]) => list.some((p) => PLUS_SKUS.includes(p.productId));

/** 起動時に有効な購読を確認する。確認できたときだけ状態を更新（オフラインでは変えない） */
export function PlusSync() {
  const { update } = useStore();
  const { connected, getAvailablePurchases, availablePurchases } = useIAP();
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

export type PlusPlan = { id: string; price: string; title: string };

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

  const plans: PlusPlan[] = PLUS_SKUS.flatMap((id) => {
    const p = iap.subscriptions.find((x) => x.id === id);
    return p ? [{ id, price: p.displayPrice, title: p.title }] : [];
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

/** Plus 機能を使う前の確認。無料お試しが残っていれば消費して true */
export function usePlusGate() {
  const { data, update } = useStore();
  const plus = !!data.plus;
  return {
    plus,
    tryUse: (f: 'itabag' | 'trade'): boolean => {
      if (plus) return true;
      const used = data.plusTries?.[f] ?? 0;
      if (used < FREE_TRIES) {
        update((d) => ({ ...d, plusTries: { ...d.plusTries, [f]: used + 1 } }));
        return true;
      }
      router.push('/plus');
      return false;
    },
  };
}
