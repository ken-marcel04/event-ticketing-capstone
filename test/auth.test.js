import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createAuthService } from '../src/services/authService.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createApp } from '../src/http/app.js';
import { registerApiRoutes } from '../src/http/routes.js';
import { signToken } from '../src/lib/token.js';

const TEST_SECRET = 'test-secret-for-build-7';

describe('Build 7: Auth, Roles & Ownership (S01, S13)', () => {
  let db;
  let server;
  let baseUrl;

  before(async () => {
    db = openDatabase(':memory:');
    const repo = createSqliteRepository(db);
    const authService = createAuthService(repo, TEST_SECRET);
    const eventService = createEventService(repo);
    const bookingService = createBookingService(repo, createMockPaymentGateway());

    server = createApp({
      registerRoutes(router) {
        registerApiRoutes(router, {
          eventService,
          bookingService,
          authService,
          tokenSecret: TEST_SECRET,
        });
      },
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(() => {
    server.close();
    db.close();
  });

  async function req(path, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  }

  it('signs up, hashes password, rejects duplicate email, and logs in', async () => {
    const signup = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Ada', email: 'ada@example.com', password: 'password123', role: 'attendee' },
    });
    assert.equal(signup.status, 201);
    assert.ok(signup.data.token);
    assert.equal(signup.data.user.email, 'ada@example.com');
    assert.equal(signup.data.user.password, undefined);
    assert.equal(signup.data.user.passwordHash, undefined);

    // Duplicate email -> EMAIL_TAKEN
    const dup = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Ada 2', email: 'ada@example.com', password: 'password123' },
    });
    assert.equal(dup.status, 409);
    assert.equal(dup.data.error.code, 'EMAIL_TAKEN');

    // Valid login
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'password123' },
    });
    assert.equal(login.status, 200);
    assert.ok(login.data.token);

    // Wrong password vs unknown email -> same error code and message
    const wrongPass = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'ada@example.com', password: 'wrongpassword' },
    });
    const unknownEmail = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'nobody@example.com', password: 'password123' },
    });
    assert.equal(wrongPass.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPass.data.error.code, 'INVALID_CREDENTIALS');
    assert.equal(unknownEmail.data.error.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPass.data.error.message, unknownEmail.data.error.message);
  });

  it('rejects missing, tampered, and expired tokens with UNAUTHENTICATED', async () => {
    const noToken = await req('/api/auth/me');
    assert.equal(noToken.status, 401);
    assert.equal(noToken.data.error.code, 'UNAUTHENTICATED');

    const badToken = await req('/api/auth/me', { token: 'not.a.validtoken' });
    assert.equal(badToken.status, 401);
    assert.equal(badToken.data.error.code, 'UNAUTHENTICATED');

    const expiredToken = signToken(
      { sub: 'u-exp', email: 'exp@example.com', role: 'attendee', name: 'Exp' },
      TEST_SECRET,
      { expiresInSeconds: -10 }
    );
    const expiredRes = await req('/api/auth/me', { token: expiredToken });
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.data.error.code, 'UNAUTHENTICATED');
  });

  it('enforces roles and ownership for organizers and attendees', async () => {
    const orgA = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Org A', email: 'orga@example.com', password: 'password123', role: 'organizer' },
    });
    const orgB = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Org B', email: 'orgb@example.com', password: 'password123', role: 'organizer' },
    });
    const attA = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Att A', email: 'atta@example.com', password: 'password123', role: 'attendee' },
    });
    const attB = await req('/api/auth/signup', {
      method: 'POST',
      body: { name: 'Att B', email: 'attb@example.com', password: 'password123', role: 'attendee' },
    });

    // Attendee cannot create an event -> FORBIDDEN
    const attCreate = await req('/api/events', {
      method: 'POST',
      token: attA.data.token,
      body: { title: 'Nope', city: 'Abuja', venue: 'Hall', startsAt: '2026-12-20T18:00:00Z' },
    });
    assert.equal(attCreate.status, 403);
    assert.equal(attCreate.data.error.code, 'FORBIDDEN');

    // Org A creates event, adds tier, publishes
    const ev = await req('/api/events', {
      method: 'POST',
      token: orgA.data.token,
      body: { title: 'Org A Concert', city: 'Abuja', venue: 'Main Hall', startsAt: '2026-12-20T18:00:00Z' },
    });
    assert.equal(ev.status, 201);

    // Org B cannot add a tier to Org A's event -> FORBIDDEN
    const orgBEdit = await req(`/api/events/${ev.data.id}/tiers`, {
      method: 'POST',
      token: orgB.data.token,
      body: { name: 'Sneaky', priceCents: 100000, capacity: 10 },
    });
    assert.equal(orgBEdit.status, 403);
    assert.equal(orgBEdit.data.error.code, 'FORBIDDEN');

    const tier = await req(`/api/events/${ev.data.id}/tiers`, {
      method: 'POST',
      token: orgA.data.token,
      body: { name: 'General', priceCents: 200000, capacity: 10 },
    });
    await req(`/api/events/${ev.data.id}/publish`, { method: 'POST', token: orgA.data.token });

    // Attendee A books a ticket
    const booking = await req('/api/bookings', {
      method: 'POST',
      token: attA.data.token,
      body: { tierId: tier.data.id, quantity: 1 },
    });
    assert.equal(booking.status, 201);

    // Attendee B cannot read Attendee A's booking -> FORBIDDEN
    const readOther = await req(`/api/bookings/${booking.data.reference}`, {
      token: attB.data.token,
    });
    assert.equal(readOther.status, 403);
    assert.equal(readOther.data.error.code, 'FORBIDDEN');

    // Attendee B's booking list is empty; Attendee A's has 1
    const listB = await req('/api/bookings', { token: attB.data.token });
    const listA = await req('/api/bookings', { token: attA.data.token });
    assert.equal(listB.data.bookings.length, 0);
    assert.equal(listA.data.bookings.length, 1);
  });
});