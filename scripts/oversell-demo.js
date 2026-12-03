import { openDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createApp } from '../src/http/app.js';
import { registerApiRoutes } from '../src/http/routes.js';

const db = openDatabase(':memory:');
const repo = createSqliteRepository(db);
const eventService = createEventService(repo);
const bookingService = createBookingService(repo, createMockPaymentGateway());

const event = await eventService.createEvent('org-1', {
  title: 'Last Ticket Show',
  city: 'Abuja',
  venue: 'Main Hall',
  startsAt: '2026-12-25T19:00:00Z',
});
const tier = await eventService.addTier(event.id, {
  name: 'Front Row',
  priceCents: 1000000,
  capacity: 1,
});
await eventService.publishEvent(event.id);

const server = createApp({
  registerRoutes(router) {
    registerApiRoutes(router, { eventService, bookingService });
  },
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const requests = Array.from({ length: 50 }, (_, i) =>
  fetch(`${baseUrl}/api/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-user-id': `attendee-${i + 1}`,
    },
    body: JSON.stringify({ tierId: tier.id, quantity: 1 }),
  }).then(async (res) => ({ status: res.status, body: await res.json() }))
);

const results = await Promise.all(requests);
const succeeded = results.filter((r) => r.status === 201).length;
const soldOut = results.filter((r) => r.status === 409 && r.body?.error?.code === 'SOLD_OUT').length;
const updatedTier = await repo.getTierById(tier.id);

console.log(`50 simultaneous requests for 1 seat:`);
console.log(`- Succeeded: ${succeeded}`);
console.log(`- SOLD_OUT:  ${soldOut}`);
console.log(`- Seats sold in DB: ${updatedTier.sold} / ${updatedTier.capacity}`);

server.close();
db.close();