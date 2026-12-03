import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertCanPay, canSubmitPayment, charge } from '../../public/js/mockPayment.js';

const pending = {
  reference: 'AB23CD45',
  status: 'pending',
  amountCents: 500000,
  holdExpiresAt: '2099-01-01T00:00:00.000Z',
};

function code(expected) {
  return (error) => {
    assert.equal(error.code, expected);
    return true;
  };
}

describe('mock payment rules', () => {
  it('approves a pending booking and declines when asked', async () => {
    assert.deepEqual(await charge({ ...pending, mockResult: 'approved', delayMs: 0 }), { ok: true });
    assert.deepEqual(await charge({ ...pending, mockResult: 'declined', delayMs: 0 }), { ok: false });
  });

  it('refuses card details', async () => {
    await assert.rejects(
      () => charge({ ...pending, mockResult: 'approved', cardNumber: '4242424242424242' }),
      code('VALIDATION'),
    );
  });

  it('allows one submission while a payment is pending and the hold is open', () => {
    assert.equal(canSubmitPayment({ status: 'pending', processing: false, remainingMs: 1000 }), true);
    assert.equal(canSubmitPayment({ status: 'pending', processing: true, remainingMs: 1000 }), false);
    assert.equal(canSubmitPayment({ status: 'paid', processing: false, remainingMs: 1000 }), false);
    assert.equal(canSubmitPayment({ status: 'pending', processing: false, remainingMs: 0 }), false);
  });

  it('rejects a second charge, a cancelled booking and an expired hold', () => {
    assert.throws(() => assertCanPay({ ...pending, status: 'paid' }), code('INVALID_TRANSITION'));
    assert.throws(() => assertCanPay({ ...pending, status: 'cancelled' }), code('INVALID_TRANSITION'));
    assert.throws(() => assertCanPay(pending, { inFlight: true }), code('PAYMENT_IN_PROGRESS'));
    assert.throws(
      () => assertCanPay({ ...pending, holdExpiresAt: '2000-01-01T00:00:00.000Z' }),
      code('HOLD_EXPIRED'),
    );
    assert.throws(() => assertCanPay(null), code('NOT_FOUND'));
  });
});
