import { AppError } from './errors.js';

// Simulated charge. It never reads a card number, expiry or security code.
export async function charge({
  mockResult,
  amountCents,
  reference,
  delayMs = 0,
  cardNumber,
  pan,
  cvv,
  cvc,
} = {}) {
  if (cardNumber != null || pan != null || cvv != null || cvc != null) {
    throw new AppError('VALIDATION', 'Mock payment does not accept card details');
  }
  if (mockResult !== 'approved' && mockResult !== 'declined') {
    throw new AppError('VALIDATION', 'Choose an approved or declined mock card');
  }
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new AppError('VALIDATION', 'amountCents must be a whole number of kobo');
  }
  if (typeof reference !== 'string' || reference.trim() === '') {
    throw new AppError('VALIDATION', 'reference is required');
  }
  const wait = Number.isInteger(delayMs) && delayMs >= 0 ? delayMs : 0;
  await new Promise((resolve) => {
    setTimeout(resolve, wait);
  });
  if (mockResult === 'declined') return { ok: false };
  return { ok: true };
}

export function assertCanPay(booking, { inFlight = false, now = Date.now() } = {}) {
  if (!booking) throw new AppError('NOT_FOUND', 'Booking not found');
  if (booking.status === 'paid') {
    throw new AppError('INVALID_TRANSITION', 'This booking is already paid');
  }
  if (booking.status !== 'pending') {
    throw new AppError('INVALID_TRANSITION', `A ${booking.status} booking cannot be paid`);
  }
  if (inFlight) {
    throw new AppError('PAYMENT_IN_PROGRESS', 'A payment is already being processed');
  }
  const expires = Date.parse(booking.holdExpiresAt);
  if (Number.isNaN(expires) || expires <= now) {
    throw new AppError('HOLD_EXPIRED', 'The seat hold has expired');
  }
}

export function canSubmitPayment({ status, processing, remainingMs }) {
  return status === 'pending' && processing !== true && remainingMs > 0;
}
