import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { createApp } from '../src/http/app.js';
import { registerApiRoutes } from '../src/http/routes.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { signToken } from '../src/lib/token.js';

const TEST_SECRET = 'test-secret-build-4';

describe('Build 4: REST API end-to-end', () => {
  let server;
  let baseUrl;
  let chargeCalls = 0;

  before(async () => {
    const repo = createMemoryRepository();
    const baseGateway = createMockPaymentGateway();
    const spyGateway = {
      async charge(args) {
        chargeCalls += 1;
        return baseGateway.charge(args);
      },
    };

    const eventService = createEventService(repo);
    const bookingService = createBookingService(repo, spyGateway);

    server = createApp({
      registerRoutes(router) {
        registerApiRoutes(router, {
          eventService,
          bookingService,
          tokenSecret: TEST_SECRET,
        });
      },
    });

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(() => {
    server.close();
  });

  async function api(method, path, { userId, role, body } = {}) {
    const headers = {};
    if (userId) {
      const resolvedRole = role || (userId.startsWith('org-') ? 'organizer' : 'attendee');
      const token = signToken(
        { sub: userId, email: `${userId}@test.local`, role: resolvedRole, name: userId },
        TEST_SECRET
      );
      headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it('runs the full flow: create, add tier, publish, search, book, decline, pay, and prevent double charge', async () => {
    // S02: Create event (draft, hidden from public)
    const created = await api('POST', '/api/events', {
      userId: 'org-1',
      body: {
        title: 'Abuja Jazz Night',
        city: 'Abuja',
        venue: 'Transcorp Hilton',
        startsAt: '2026-12-05T17:00:00Z',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, 'draft');
    const eventId = created.data.id;

    // Cannot publish without tiers
    const badPublish = await api('POST', `/api/events/${eventId}/publish`, { userId: 'org-1' });
    assert.equal(badPublish.status, 409);
    assert.equal(badPublish.data.error.code, 'INVALID_STATE');

    // S03: Add ticket tier
    const tierRes = await api('POST', `/api/events/${eventId}/tiers`, {
      userId: 'org-1',
      body: { name: 'General', priceCents: 500000, capacity: 3 },
    });
    assert.equal(tierRes.status, 201);
    const tierId = tierRes.data.id;

    // S04: Publish event
    const pubRes = await api('POST', `/api/events/${eventId}/publish`, { userId: 'org-1' });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.data.status, 'published');

    // S05: Search published events
    const searchRes = await api('GET', '/api/events?q=jazz&city=abuja&maxPriceCents=500000&sortBy=price');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.events.length, 1);
    assert.equal(searchRes.data.events[0].id, eventId);

    // S06: Book 2 tickets
    const bookRes = await api('POST', '/api/bookings', {
      userId: 'user-1',
      body: { tierId, quantity: 2 },
    });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.data.status, 'pending');
    assert.equal(bookRes.data.amountCents, 1000000);
    const ref = bookRes.data.reference;

    // S06: Sold out check (only 1 seat left)
    const soldOutRes = await api('POST', '/api/bookings', {
      userId: 'user-2',
      body: { tierId, quantity: 2 },
    });
    assert.equal(soldOutRes.status, 409);
    assert.equal(soldOutRes.data.error.code, 'SOLD_OUT');

    // S07: Another user cannot pay for someone else's booking
    const wrongUserPay = await api('POST', `/api/bookings/${ref}/pay`, {
      userId: 'user-2',
      body: {},
    });
    assert.equal(wrongUserPay.status, 403);
    assert.equal(wrongUserPay.data.error.code, 'FORBIDDEN');

    // S07: Declined card leaves booking pending so attendee can retry
    const declinedPay = await api('POST', `/api/bookings/${ref}/pay`, {
      userId: 'user-1',
      body: { decline: true },
    });
    assert.equal(declinedPay.status, 402);
    assert.equal(declinedPay.data.error.code, 'PAYMENT_DECLINED');

    // S07: Valid mock payment succeeds
    const callsBeforeSuccess = chargeCalls;
    const paidRes = await api('POST', `/api/bookings/${ref}/pay`, {
      userId: 'user-1',
      body: {},
    });
    assert.equal(paidRes.status, 200);
    assert.equal(paidRes.data.status, 'paid');
    assert.equal(paidRes.data.reference, ref);
    assert.equal(chargeCalls, callsBeforeSuccess + 1);

    // S07: Paying again is rejected and does NOT charge the card a second time
    const doublePay = await api('POST', `/api/bookings/${ref}/pay`, {
      userId: 'user-1',
      body: {},
    });
    assert.equal(doublePay.status, 409);
    assert.equal(doublePay.data.error.code, 'INVALID_TRANSITION');
    assert.equal(chargeCalls, callsBeforeSuccess + 1);
  });

  it('cancels an unpaid booking and rejects paying a cancelled booking', async () => {
    const ev = await api('POST', '/api/events', {
      userId: 'org-1',
      body: {
        title: 'Lagos Tech Meetup',
        city: 'Lagos',
        venue: 'Yaba Hub',
        startsAt: '2026-12-10T10:00:00Z',
      },
    });
    const tier = await api('POST', `/api/events/${ev.data.id}/tiers`, {
      userId: 'org-1',
      body: { name: 'Standard', priceCents: 200000, capacity: 5 },
    });
    await api('POST', `/api/events/${ev.data.id}/publish`, { userId: 'org-1' });

    const booking = await api('POST', '/api/bookings', {
      userId: 'user-3',
      body: { tierId: tier.data.id, quantity: 1 },
    });
    const ref = booking.data.reference;

    const cancelRes = await api('POST', `/api/bookings/${ref}/cancel`, { userId: 'user-3' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.status, 'cancelled');

    const payCancelled = await api('POST', `/api/bookings/${ref}/pay`, {
      userId: 'user-3',
      body: {},
    });
    assert.equal(payCancelled.status, 409);
    assert.equal(payCancelled.data.error.code, 'INVALID_TRANSITION');
  });
});