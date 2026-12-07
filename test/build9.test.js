import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createFakeClock } from '../src/lib/clock.js';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createCheckinService } from '../src/services/checkinService.js';
import { createApp } from '../src/http/app.js';
import { registerApiRoutes } from '../src/http/routes.js';
import { signToken } from '../src/lib/token.js';

const TICKET_SECRET = 'test-ticket-secret-at-least-16-chars';
const AUTH_SECRET = 'test-auth-secret-at-least-16-chars';

describe('Build 9: QR Ticket Signing & Check-in (S14, S15)', () => {
  function setup() {
    const clock = createFakeClock('2026-12-20T10:00:00Z');
    const repo = createMemoryRepository();
    const gateway = createMockPaymentGateway();
    const eventService = createEventService(repo);
    const bookingService = createBookingService(repo, gateway, { clock });
    const checkinService = createCheckinService(repo, { ticketSecret: TICKET_SECRET, clock });
    return { clock, repo, eventService, bookingService, checkinService };
  }

  it('signs and verifies a ticket token without personal data, and rejects forged tokens', () => {
    const token = signTicketToken({ reference: 'ABC12345', iat: 1700000000 }, TICKET_SECRET);
    const decoded = verifyTicketToken(token, TICKET_SECRET);
    assert.deepEqual(decoded, { reference: 'ABC12345', iat: 1700000000 });

    // Tamper with payload
    const [payload, sig] = token.split('.');
    const forged = `${payload}x.${sig}`;
    assert.throws(
      () => verifyTicketToken(forged, TICKET_SECRET),
      (err) => err.code === 'INVALID_TICKET'
    );

    // Made-up token
    assert.throws(
      () => verifyTicketToken('not-a-valid-token', TICKET_SECRET),
      (err) => err.code === 'INVALID_TICKET'
    );
  });

  it('checks in a paid booking once, rejects duplicate scans with first-used time, and rejects cancelled bookings', async () => {
    const { eventService, bookingService, checkinService } = setup();
    const ev = await eventService.createEvent('org-1', {
      title: 'Abuja Concert',
      city: 'Abuja',
      venue: 'ICC',
      startsAt: '2026-12-25T18:00:00Z',
    });
    const tier = await eventService.addTier(ev.id, { name: 'VIP', priceCents: 500000, capacity: 5 });
    await eventService.publishEvent(ev.id);

    // Paid booking
    const paid = await bookingService.bookTickets('att-1', { tierId: tier.id, quantity: 1 });
    await bookingService.payBooking('att-1', paid.reference);
    const paidToken = signTicketToken({ reference: paid.reference }, TICKET_SECRET);

    // Wrong event rejected
    await assert.rejects(
      () => checkinService.checkIn({ token: paidToken, eventId: 'other-event-id' }),
      (err) => err.code === 'WRONG_EVENT'
    );

    // First scan succeeds
    const checked = await checkinService.checkIn({ token: paidToken, eventId: ev.id });
    assert.equal(checked.status, 'checked_in');
    assert.equal(checked.checkedInAt, '2026-12-20T10:00:00.000Z');

    // Duplicate scan rejected with timestamp
    await assert.rejects(
      () => checkinService.checkIn({ token: paidToken, eventId: ev.id }),
      (err) => err.code === 'ALREADY_CHECKED_IN' && err.message.includes('2026-12-20T10:00:00.000Z')
    );

    // Cancelled booking rejected
    const cancelled = await bookingService.bookTickets('att-2', { tierId: tier.id, quantity: 1 });
    await bookingService.cancelBooking('att-2', cancelled.reference);
    const cancelledToken = signTicketToken({ reference: cancelled.reference }, TICKET_SECRET);

    await assert.rejects(
      () => checkinService.checkIn({ token: cancelledToken, eventId: ev.id }),
      (err) => err.code === 'INVALID_STATE'
    );
  });

  it('admits exactly one scan when two staff scan the same ticket simultaneously', async () => {
    const { eventService, bookingService, checkinService } = setup();
    const ev = await eventService.createEvent('org-1', {
      title: 'Race Test',
      city: 'Lagos',
      venue: 'Arena',
      startsAt: '2026-12-25T18:00:00Z',
    });
    const tier = await eventService.addTier(ev.id, { name: 'GA', priceCents: 100000, capacity: 2 });
    await eventService.publishEvent(ev.id);

    const b = await bookingService.bookTickets('att-1', { tierId: tier.id, quantity: 1 });
    await bookingService.payBooking('att-1', b.reference);
    const token = signTicketToken({ reference: b.reference }, TICKET_SECRET);

    const results = await Promise.allSettled([
      checkinService.checkIn({ token, eventId: ev.id }),
      checkinService.checkIn({ token, eventId: ev.id }),
    ]);

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');

    assert.equal(succeeded.length, 1);
    assert.equal(failed.length, 1);
    assert.equal(failed[0].reason.code, 'ALREADY_CHECKED_IN');
  });

  it('rejects check-in from an attendee account with FORBIDDEN (403)', async () => {
    const { eventService, bookingService, checkinService } = setup();
    const server = createApp({
      registerRoutes(router) {
        registerApiRoutes(router, {
          eventService,
          bookingService,
          checkinService,
          tokenSecret: AUTH_SECRET,
          ticketSecret: TICKET_SECRET,
        });
      },
    });

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();

    try {
      const attendeeToken = signToken(
        { sub: 'att-1', role: 'attendee', email: 'a@example.com' },
        AUTH_SECRET
      );

      const res = await fetch(`http://127.0.0.1:${port}/api/checkin`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${attendeeToken}`,
        },
        body: JSON.stringify({ token: 'fake.token' }),
      });

      assert.equal(res.status, 403);
      const data = await res.json();
      assert.equal(data.error.code, 'FORBIDDEN');
    } finally {
      server.close();
    }
  });
});