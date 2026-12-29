/**
 * 購入の失敗の知らせ方。ファミリー共有の「承認と購入のリクエスト」で保護者の承認を待っているときは
 * 失敗ではないので、もう一度買わないよう承認待ちと伝える（承認されれば購入は届く）。
 */
export function purchaseErrorMessage(code: unknown, what: 'dia' | 'plus'): string | null {
  const c = String(code);
  if (c === 'user-cancelled') return null;
  if (c === 'pending' || c === 'deferred-payment') {
    return what === 'dia' ? '保護者の承認待ちです。承認されるとダイヤが届きます。' : '保護者の承認待ちです。承認されるとPlusが使えるようになります。';
  }
  return '購入を完了できませんでした。時間をおいてもう一度お試しください。';
}
