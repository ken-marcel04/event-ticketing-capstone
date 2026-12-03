import { AppError } from './errors.js';

// Same cap as src/domain/inventory.js. The browser cannot import that file,
// because the domain package loads node:crypto.
export const MAX_TICKETS_PER_BOOKING = 10;

export function seatsLeft(tier) {
  return tier.capacity - tier.sold;
}

export function isSoldOut(tier) {
  return seatsLeft(tier) <= 0;
}

export function assertQuantity(quantity, tier) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TICKETS_PER_BOOKING) {
    throw new AppError(
      'VALIDATION',
      `Quantity must be a whole number between 1 and ${MAX_TICKETS_PER_BOOKING}`,
    );
  }
  const left = seatsLeft(tier);
  if (left < quantity) {
    const message = left <= 0
      ? `${tier.name} is sold out`
      : `Only ${left} ticket(s) left in ${tier.name}`;
    throw new AppError('SOLD_OUT', message, { seatsLeft: left });
  }
  return quantity;
}

export function quantityIssue(quantity, tier) {
  try {
    assertQuantity(quantity, tier);
    return null;
  } catch (error) {
    return error;
  }
}

export function bookingTotalCents(priceCents, quantity) {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new AppError('VALIDATION', 'priceCents must be a whole number of kobo');
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new AppError('VALIDATION', 'quantity must be a whole number of at least 1');
  }
  return priceCents * quantity;
}

export function availabilityLabel(summary) {
  const tiers = summary.tiers ?? [];
  if (tiers.length === 0) return 'No tickets on sale';
  if ((summary.seatsLeft ?? 0) <= 0) return 'Sold out';
  if (summary.seatsLeft === 1) return '1 seat left';
  return `${summary.seatsLeft} seats left`;
}
