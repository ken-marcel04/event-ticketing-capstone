import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { openDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createApp } from '../src/http/app.js';
import { registerApiRoutes } from '../src/http/routes.js';
import { signToken } from '../src/lib/token.js';

const TEST_SECRET = 'test-secret';

describe('S08: Atomic SQLite booking & persistence', () => {
  it('allows exactly 1 booking and returns 49 SOLD_OUT when 50 attendees race for 1 seat', async () => {
    const db = openDatabase(':memory:');
    const repo = createSqliteRepository(db);
    const eventService = createEventService(repo);
    const bookingService = createBookingService(repo, createMockPaymentGateway());

    const event = await eventService.createEvent('org-1', {
      title: 'Concurrency Concert',
      city: 'Lagos',
      venue: 'Arena',
      startsAt: '2026-12-28T20:00:00Z',
    });
    const tier = await eventService.addTier(event.id, {
      name: 'Last Seat',
      priceCents: 500000,
      capacity: 1,
    });
    await eventService.publishEvent(event.id);

    const server = createApp({
      registerRoutes(router) {
        registerApiRoutes(router, {
          eventService,
          bookingService,
          tokenSecret: TEST_SECRET,
        });
      },
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const requests = Array.from({ length: 50 }, (_, i) => {
        const token = signToken(
          { sub: `user-${i + 1}`, email: `u${i + 1}@test.local`, role: 'attendee', name: `User ${i + 1}` },
          TEST_SECRET
        );
        return fetch(`${baseUrl}/api/bookings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tierId: tier.id, quantity: 1 }),
        }).then(async (res) => ({ status: res.status, data: await res.json() }));
      });

      const results = await Promise.all(requests);
      const successes = results.filter((r) => r.status === 201);
      const soldOuts = results.filter(
        (r) => r.status === 409 && r.data?.error?.code === 'SOLD_OUT'
      );

      assert.equal(successes.length, 1);
      assert.equal(soldOuts.length, 49);

      const finalTier = await repo.getTierById(tier.id);
      assert.equal(finalTier.sold, 1);
      assert.ok(finalTier.sold <= finalTier.capacity);
    } finally {
      server.close();
      db.close();
    }
  });

  it('persists data in SQLite across a database close and reopen (server restart)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticketing-db-'));
    const dbFile = path.join(tmpDir, 'test.sqlite');

    try {
      const db1 = openDatabase(dbFile);
      const repo1 = createSqliteRepository(db1);
      const eventService1 = createEventService(repo1);
      const created = await eventService1.createEvent('org-1', {
        title: 'Persistent Show',
        city: 'Abuja',
        venue: 'Hall A',
        startsAt: '2026-12-30T18:00:00Z',
      });
      await eventService1.addTier(created.id, { name: 'Standard', priceCents: 200000, capacity: 10 });
      await eventService1.publishEvent(created.id);
      db1.close();

      const db2 = openDatabase(dbFile);
      const repo2 = createSqliteRepository(db2);
      const fetched = await repo2.getEventById(created.id);
      assert.ok(fetched);
      assert.equal(fetched.title, 'Persistent Show');
      assert.equal(fetched.status, 'published');
      db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});