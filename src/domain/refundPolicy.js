import { DomainError } from './errors.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new DomainError('VALIDATION', 'amountCents must be a non-negative integer');
  }

  const startMs = typeof startsAt === 'number' ? startsAt : new Date(startsAt).getTime();
  const nowMs =
    now === undefined
      ? Date.now()
      : typeof now === 'number'
        ? now
        : new Date(now).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(nowMs)) {
    throw new DomainError('VALIDATION', 'Invalid startsAt or now timestamp');
  }

  const diffMs = startMs - nowMs;
  if (diffMs <= 0) {
    throw new DomainError('EVENT_STARTED', 'Cannot cancel or refund after the event has started');
  }

  if (diffMs >= 7 * DAY_MS) {
    return { refundCents: amountCents, percentage: 100 };
  }

  if (diffMs >= 2 * DAY_MS) {
    return { refundCents: Math.floor(amountCents * 0.5), percentage: 50 };
  }

  return { refundCents: 0, percentage: 0 };
}