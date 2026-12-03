import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db/connection.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';

const config = loadConfig();
const db = openDatabase(config.dbPath);
const repo = createSqliteRepository(db);
const eventService = createEventService(repo);

const existing = await repo.listEvents();
if (existing.length > 0) {
  console.log(`Database already seeded (${existing.length} event(s) found). Skipping.`);
  db.close();
  process.exit(0);
}

const jazz = await eventService.createEvent('org-1', {
  title: 'Abuja Jazz Night',
  city: 'Abuja',
  venue: 'Transcorp Hilton',
  startsAt: '2026-12-15T18:00:00Z',
});
await eventService.addTier(jazz.id, { name: 'General', priceCents: 500000, capacity: 100 });
await eventService.addTier(jazz.id, { name: 'VIP', priceCents: 1500000, capacity: 20 });
await eventService.publishEvent(jazz.id);

const tech = await eventService.createEvent('org-1', {
  title: 'Lagos Tech Meetup',
  city: 'Lagos',
  venue: 'Landmark Centre',
  startsAt: '2026-12-20T10:00:00Z',
});
await eventService.addTier(tech.id, { name: 'Standard', priceCents: 300000, capacity: 150 });
await eventService.publishEvent(tech.id);

console.log('Seeded 2 published events into SQLite.');
db.close();