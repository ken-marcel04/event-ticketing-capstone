import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeSort, searchEvents, sortEvents } from '../../public/js/search.js';

function event(overrides) {
  return {
    id: 'id',
    title: 'Event',
    city: 'Lagos',
    venue: 'Hall',
    startsAt: '2026-12-05T17:00:00.000Z',
    cheapestPriceCents: 500000,
    seatsLeft: 10,
    tiers: [{ name: 'General' }],
    ...overrides,
  };
}

const tech = event({
  id: 'tech',
  title: 'Lagos Tech Meetup',
  city: 'Lagos',
  venue: 'Yaba Hub',
  startsAt: '2026-12-05T17:00:00.000Z',
  cheapestPriceCents: 500000,
  seatsLeft: 60,
});
const jazz = event({
  id: 'jazz',
  title: 'Abuja Jazz Night',
  city: 'Abuja',
  venue: 'Transcorp Hall',
  startsAt: '2026-12-05T20:00:00.000Z',
  cheapestPriceCents: 800000,
  seatsLeft: 68,
});
const food = event({
  id: 'food',
  title: 'Lagos Food Festival',
  city: 'Lagos',
  venue: 'TBS',
  startsAt: '2026-11-28T10:00:00.000Z',
  cheapestPriceCents: 250000,
  seatsLeft: 180,
});
const noTiers = event({
  id: 'none',
  title: 'Unticketed Rehearsal',
  cheapestPriceCents: null,
  seatsLeft: 0,
  tiers: [],
  startsAt: '2027-05-01T15:00:00.000Z',
});

describe('event search', () => {
  it('finds an event by title without caring about letter case', () => {
    const found = searchEvents([tech, jazz], { q: 'JAZZ' }, 'date');
    assert.deepEqual(found.map((item) => item.title), ['Abuja Jazz Night']);
  });

  it('finds an event by venue', () => {
    const found = searchEvents([tech, jazz], { q: 'yaba' }, 'date');
    assert.deepEqual(found.map((item) => item.id), ['tech']);
  });

  it('returns an empty list when nothing matches', () => {
    const found = searchEvents([tech, jazz], { q: 'no-such-event' }, 'date');
    assert.deepEqual(found, []);
  });

  it('treats a blank search as no text filter', () => {
    const found = searchEvents([tech, jazz], { q: '   ' }, 'date');
    assert.equal(found.length, 2);
  });

  it('filters by city without caring about letter case', () => {
    const found = searchEvents([tech, jazz, food], { city: 'LAGOS' }, 'date');
    assert.deepEqual(found.map((item) => item.id), ['food', 'tech']);
  });

  it('applies a maximum price, drops events with no tiers, and sorts cheapest first', () => {
    const found = searchEvents(
      [tech, jazz, food, noTiers],
      { maxPriceCents: 500000 },
      'price',
    );
    assert.deepEqual(found.map((item) => item.id), ['food', 'tech']);
  });

  it('sorts earlier dates first and breaks a tie by title', () => {
    const cedar = event({
      id: 'cedar',
      title: 'Cedar Showcase',
      startsAt: '2027-04-01T12:00:00.000Z',
    });
    const amber = event({
      id: 'amber',
      title: 'Amber Showcase',
      startsAt: '2027-04-01T12:00:00.000Z',
    });
    const titles = searchEvents([jazz, cedar, tech, amber], {}, 'date').map((item) => item.title);
    assert.deepEqual(titles, [
      'Lagos Tech Meetup',
      'Abuja Jazz Night',
      'Amber Showcase',
      'Cedar Showcase',
    ]);
  });

  it('includes an evening event when the filter ends on that calendar date', () => {
    const found = searchEvents([tech, food], { to: '2026-12-05' }, 'date');
    assert.ok(found.some((item) => item.id === 'tech'));
    assert.ok(found.some((item) => item.id === 'food'));
  });

  it('combines city, price and sort', () => {
    const found = searchEvents(
      [tech, jazz, food, noTiers],
      { city: 'lagos', maxPriceCents: 500000, onlyAvailable: true },
      'price',
    );
    assert.deepEqual(found.map((item) => item.id), ['food', 'tech']);
  });

  it('can hide events with no seats left', () => {
    const soldOut = event({ id: 'gone', title: 'Gone', seatsLeft: 0 });
    const found = searchEvents([soldOut, tech], { onlyAvailable: true }, 'date');
    assert.deepEqual(found.map((item) => item.id), ['tech']);
  });

  it('rejects a bad date, a price that is not whole kobo, and an unknown sort', () => {
    const list = [tech];
    assert.throws(() => searchEvents(list, { to: '2026-02-31' }, 'date'), (error) => error.code === 'VALIDATION');
    assert.throws(() => searchEvents(list, { from: 'tomorrow' }, 'date'), (error) => error.code === 'VALIDATION');
    assert.throws(() => searchEvents(list, { maxPriceCents: 10.5 }, 'price'), (error) => error.code === 'VALIDATION');
    assert.throws(() => sortEvents(list, 'popularity'), (error) => error.code === 'VALIDATION');
  });

  it('does not change the original list', () => {
    const list = [jazz, tech, food];
    const snapshot = structuredClone(list);
    searchEvents(list, { q: 'jazz', city: 'Lagos', maxPriceCents: 100 }, 'price');
    assert.throws(() => searchEvents(list, { to: 'bad-date' }, 'date'), (error) => error.code === 'VALIDATION');
    assert.deepEqual(list, snapshot);
  });

  it('sorts an empty list and keeps a stable order when items compare equal', () => {
    assert.deepEqual(searchEvents([], {}, 'availability'), []);
    const items = [{ n: 1 }, { n: 2 }, { n: 3 }];
    const sorted = mergeSort(items, () => 0);
    assert.deepEqual(sorted.map((item) => item.n), [1, 2, 3]);
    assert.notEqual(sorted, items);
    assert.deepEqual(items.map((item) => item.n), [1, 2, 3]);
  });

  it('puts events with no price last when sorting by price', () => {
    const sorted = sortEvents([noTiers, tech, food], 'price');
    assert.deepEqual(sorted.map((item) => item.id), ['food', 'tech', 'none']);
  });
});
