import { newId, referenceCode } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { MAX_TICKETS_PER_BOOKING } from '../domain/inventory.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { systemClock } from '../lib/clock.js';

const DEFAULT_HOLD_MS = 15 * 60 * 1000; // 15 minutes

export function createBookingService(
  repo,
  paymentGateway,
  { clock = systemClock, holdMs = DEFAULT_HOLD_MS, seatService = null } = {}
) {
  const cancelling = new Set();

  async function releaseSeatsOnce(tierId, quantity) {
    if (seatService) {
      await seatService.release(tierId, quantity);
    } else {
      await repo.releaseSeats(tierId, quantity);
    }
  }

  return {
    async bookTickets(userId, { tierId, quantity } = {}) {
      if (typeof userId !== 'string' || userId.trim() === '') {
        throw new DomainError('VALIDATION', 'userId is required');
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

      const reserved = seatService
        ? await seatService.reserve(tierId, quantity)
        : await repo.reserveSeats(tierId, quantity);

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
        createdAt: clock.isoNow(),
      };

      return repo.createBooking(booking);
    },

    async listUserBookings(userId) {
      if (typeof repo.listBookingsByUser === 'function') {
        return repo.listBookingsByUser(userId);
      }
      if (typeof repo.listBookings === 'function') {
        const all = await repo.listBookings();
        return all.filter((b) => b.userId === userId);
      }
      return [];
    },

    async getBooking(userId, reference) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'You can only view your own bookings');
      }
      return booking;
    },

    async previewRefund(userId, reference) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found');
      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'You can only preview refunds for your own bookings');
      }
      if (booking.status === 'pending') {
        return { refundCents: 0, percentage: 0 };
      }
      if (booking.status !== 'paid') {
        throw new DomainError('INVALID_TRANSITION', `Cannot refund a ${booking.status} booking`);
      }

      const tier = await repo.getTierById(booking.tierId);
      const event = tier ? await repo.getEventById(tier.eventId) : null;
      if (!event) throw new DomainError('NOT_FOUND', 'Event not found');

      return calculateRefund({
        amountCents: booking.amountCents,
        startsAt: event.startsAt,
        now: clock.nowMs(),
      });
    },

    async payBooking(userId, reference, { decline = false } = {}) {
      const booking = await repo.getBookingByReference(reference);
      if (!booking) {
        throw new DomainError('NOT_FOUND', 'Booking not found');
      }

      if (booking.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'Only the user who created this booking can pay for it');
      }

      if (booking.expired) {
        throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
      }

      if (booking.status === 'pending') {
        const ageMs = clock.nowMs() - new Date(booking.createdAt).getTime();
        if (ageMs >= holdMs) {
          throw new DomainError('BOOKING_EXPIRED', 'This booking hold has expired');
        }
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
      if (cancelling.has(reference)) {
        throw new DomainError('INVALID_TRANSITION', 'Booking cancellation already in progress');
      }
      cancelling.add(reference);

      try {
        const booking = await repo.getBookingByReference(reference);
        if (!booking) {
          throw new DomainError('NOT_FOUND', 'Booking not found');
        }

        if (booking.userId !== userId) {
          throw new DomainError('FORBIDDEN', 'Only the user who created this booking can cancel it');
        }

        // Unpaid pending booking -> cancelled
        if (booking.status === 'pending') {
          assertTransition(booking.status, 'cancelled');
          booking.status = 'cancelled';
          const updated = await repo.updateBooking(booking);
          await releaseSeatsOnce(booking.tierId, booking.quantity);
          return { ...updated, refundCents: 0, percentage: 0 };
        }

        // Paid booking -> refunded (using refund policy)
        if (booking.status === 'paid') {
          const tier = await repo.getTierById(booking.tierId);
          const event = tier ? await repo.getEventById(tier.eventId) : null;
          if (!event) throw new DomainError('NOT_FOUND', 'Event not found');

          const { refundCents, percentage } = calculateRefund({
            amountCents: booking.amountCents,
            startsAt: event.startsAt,
            now: clock.nowMs(),
          });

          assertTransition(booking.status, 'refunded');

          if (refundCents > 0 && typeof paymentGateway?.refund === 'function') {
            await paymentGateway.refund({
              transactionId: booking.transactionId,
              amountCents: refundCents,
              reference: booking.reference,
            });
          }

          booking.status = 'refunded';
          booking.refundCents = refundCents;
          const updated = await repo.updateBooking(booking);
          await releaseSeatsOnce(booking.tierId, booking.quantity);
          return { ...updated, refundCents, percentage };
        }

        // Already cancelled, refunded, or checked_in
        assertTransition(booking.status, 'cancelled');
        return booking;
      } finally {
        cancelling.delete(reference);
      }
    },

    async expirePendingBookings() {
      if (typeof repo.listBookings !== 'function') return 0;
      const all = await repo.listBookings();
      const nowMs = clock.nowMs();
      let expiredCount = 0;

      for (const booking of all) {
        if (booking.status !== 'pending') continue;
        const ageMs = nowMs - new Date(booking.createdAt).getTime();
        if (ageMs >= holdMs) {
          booking.status = 'cancelled';
          booking.expired = true;
          await repo.updateBooking(booking);
          await releaseSeatsOnce(booking.tierId, booking.quantity);
          expiredCount += 1;
        }
      }

      return expiredCount;
    },
  };
}