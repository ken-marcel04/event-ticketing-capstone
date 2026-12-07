import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createFakeClock } from '../src/lib/clock.js';
import { calculateRefund } from '../src/domain/refundPolicy.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createSeatService } from '../src/services/seatService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { runMaintenance } from '../src/jobs/maintenance.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe('Build 8: Refund Policy (S09)', () => {
  const startsAt = '2026-12-20T12:00:00Z';
  const startMs = new Date(startsAt).getTime();

  it('refunds 100% at exactly 7 days before start', () => {
    const res = calculateRefund({ amountCents: 10000, startsAt, now: startMs - 7 * DAY });
    assert.deepEqual(res, { refundCents: 10000, percentage: 100 });
  });

  it('refunds 50% at 6 days 23 hours before start and floors odd cents', () => {
    const res = calculateRefund({
      amountCents: 1001,
      startsAt,
      now: startMs - (6 * DAY + 23 * HOUR),
    });
    assert.deepEqual(res, { refundCents: 500, percentage: 50 });
  });

  it('refunds 50% at exactly 2 days before start', () => {
    const res = calculateRefund({ amountCents: 10000, startsAt, now: startMs - 2 * DAY });
    assert.deepEqual(res, { refundCents: 5000, percentage: 50 });
  });

  it('refunds 0% at 1 day 23 hours before start', () => {
    const res = calculateRefund({
      amountCents: 10000,
      startsAt,
      now: startMs - (1 * DAY + 23 * HOUR),
    });
    assert.deepEqual(res, { refundCents: 0, percentage: 0 });
  });

  it('throws EVENT_STARTED once the event has started', () => {
    assert.throws(
      () => calculateRefund({ amountCents: 10000, startsAt, now: startMs }),
      (err) => err.code === 'EVENT_STARTED'
    );
  });
});

