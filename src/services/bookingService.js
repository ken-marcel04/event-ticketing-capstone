import { newId, referenceCode } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { MAX_TICKETS_PER_BOOKING } from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';

export function createBookingService(repo, paymentGateway) {
  return {
    async bookTickets(userId, { tierId, quantity } = {}) {
      if (typeof userId !== 'string' || userId.trim() === '') {
        throw new DomainError('VALIDATION', 'x-user-id header is required');
      }

      const tier = await repo.getTierById(tierId);
      if (!tier) {
        throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      }

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TICKETS_PER_BOOKING) {
        throw new DomainError(
          'VALIDATION',
          `quantity must be a whole number between 1 and ${MAX_TICKETS_PER_BOOKING}`
        );
      }

      const reserved = await repo.reserveSeats(tierId, quantity);
      if (!reserved) {
        throw new DomainError('SOLD_OUT', `${tier.name} does not have enough seats left`);
      }

      let reference;
      do {
        reference = referenceCode();
      } while (await repo.getBookingByReference(reference));

      const booking = {
        id: newId(),
        reference,
        userId: userId.trim(),
        tierId: tier.id,
        quantity,
        amountCents: tier.priceCents * quantity,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      return repo.createBooking(booking);
    },

    async payBooking(userId, reference, { decline = false } = {}) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }

      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'Only the user who created this booking can pay for it');
      }

      assertTransition(booking.status, 'paid');

      const chargeResult = await paymentGateway.charge({
        amountCents: booking.amountCents,
        reference: booking.reference,
        decline: Boolean(decline),
      });

      if (!chargeResult.ok) {
        throw new DomainError('PAYMENT_DECLINED', chargeResult.message);
      }

      booking.status = 'paid';
      booking.transactionId = chargeResult.transactionId;
      return repo.updateBooking(booking);
    },

    async cancelBooking(userId, reference) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }

      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'Only the user who created this booking can cancel it');
      }

      if (booking.status === 'paid') {
        throw new DomainError('INVALID_STATE', 'Only unpaid bookings can be cancelled right now');
      }

      assertTransition(booking.status, 'cancelled');

      await repo.releaseSeats(booking.tierId, booking.quantity);

      booking.status = 'cancelled';
      return repo.updateBooking(booking);
      
    },
    async getBooking(userId, reference) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }
      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'You can only view your own bookings');
      }
      return booking;
    },

    async listUserBookings(userId) {
      const list = await repo.listBookingsByUserId(userId);
      const enriched = [];
      for (const b of list) {
        const tier = await repo.getTierById(b.tierId);
        const event = tier ? await repo.getEventById(tier.eventId) : null;
        enriched.push({
          ...b,
          tierName: tier?.name || 'Ticket',
          eventTitle: event?.title || 'Event',
          eventCity: event?.city || '',
          eventStartsAt: event?.startsAt || '',
        });
      }
      return enriched;
    },
  };
}