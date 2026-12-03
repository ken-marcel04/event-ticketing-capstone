import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  cancelPendingBooking,
  configureStorage,
  createBooking,
  forgetMemoryForTests,
  getEvent,
  latestBookingForEvent,
  listEvents,
  pay,
  readSelection,
  reloadFromStorage,
  resetDemo,
  saveSelection,
  successfulChargeCount,
} from '../../public/js/api.js';

function code(expected) {
  return (error) => {
    assert.equal(error.code, expected);
    return true;
  };
}

function memoryStorage() {
  const items = new Map();
  return {
    getItem(key) { return items.has(key) ? items.get(key) : null; },
    setItem(key, value) { items.set(key, String(value)); },
    removeItem(key) { items.delete(key); },
  };
}

describe('mock API used by the pages', () => {
  beforeEach(() => {
    configureStorage(null);
    resetDemo();
  });

  it('lists published events by date and hides drafts', async () => {
    const { events } = await listEvents();
    assert.deepEqual(events.map((event) => event.id), [
      'evt-lagos-food',
      'evt-lagos-tech',
      'evt-abuja-jazz',
      'evt-soldout-symphony',
      'evt-calabar-boat',
      'evt-ph-art',
      'evt-ibadan-books',
      'evt-amber',
      'evt-cedar',
      'evt-rehearsal',
    ]);
    assert.equal(events.some((event) => event.title === 'Draft Jazz Rehearsal'), false);
  });

  it('searches for an existing event by title', async () => {
    const { events } = await listEvents({ q: 'JAZZ' });
    assert.deepEqual(events.map((event) => event.title), ['Abuja Jazz Night']);
  });

  it('searches for a nonexistent event', async () => {
    const { events } = await listEvents({ q: 'zzzz-not-an-event' });
    assert.deepEqual(events, []);
  });

  it('combines a city filter, a maximum price and a price sort', async () => {
    const { events } = await listEvents({
      city: 'LAGOS',
      maxPriceCents: 500000,
      sortBy: 'price',
    });
    assert.deepEqual(events.map((event) => event.id), ['evt-lagos-food', 'evt-lagos-tech']);
  });

  it('includes the 5pm event when the date filter ends on that day', async () => {
    const { events } = await listEvents({ from: '2026-12-05', to: '2026-12-05', sortBy: 'date' });
    assert.deepEqual(events.map((event) => event.id), ['evt-lagos-tech', 'evt-abuja-jazz']);
  });

  it('rejects a bad date and an unknown sort', async () => {
    await assert.rejects(() => listEvents({ to: 'not-a-date' }), code('VALIDATION'));
    await assert.rejects(() => listEvents({ sortBy: 'popularity' }), code('VALIDATION'));
  });

  it('does not let a caller mutate the catalogue through a result', async () => {
    const { events } = await listEvents();
    events[0].title = 'Changed';
    events[0].tiers[0].sold = 999;
    const again = await listEvents();
    assert.notEqual(again.events[0].title, 'Changed');
    assert.notEqual(again.events[0].tiers[0].sold, 999);
  });

  it('books 2 of 3 seats and totals the price in kobo', async () => {
    const booking = await createBooking({ tierId: 'tier-calabar-general', quantity: 2 });
    assert.equal(booking.status, 'pending');
    assert.equal(booking.quantity, 2);
    assert.equal(booking.amountCents, 2000000);
    assert.match(booking.reference, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    const event = await getEvent('evt-calabar-boat');
    assert.equal(event.tiers[0].seatsLeft, 1);
    await assert.rejects(
      () => createBooking({ tierId: 'tier-calabar-general', quantity: 2 }),
      code('SOLD_OUT'),
    );
  });

  it('rejects invalid quantities and leaves the seats unchanged', async () => {
    const before = await getEvent('evt-lagos-tech');
    for (const quantity of [0, -1, 1.5, 11, '2']) {
      await assert.rejects(
        () => createBooking({ tierId: 'tier-tech-general', quantity }),
        code('VALIDATION'),
      );
    }
    const after = await getEvent('evt-lagos-tech');
    assert.equal(after.tiers[0].sold, before.tiers[0].sold);
  });

  it('allows 10 tickets and rejects a quantity above the seats left', async () => {
    const booking = await createBooking({ tierId: 'tier-food-tasting', quantity: 10 });
    assert.equal(booking.amountCents, 2500000);
    await assert.rejects(
      () => createBooking({ tierId: 'tier-tech-vip', quantity: 3 }),
      code('SOLD_OUT'),
    );
    const event = await getEvent('evt-lagos-tech');
    assert.equal(event.tiers.find((tier) => tier.id === 'tier-tech-vip').sold, 18);
  });

  it('rejects a sold-out tier and a draft tier', async () => {
    await assert.rejects(
      () => createBooking({ tierId: 'tier-ibadan-general', quantity: 1 }),
      code('SOLD_OUT'),
    );
    await assert.rejects(
      () => createBooking({ tierId: 'tier-symphony', quantity: 1 }),
      code('SOLD_OUT'),
    );
    await assert.rejects(() => getEvent('evt-draft-jazz'), code('NOT_FOUND'));
    await assert.rejects(
      () => createBooking({ tierId: 'tier-draft-general', quantity: 1 }),
      code('NOT_FOUND'),
    );
    const event = await getEvent('evt-ph-art');
    const dayPass = event.tiers.find((tier) => tier.id === 'tier-ph-day');
    assert.equal(dayPass.seatsLeft, 0);
  });

  it('pays a pending booking and shows a reference', async () => {
    const booking = await createBooking({ tierId: 'tier-jazz-general', quantity: 1 });
    const paid = await pay(booking.reference, { mockResult: 'approved', delayMs: 0 });
    assert.equal(paid.status, 'paid');
    assert.equal(paid.reference, booking.reference);
    assert.equal(paid.amountCents, 800000);
    assert.equal(successfulChargeCount(), 1);
  });

  it('keeps a declined booking pending so the attendee can try again', async () => {
    const booking = await createBooking({ tierId: 'tier-jazz-general', quantity: 1 });
    await assert.rejects(
      () => pay(booking.reference, { mockResult: 'declined', delayMs: 0 }),
      code('PAYMENT_DECLINED'),
    );
    assert.equal(successfulChargeCount(), 0);
    const paid = await pay(booking.reference, { mockResult: 'approved', delayMs: 0 });
    assert.equal(paid.status, 'paid');
    assert.equal(successfulChargeCount(), 1);
  });

  it('charges a successful card only once', async () => {
    const booking = await createBooking({ tierId: 'tier-jazz-general', quantity: 1 });
    await pay(booking.reference, { mockResult: 'approved', delayMs: 0 });
    await assert.rejects(
      () => pay(booking.reference, { mockResult: 'approved', delayMs: 0 }),
      code('INVALID_TRANSITION'),
    );
    assert.equal(successfulChargeCount(), 1);
  });

  it('rejects a second payment while the first is still processing', async () => {
    const booking = await createBooking({ tierId: 'tier-jazz-general', quantity: 1 });
    const first = pay(booking.reference, { mockResult: 'approved', delayMs: 30 });
    await assert.rejects(
      () => pay(booking.reference, { mockResult: 'approved', delayMs: 0 }),
      code('PAYMENT_IN_PROGRESS'),
    );
    const paid = await first;
    assert.equal(paid.status, 'paid');
    assert.equal(successfulChargeCount(), 1);
  });

  it('rejects payment of a cancelled booking without charging', async () => {
    const booking = await createBooking({ tierId: 'tier-jazz-general', quantity: 1 });
    await cancelPendingBooking(booking.reference);
    await assert.rejects(
      () => pay(booking.reference, { mockResult: 'approved', delayMs: 0 }),
      code('INVALID_TRANSITION'),
    );
    assert.equal(successfulChargeCount(), 0);
    const event = await getEvent('evt-abuja-jazz');
    assert.equal(event.tiers[0].sold, 12);
  });

  it('rejects payment after the hold expires', async () => {
    const booking = await createBooking(
      { tierId: 'tier-jazz-general', quantity: 1 },
      { holdMs: -1 },
    );
    await assert.rejects(
      () => pay(booking.reference, { mockResult: 'approved', delayMs: 0 }),
      code('HOLD_EXPIRED'),
    );
    assert.equal(successfulChargeCount(), 0);
  });

  it('reloads a booking and the ticket selection from storage', async () => {
    configureStorage(memoryStorage());
    resetDemo();
    const booking = await createBooking({ tierId: 'tier-food-tasting', quantity: 2 });
    await saveSelection({
      eventId: 'evt-lagos-food',
      tierId: 'tier-food-tasting',
      quantityText: '2',
      step: 'review',
    });
    forgetMemoryForTests();
    assert.equal(await latestBookingForEvent('evt-lagos-food'), null);
    reloadFromStorage();
    const restored = await latestBookingForEvent('evt-lagos-food');
    assert.equal(restored.reference, booking.reference);
    assert.equal(restored.status, 'pending');
    assert.deepEqual(await readSelection('evt-lagos-food'), {
      eventId: 'evt-lagos-food',
      tierId: 'tier-food-tasting',
      quantityText: '2',
      step: 'review',
    });
    const event = await getEvent('evt-lagos-food');
    assert.equal(event.tiers.find((tier) => tier.id === 'tier-food-tasting').sold, 22);
  });
});
