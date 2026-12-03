import { newId } from '../domain/ids.js';

// Mock payment gateway: never accepts or stores card numbers.
// Pass { decline: true } (or outcome: 'decline') to simulate a declined card.
export function createMockPaymentGateway() {
  return {
    async charge({ amountCents, reference, decline = false }) {
      if (decline) {
        return {
          ok: false,
          code: 'PAYMENT_DECLINED',
          message: 'Payment was declined by the mock gateway',
        };
      }

      return {
        ok: true,
        transactionId: `tx_${newId()}`,
        amountCents,
        reference,
      };
    },
  };
}