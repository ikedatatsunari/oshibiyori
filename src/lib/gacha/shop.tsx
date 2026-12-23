// ダイヤの購入（App内課金・消耗型）。
// 付与はアプリ全体で1か所（DiaSync）だけで行い、同じ取引は二重に付与しない。
import { useIAP } from 'expo-iap';
import { useCallback, useEffect, useState } from 'react';

import { formatYMD } from '../dates';
import { purchaseErrorMessage } from '../purchase-errors';
import { useStore } from '../store';

import { DIA_PRODUCTS, grantPurchase, newGachaState } from './engine';

/** 販売中か。false にするとショップは「準備中」表示になり購入できない（12/19 次の審査でショップを開くため true） */
export const DIA_SHOP_ON_SALE = true;

export const DIA_SKUS = DIA_PRODUCTS.map((p) => p.sku);

/**
 * 購入完了を受け取ってダイヤを付与する（ルートに1つだけ、保存データの読み込みが終わってから置く）。
 * 付与を端末に書き終えてから取引を終える。書けなかったら終えないので、次の起動で App Store がもう一度届け、
 * そのとき付け直す（同じ取引IDは二重に付与しない）。
 */
export function DiaSync() {
  const { update, saveNow } = useStore();
  const iap = useIAP({
    onPurchaseSuccess: async (purchase) => {
      if (!DIA_SKUS.includes(purchase.productId)) return;
      const now = new Date();
      update((d) => ({ ...d, gacha: grantPurchase(d.gacha ?? newGachaState(), purchase.productId, formatYMD(now), now.toISOString(), purchase.id) }));
      try {
        await saveNow();
      } catch {
        return;
      }
      await iap.finishTransaction({ purchase, isConsumable: true }).catch(() => {});
    },
  });
  return null;
}

/** ショップ画面用：価格の取得と購入の開始 */
export function useDiaShop() {
  const iap = useIAP({
    onPurchaseSuccess: (purchase) => {
      if (DIA_SKUS.includes(purchase.productId)) setBusy(false);
    },
    onPurchaseError: (e) => {
      setBusy(false);
      const msg = purchaseErrorMessage(e.code, 'dia');
      if (msg) setError(msg);
    },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = useCallback(() => setBusy(false), []);
  /** 'loading' 商品を読み込み中 / 'ok' 読めた / 'failed' 読めなかった */
  const [load, setLoad] = useState<'loading' | 'ok' | 'failed'>('loading');
  const fetchAll = () =>
    iap
      .fetchProducts({ skus: DIA_SKUS, type: 'in-app' })
      .then(() => setLoad('ok'))
      .catch(() => setLoad('failed'));
  useEffect(() => {
    if (DIA_SHOP_ON_SALE && iap.connected) fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iap.connected]);
  /** 読み込みに失敗したとき、もう一度読み込む */
  const retry = () => {
    if (!DIA_SHOP_ON_SALE || !iap.connected) return;
    setLoad('loading');
    fetchAll();
  };
  /** App Store から取れた価格。取れていない商品は undefined（その商品は買えない） */
  const price = (sku: string) => iap.products.find((p) => p.id === sku)?.displayPrice;
  return {
    ready: DIA_SHOP_ON_SALE && iap.connected,
    /** 商品の読み込みが終わったか（終わって価格がない商品は、App Store から取れなかった） */
    loading: DIA_SHOP_ON_SALE && (!iap.connected || load === 'loading'),
    price,
    /** その商品を買えるか（App Store から価格が取れたものだけ） */
    available: (sku: string) => DIA_SHOP_ON_SALE && iap.connected && !!price(sku),
    retry,
    busy,
    error,
    /** 購入中の表示を解く（シートを閉じたとき。保留中の購入は App Store 側で続き、届けば DiaSync が付与する） */
    done,
    buy: (sku: string) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      iap.requestPurchase({ request: { apple: { sku } }, type: 'in-app' }).catch(() => setBusy(false));
    },
  };
}