describe('Build 8: Paid cancel, double-cancel, expiry & waitlist (S09–S12)', () => {
  function setup(initialTime = '2026-12-01T12:00:00Z') {
    const clock = createFakeClock(initialTime);
    const repo = createMemoryRepository();
    const gateway = createMockPaymentGateway();
    const eventService = createEventService(repo);
    const seatService = createSeatService(repo);
    const waitlistService = createWaitlistService(repo, { clock, offerMs: 15 * 60 * 1000 });
    seatService.setWaitlistHandler((tierId, qty) => waitlistService.offerFreedSeats(tierId, qty));

    const bookingService = createBookingService(repo, gateway, {
      clock,
      holdMs: 15 * 60 * 1000,
      seatService,
    });

    return { clock, repo, eventService, seatService, waitlistService, bookingService };
  }

  it('refunds a paid booking by policy and never releases seats twice on double cancel', async () => {
    const { repo, eventService, bookingService } = setup('2026-12-10T12:00:00Z');
    const ev = await eventService.createEvent('org-1', {
      title: 'Abuja Gala',
      city: 'Abuja',
      venue: 'ICC',
      startsAt: '2026-12-20T12:00:00Z', // 10 days away -> 100%
    });
    const tier = await eventService.addTier(ev.id, { name: 'VIP', priceCents: 500000, capacity: 2 });
    await eventService.publishEvent(ev.id);

    const b = await bookingService.bookTickets('user-1', { tierId: tier.id, quantity: 2 });
    await bookingService.payBooking('user-1', b.reference);

    const cancelled = await bookingService.cancelBooking('user-1', b.reference);
    assert.equal(cancelled.status, 'refunded');
    assert.equal(cancelled.refundCents, 1000000);
    assert.equal((await repo.getTierById(tier.id)).sold, 0);

    // Cancelling a second time must be rejected and not change sold count
    await assert.rejects(
      () => bookingService.cancelBooking('user-1', b.reference),
      (err) => err.code === 'INVALID_TRANSITION'
    );
    assert.equal((await repo.getTierById(tier.id)).sold, 0);
  });

  it('expires unpaid holds, rejects paying expired bookings with BOOKING_EXPIRED, and leaves paid bookings alone', async () => {
    const { clock, repo, eventService, bookingService, waitlistService } = setup('2026-12-01T12:00:00Z');
    const ev = await eventService.createEvent('org-1', {
      title: 'Lagos Summit',
      city: 'Lagos',
      venue: 'Eko Hotel',
      startsAt: '2026-12-20T12:00:00Z',
    });
    const tier = await eventService.addTier(ev.id, { name: 'Standard', priceCents: 200000, capacity: 2 });
    await eventService.publishEvent(ev.id);

    const unpaid = await bookingService.bookTickets('user-1', { tierId: tier.id, quantity: 1 });
    const paid = await bookingService.bookTickets('user-2', { tierId: tier.id, quantity: 1 });
    await bookingService.payBooking('user-2', paid.reference);

    // Advance past 15-minute hold
    clock.advanceMs(16 * 60 * 1000);

    await runMaintenance({ bookingService, waitlistService });

    assert.equal((await repo.getBookingByReference(unpaid.reference)).status, 'cancelled');
    assert.equal((await repo.getBookingByReference(paid.reference)).status, 'paid');
    assert.equal((await repo.getTierById(tier.id)).sold, 1);

    await assert.rejects(
      () => bookingService.payBooking('user-1', unpaid.reference),
      (err) => err.code === 'BOOKING_EXPIRED'
    );
  });

  it('enforces waitlist rules, FIFO order, offer expiry, and passing to the next person', async () => {
    const { clock, repo, eventService, bookingService, waitlistService } = setup('2026-12-01T12:00:00Z');
    const ev = await eventService.createEvent('org-1', {
      title: 'Sold Out Show',
      city: 'Abuja',
      venue: 'Arena',
      startsAt: '2026-12-20T12:00:00Z',
    });
    const tier = await eventService.addTier(ev.id, { name: 'Front Row', priceCents: 300000, capacity: 1 });
    await eventService.publishEvent(ev.id);

    // Cannot join waitlist while seats remain
    await assert.rejects(
      () => waitlistService.joinWaitlist('user-A', { tierId: tier.id }),
      (err) => err.code === 'NOT_SOLD_OUT'
    );

    // Sell out the tier
    const holder = await bookingService.bookTickets('holder-1', { tierId: tier.id, quantity: 1 });

    // A, B, C join in order
    const entryA = await waitlistService.joinWaitlist('user-A', { tierId: tier.id });
    const entryB = await waitlistService.joinWaitlist('user-B', { tierId: tier.id });
    await waitlistService.joinWaitlist('user-C', { tierId: tier.id });

    // Duplicate join rejected
    await assert.rejects(
      () => waitlistService.joinWaitlist('user-A', { tierId: tier.id }),
      (err) => err.code === 'ALREADY_ON_WAITLIST'
    );

    // Holder cancels -> seat freed and immediately offered & held for A
    await bookingService.cancelBooking('holder-1', holder.reference);
    assert.equal((await repo.getTierById(tier.id)).sold, 1); // held for A
    assert.equal(waitlistService.listUserEntries('user-A')[0].status, 'offered');
    assert.equal(waitlistService.listUserEntries('user-B')[0].status, 'waiting');

    // Offer expires -> passes to B
    clock.advanceMs(16 * 60 * 1000);
    await runMaintenance({ bookingService, waitlistService });

    assert.equal(waitlistService.listUserEntries('user-A')[0].status, 'expired');
    assert.equal(waitlistService.listUserEntries('user-B')[0].status, 'offered');

    // A cannot accept expired offer
    await assert.rejects(
      () => waitlistService.acceptOffer('user-A', entryA.id),
      (err) => err.code === 'OFFER_EXPIRED'
    );

    // B accepts and gets a pending booking
    const bBooking = await waitlistService.acceptOffer('user-B', entryB.id);
    assert.equal(bBooking.status, 'pending');
    assert.equal(bBooking.userId, 'user-B');
  });
});