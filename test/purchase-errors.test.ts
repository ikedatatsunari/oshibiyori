import { test } from 'node:test';
import assert from 'node:assert/strict';

import { purchaseErrorMessage } from '../src/lib/purchase-errors.ts';

test('purchaseErrorMessage: Ask to Buy waiting is shown as waiting for approval, not as a failure', () => {
  assert.equal(purchaseErrorMessage('deferred-payment', 'dia'), '保護者の承認待ちです。承認されるとダイヤが届きます。');
  assert.equal(purchaseErrorMessage('pending', 'dia'), '保護者の承認待ちです。承認されるとダイヤが届きます。');
  assert.match(purchaseErrorMessage('pending', 'plus')!, /承認待ち/);
  assert.equal(purchaseErrorMessage('user-cancelled', 'dia'), null);
  assert.match(purchaseErrorMessage('network-error', 'dia')!, /購入を完了できませんでした/);
});
