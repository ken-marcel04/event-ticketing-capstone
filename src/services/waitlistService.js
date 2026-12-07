import { newId, referenceCode } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';

const DEFAULT_OFFER_MS = 15 * 60 * 1000; // 15 minutes

export function createWaitlistService(
  repo,
  { clock = systemClock, offerMs = DEFAULT_OFFER_MS } = {}
) {
  // In-memory FIFO queue entries:
  // { id, tierId, userId, status: 'waiting'|'offered'|'accepted'|'expired', createdAt, offerExpiresAt }
  const entries = [];

  async function offerNextForTier(tierId) {
    const next = entries.find((e) => e.tierId === tierId && e.status === 'waiting');
    if (!next) return null;

    const held = await repo.reserveSeats(tierId, 1);
    if (!held) return null;

    next.status = 'offered';
    next.offerExpiresAt = new Date(clock.nowMs() + offerMs).toISOString();
    return { ...next };
  }

  return {
    async joinWaitlist(userId, { tierId } = {}) {
      if (!userId) throw new DomainError('UNAUTHENTICATED', 'Authentication required');

      const tier = await repo.getTierById(tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');

      const seatsLeft = tier.capacity - tier.sold;
      if (seatsLeft > 0) {
        throw new DomainError('NOT_SOLD_OUT', 'This tier still has seats available');
      }

      const existing = entries.find(
        (e) =>
          e.tierId === tierId &&
          e.userId === userId &&
          (e.status === 'waiting' || e.status === 'offered')
      );
      if (existing) {
        throw new DomainError('ALREADY_ON_WAITLIST', 'You are already on the waitlist for this tier');
      }

      const entry = {
        id: newId(),
        tierId,
        userId,
        status: 'waiting',
        createdAt: clock.isoNow(),
        offerExpiresAt: null,
      };
      entries.push(entry);
      return { ...entry };
    },

    async offerFreedSeats(tierId, quantity) {
      const offered = [];
      for (let i = 0; i < quantity; i += 1) {
        const result = await offerNextForTier(tierId);
        if (!result) break;
        offered.push(result);
      }
      return offered;
    },

    async expireOffers() {
      const nowMs = clock.nowMs();
      let expiredCount = 0;

      for (const entry of entries) {
        if (entry.status === 'offered' && new Date(entry.offerExpiresAt).getTime() <= nowMs) {
          entry.status = 'expired';
          expiredCount += 1;
          await repo.releaseSeats(entry.tierId, 1);
          await offerNextForTier(entry.tierId);
        }
      }

      return expiredCount;
    },

    async acceptOffer(userId, entryId) {
      const entry = entries.find((e) => e.id === entryId);
      if (!entry) throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
      if (entry.userId !== userId) {
        throw new DomainError('FORBIDDEN', 'You can only accept your own waitlist offer');
      }

      const nowMs = clock.nowMs();
      if (
        entry.status === 'expired' ||
        (entry.status === 'offered' && new Date(entry.offerExpiresAt).getTime() <= nowMs)
      ) {
        if (entry.status === 'offered') {
          entry.status = 'expired';
          await repo.releaseSeats(entry.tierId, 1);
          await offerNextForTier(entry.tierId);
        }
        throw new DomainError('OFFER_EXPIRED', 'This waitlist offer has expired');
      }

      if (entry.status !== 'offered') {
        throw new DomainError('INVALID_STATE', 'This waitlist entry does not have an active offer');
      }

      const tier = await repo.getTierById(entry.tierId);
      if (!tier) throw new DomainError('NOT_FOUND', 'Ticket tier not found');

      entry.status = 'accepted';

      // Seat is already held by the offer, so create the pending booking directly
      let reference;
      do {
        reference = referenceCode();
      } while (await repo.getBookingByReference(reference));

      const booking = {
        id: newId(),
        reference,
        userId,
        tierId: tier.id,
        quantity: 1,
        amountCents: tier.priceCents,
        status: 'pending',
        createdAt: clock.isoNow(),
      };

      return repo.createBooking(booking);
    },

    listUserEntries(userId) {
      return entries.filter((e) => e.userId === userId).map((e) => ({ ...e }));
    },

    listTierEntries(tierId) {
      return entries.filter((e) => e.tierId === tierId).map((e) => ({ ...e }));
    },
  };
}