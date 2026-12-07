import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';
import { systemClock } from '../lib/clock.js';

export function createCheckinService(repo, { ticketSecret, clock = systemClock } = {}) {
  return {
    async checkIn({ token, eventId } = {}) {
      const { reference } = verifyTicketToken(token, ticketSecret);

      const booking = await repo.getBookingByReference(reference);
      if (!booking) {
        throw new DomainError('INVALID_TICKET', 'Ticket booking not found');
      }

      if (eventId) {
        const tier = await repo.getTierById(booking.tierId);
        if (!tier || tier.eventId !== eventId) {
          throw new DomainError('WRONG_EVENT', 'This ticket is for a different event');
        }
      }

      if (booking.status === 'checked_in') {
        throw new DomainError(
          'ALREADY_CHECKED_IN',
          `Ticket was already checked in at ${booking.checkedInAt || 'an earlier time'}`
        );
      }

      if (booking.status !== 'paid') {
        throw new DomainError(
          'INVALID_STATE',
          `Cannot check in a booking with status "${booking.status}"`
        );
      }

      const checkedInAt = clock.isoNow();

      // Single atomic compare-and-set UPDATE (prevents simultaneous double check-in)
      const updated = await repo.atomicCheckIn(reference, checkedInAt);
      if (!updated) {
        const latest = await repo.getBookingByReference(reference);
        throw new DomainError(
          'ALREADY_CHECKED_IN',
          `Ticket was already checked in at ${latest?.checkedInAt || 'an earlier time'}`
        );
      }

      return updated;
    },
  };
}