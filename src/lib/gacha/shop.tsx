// ダイヤの購入（App内課金・消耗型）。
// 付与はアプリ全体で1か所（DiaSync）だけで行い、同じ取引は二重に付与しない。
import { useIAP } from 'expo-iap';
import { useEffect, useState } from 'react';

import { formatYMD } from '../dates';
import { useStore } from '../store';

import { DIA_PRODUCTS, grantPurchase, newGachaState } from './engine';

/** 販売中か。false にするとショップは「準備中」表示になり購入できない（12/19 次の審査でショップを開くため true） */
export const DIA_SHOP_ON_SALE = true;

export const DIA_SKUS = DIA_PRODUCTS.map((p) => p.sku);

/** 購入完了を受け取ってダイヤを付与する（ルートに1つだけ置く） */
export function DiaSync() {
  const { update } = useStore();
  const iap = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (!DIA_SKUS.includes(purchase.productId)) return;
      const now = new Date();
      update((d) => ({ ...d, gacha: grantPurchase(d.gacha ?? newGachaState(), purchase.productId, formatYMD(now), now.toISOString(), purchase.id) }));
      await iap.finishTransaction({ purchase, isConsumable: true }).catch(() => {});
    },
  });
  return null;
}

/** ショップ画面用：価格の取得と購入の開始 */
export function useDiaShop() {
  const iap = useIAP({
    onPurchaseError: (e) => {
      setBusy(false);
      if (String(e.code) === 'user-cancelled') return;
      setError('購入を完了できませんでした。時間をおいてもう一度お試しください。');
    },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (DIA_SHOP_ON_SALE && iap.connected) iap.fetchProducts({ skus: DIA_SKUS, type: 'in-app' }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);
  const price = (sku: string) => iap.products.find((p) => p.id === sku)?.displayPrice;
  return {
    ready: DIA_SHOP_ON_SALE && iap.connected,
    price,
    busy,
    error,
    done: () => setBusy(false),
    buy: (sku: string) => {
      setBusy(true);
      setError(null);
      iap.requestPurchase({ request: { apple: { sku } }, type: 'in-app' }).catch(() => setBusy(false));
    },
  };
}
