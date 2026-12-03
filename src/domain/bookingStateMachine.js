import { DomainError } from './errors.js';

export const BOOKING_STATES = Object.freeze([
  'pending',
  'paid',
  'cancelled',
  'refunded',
  'checked_in',
]);

// Explicit transition table: key = current state, value = allowed next states
export const ALLOWED_TRANSITIONS = Object.freeze({
  pending: Object.freeze(['paid', 'cancelled']),
  paid: Object.freeze(['checked_in', 'refunded', 'cancelled']),
  cancelled: Object.freeze([]),
  refunded: Object.freeze([]),
  checked_in: Object.freeze([]),
});

export function canTransition(fromState, toState) {
  const allowed = ALLOWED_TRANSITIONS[fromState];
  if (!allowed) return false;
  return allowed.includes(toState);
}

export function assertTransition(fromState, toState) {
  if (!canTransition(fromState, toState)) {
    throw new DomainError(
      'INVALID_TRANSITION',
      `Cannot transition booking from "${fromState}" to "${toState}"`
    );
  }
}