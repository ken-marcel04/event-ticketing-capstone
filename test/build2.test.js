import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  createStore,
  createEvent,
  addTier,
  seatsLeft,
  bookTickets,
  publishEvent,
  unpublishEvent,
  listEventSummaries,
} from '../src/domain/inventory.js';
import { mergeSort } from '../src/domain/sorting.js';
import { filterEvents, sortEvents, searchEvents } from '../src/domain/eventSearch.js';

describe('S02: Create event', () => {
  it('saves a valid event as draft and hides it from the public list', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Lagos Tech Meetup',
      city: 'Lagos',
      venue: 'Yaba Hub',
      startsAt: '2026-12-10T10:00:00Z',
      organizerId: 'org-1',
    });

    assert.ok(event.id);
    assert.equal(event.status, 'draft');
    assert.equal(listEventSummaries(store, { publishedOnly: true }).length, 0);
  });

  it('rejects missing title, missing city, or invalid date with VALIDATION', () => {
    const store = createStore();

    assert.throws(
      () => createEvent(store, { title: '', city: 'Lagos', startsAt: '2026-12-10T10:00:00Z', organizerId: 'org-1' }),
      (err) => err.code === 'VALIDATION'
    );
    assert.throws(
      () => createEvent(store, { title: 'Meetup', city: '   ', startsAt: '2026-12-10T10:00:00Z', organizerId: 'org-1' }),
      (err) => err.code === 'VALIDATION'
    );
    assert.throws(
      () => createEvent(store, { title: 'Meetup', city: 'Lagos', startsAt: 'not-a-date', organizerId: 'org-1' }),
      (err) => err.code === 'VALIDATION'
    );
    assert.equal(store.events.size, 0);
  });
});

describe('S03: Add ticket tiers', () => {
  it('saves a valid tier with 0 sold and full capacity left', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Abuja Jazz Night',
      city: 'Abuja',
      venue: 'Transcorp',
      startsAt: '2026-12-05T17:00:00Z',
      organizerId: 'org-1',
    });

    const tier = addTier(store, event.id, { name: 'General', priceCents: 500000, capacity: 100 });
    assert.equal(tier.sold, 0);
    assert.equal(seatsLeft(tier), 100);
  });

  it('rejects fractional price or capacity < 1 with VALIDATION', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Abuja Jazz Night',
      city: 'Abuja',
      startsAt: '2026-12-05T17:00:00Z',
      organizerId: 'org-1',
    });

    assert.throws(
      () => addTier(store, event.id, { name: 'General', priceCents: 50.5, capacity: 10 }),
      (err) => err.code === 'VALIDATION'
    );
    assert.throws(
      () => addTier(store, event.id, { name: 'General', priceCents: 5000, capacity: 0 }),
      (err) => err.code === 'VALIDATION'
    );
  });

  it('rejects non-existent event id with NOT_FOUND', () => {
    const store = createStore();
    assert.throws(
      () => addTier(store, 'missing-id', { name: 'General', priceCents: 5000, capacity: 10 }),
      (err) => err.code === 'NOT_FOUND'
    );
  });
});

describe('S04: Publish and unpublish events', () => {
  it('publishes a draft event with at least one tier so it appears on the public list', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Tech Summit',
      city: 'Lagos',
      startsAt: '2026-12-12T09:00:00Z',
      organizerId: 'org-1',
    });
    addTier(store, event.id, { name: 'VIP', priceCents: 1000000, capacity: 50 });

    publishEvent(store, event.id);
    const publicList = listEventSummaries(store, { publishedOnly: true });
    assert.equal(publicList.length, 1);
    assert.equal(publicList[0].id, event.id);
  });

  it('rejects publishing an event with no tiers with INVALID_STATE', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Empty Event',
      city: 'Lagos',
      startsAt: '2026-12-12T09:00:00Z',
      organizerId: 'org-1',
    });

    assert.throws(
      () => publishEvent(store, event.id),
      (err) => err.code === 'INVALID_STATE'
    );
  });

  it('unpublishes a published event and hides it from the public list', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Tech Summit',
      city: 'Lagos',
      startsAt: '2026-12-12T09:00:00Z',
      organizerId: 'org-1',
    });
    addTier(store, event.id, { name: 'VIP', priceCents: 1000000, capacity: 50 });
    publishEvent(store, event.id);

    unpublishEvent(store, event.id);
    assert.equal(listEventSummaries(store, { publishedOnly: true }).length, 0);
  });

  it('rejects publishing a non-existent event with NOT_FOUND', () => {
    const store = createStore();
    assert.throws(
      () => publishEvent(store, 'does-not-exist'),
      (err) => err.code === 'NOT_FOUND'
    );
  });
});

describe('S05: Search, filter, and sort events', () => {
  const sampleSummaries = [
    {
      id: 'e1',
      title: 'Lagos Tech Meetup',
      city: 'Lagos',
      venue: 'Landmark Centre',
      startsAt: '2026-12-10T10:00:00Z',
      status: 'published',
      minPriceCents: 500000,
      seatsLeft: 50,
    },
    {
      id: 'e2',
      title: 'Abuja Jazz Night',
      city: 'Abuja',
      venue: 'Transcorp Hilton',
      startsAt: '2026-12-05T17:00:00Z',
      status: 'published',
      minPriceCents: 200000,
      seatsLeft: 20,
    },
    {
      id: 'e3',
      title: 'Alpha Workshop',
      city: 'Lagos',
      venue: 'Yaba Hub',
      startsAt: '2026-12-10T10:00:00Z',
      status: 'published',
      minPriceCents: null,
      seatsLeft: 0,
    },
  ];

  it('searches by text ignoring case', () => {
    const results = filterEvents(sampleSummaries, { q: 'JAZZ' });
    assert.equal(results.length, 1);
    assert.equal(results[0].title, 'Abuja Jazz Night');
  });

  it('filters by city ignoring case', () => {
    const results = filterEvents(sampleSummaries, { city: 'lagos' });
    assert.equal(results.length, 2);
    assert.ok(results.every((e) => e.city === 'Lagos'));
  });

  it('filters by maxPriceCents, leaves out events with no tiers, and sorts cheapest first', () => {
    const results = searchEvents(sampleSummaries, { maxPriceCents: 500000 }, 'price');
    assert.deepEqual(
      results.map((e) => e.id),
      ['e2', 'e1']
    );
  });

  it('sorts by date earliest first and breaks same-time ties by title', () => {
    const results = sortEvents(sampleSummaries, 'date');
    assert.deepEqual(
      results.map((e) => e.title),
      ['Abuja Jazz Night', 'Alpha Workshop', 'Lagos Tech Meetup']
    );
  });

  it('includes an event at 5 PM on 2026-12-05 when filtering to 2026-12-05', () => {
    const results = filterEvents(sampleSummaries, { to: '2026-12-05' });
    assert.equal(results.length, 1);
    assert.equal(results[0].id, 'e2');
  });

  it('rejects bad date, non-integer price, or unknown sort option with VALIDATION', () => {
    assert.throws(
      () => filterEvents(sampleSummaries, { from: 'invalid-date' }),
      (err) => err.code === 'VALIDATION'
    );
    assert.throws(
      () => filterEvents(sampleSummaries, { maxPriceCents: 19.99 }),
      (err) => err.code === 'VALIDATION'
    );
    assert.throws(
      () => sortEvents(sampleSummaries, 'popularity'),
      (err) => err.code === 'VALIDATION'
    );
  });

  it('never mutates the original list and handles an empty list', () => {
    const snapshot = JSON.stringify(sampleSummaries);
    searchEvents(sampleSummaries, { city: 'lagos' }, 'availability');
    assert.equal(JSON.stringify(sampleSummaries), snapshot);

    assert.deepEqual(searchEvents([], {}, 'date'), []);
  });

  it('mergeSort is stable and keeps equal items in original order', () => {
    const items = [
      { key: 2, tag: 'first-2' },
      { key: 1, tag: 'first-1' },
      { key: 2, tag: 'second-2' },
      { key: 1, tag: 'second-1' },
    ];
    const sorted = mergeSort(items, (a, b) => a.key - b.key);
    assert.deepEqual(
      sorted.map((x) => x.tag),
      ['first-1', 'second-1', 'first-2', 'second-2']
    );
    // Original unchanged
    assert.equal(items[0].tag, 'first-2');
  });
});

describe('S06: Book tickets', () => {
  it('creates a pending booking in whole cents and reduces seats left', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Concert',
      city: 'Lagos',
      startsAt: '2026-12-20T18:00:00Z',
      organizerId: 'org-1',
    });
    const tier = addTier(store, event.id, { name: 'General', priceCents: 250000, capacity: 3 });
    publishEvent(store, event.id);

    const booking = bookTickets(store, tier.id, 'user-1', 2);
    assert.equal(booking.status, 'pending');
    assert.equal(booking.amountCents, 500000);
    assert.equal(seatsLeft(tier), 1);
  });

  it('rejects booking more seats than available with SOLD_OUT and changes nothing', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Concert',
      city: 'Lagos',
      startsAt: '2026-12-20T18:00:00Z',
      organizerId: 'org-1',
    });
    const tier = addTier(store, event.id, { name: 'General', priceCents: 250000, capacity: 1 });

    assert.throws(
      () => bookTickets(store, tier.id, 'user-1', 2),
      (err) => err.code === 'SOLD_OUT'
    );
    assert.equal(seatsLeft(tier), 1);
    assert.equal(store.bookings.size, 0);
  });

  it('rejects quantity 0, negative, fractional, or > 10 with VALIDATION', () => {
    const store = createStore();
    const event = createEvent(store, {
      title: 'Concert',
      city: 'Lagos',
      startsAt: '2026-12-20T18:00:00Z',
      organizerId: 'org-1',
    });
    const tier = addTier(store, event.id, { name: 'General', priceCents: 250000, capacity: 20 });

    for (const badQty of [0, -1, 1.5, 11]) {
      assert.throws(
        () => bookTickets(store, tier.id, 'user-1', badQty),
        (err) => err.code === 'VALIDATION'
      );
    }
  });
});