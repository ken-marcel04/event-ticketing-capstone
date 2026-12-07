import { createSeedEvents } from './mockData.js';
import { searchEvents } from './search.js';
import { assertQuantity, bookingTotalCents, seatsLeft } from './bookingRules.js';
import { assertCanPay, canSubmitPayment, charge } from './mockPayment.js';
import { HOLD_MS } from './hold.js';
import { AppError } from './errors.js';

export { canSubmitPayment };

// Pages call these functions for data. A later build can replace the bodies
// with HTTP calls. Return values and AppError codes stay the same.
//   GET  /api/events
//   GET  /api/events/:id
//   POST /api/bookings
//   POST /api/bookings/:reference/pay

const STORAGE_KEY = 'ticketing.mockState.v1';
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEMO_USER_ID = 'attendee-demo';

function browserStorage() {
  if (typeof sessionStorage === 'undefined') return null;
  return sessionStorage;
}

let storage = browserStorage();

const state = {
  events: createSeedEvents(),
  bookings: [],
  selection: null,
  paying: new Set(),
  successfulCharges: 0,
};

function ready() {
  return Promise.resolve();
}

function persist() {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({
      events: state.events,
      bookings: state.bookings,
      selection: state.selection,
    }));
  } catch {
    // A full or blocked session should not stop the page.
  }
}

function hydrate() {
  if (!storage) return;
  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.bookings)) return;
    state.events = parsed.events;
    state.bookings = parsed.bookings;
    state.selection = parsed.selection ?? null;
  } catch {
    // Keep the seed when the saved session cannot be read.
  }
}

export function configureStorage(next) {
  storage = next;
}

export function resetDemo() {
  state.events = createSeedEvents();
  state.bookings = [];
  state.selection = null;
  state.paying = new Set();
  state.successfulCharges = 0;
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore a storage that refuses the delete.
  }
}

export function forgetMemoryForTests() {
  state.events = createSeedEvents();
  state.bookings = [];
  state.selection = null;
  state.paying = new Set();
}

export function reloadFromStorage() {
  forgetMemoryForTests();
  state.successfulCharges = 0;
  hydrate();
}

export function successfulChargeCount() {
  return state.successfulCharges;
}

function toSummary(event) {
  const tiers = event.tiers.map((tier) => ({
    id: tier.id,
    name: tier.name,
    priceCents: tier.priceCents,
    capacity: tier.capacity,
    sold: tier.sold,
    seatsLeft: seatsLeft(tier),
  }));
  const prices = tiers.map((tier) => tier.priceCents);
  return {
    id: event.id,
    title: event.title,
    description: event.description || '',
    city: event.city,
    venue: event.venue,
    startsAt: event.startsAt,
    status: event.status,
    cheapestPriceCents: prices.length > 0 ? Math.min(...prices) : null,
    seatsLeft: tiers.reduce((sum, tier) => sum + tier.seatsLeft, 0),
    tiers,
  };
}

function normalizeCriteria(criteria) {
  const next = { ...criteria };
  if (next.onlyAvailable === 'true') next.onlyAvailable = true;
  if (next.onlyAvailable == null || next.onlyAvailable === '' || next.onlyAvailable === 'false') {
    next.onlyAvailable = false;
  }
  if (next.maxPriceCents === '' || next.maxPriceCents == null) delete next.maxPriceCents;
  return next;
}

export async function listEvents(criteria = {}) {
  await ready();
  const published = state.events
    .filter((event) => event.status === 'published')
    .map(toSummary);
  const normalized = normalizeCriteria(criteria);
  const sortBy = normalized.sortBy || 'date';
  const events = searchEvents(published, normalized, sortBy);
  return { events: structuredClone(events) };
}

export async function getEvent(eventId) {
  await ready();
  if (typeof eventId !== 'string' || eventId.trim() === '') {
    throw new AppError('VALIDATION', 'eventId is required');
  }
  const event = state.events.find((item) => item.id === eventId && item.status === 'published');
  if (!event) throw new AppError('NOT_FOUND', 'Event not found');
  return structuredClone(toSummary(event));
}

function findTier(tierId) {
  for (const event of state.events) {
    const tier = event.tiers.find((item) => item.id === tierId);
    if (tier) return { event, tier };
  }
  return null;
}

function createReference() {
  const used = new Set(state.bookings.map((booking) => booking.reference));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    let code = '';
    for (const byte of bytes) code += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
    if (!used.has(code)) return code;
  }
  throw new AppError('INVALID_STATE', 'Could not generate a booking reference');
}

export async function createBooking({ tierId, quantity }, options = {}) {
  await ready();
  if (typeof tierId !== 'string' || tierId.trim() === '') {
    throw new AppError('VALIDATION', 'Choose a ticket tier');
  }
  const found = findTier(tierId);
  if (!found || found.event.status !== 'published') {
    throw new AppError('NOT_FOUND', 'Ticket tier not found');
  }
  assertQuantity(quantity, found.tier);
  found.tier.sold += quantity;
  const now = options.now ? options.now() : new Date();
  const holdMs = options.holdMs ?? HOLD_MS;
  const booking = {
    id: crypto.randomUUID(),
    reference: createReference(),
    userId: DEMO_USER_ID,
    eventId: found.event.id,
    eventTitle: found.event.title,
    tierId: found.tier.id,
    tierName: found.tier.name,
    quantity,
    amountCents: bookingTotalCents(found.tier.priceCents, quantity),
    status: 'pending',
    createdAt: now.toISOString(),
    holdExpiresAt: new Date(now.getTime() + holdMs).toISOString(),
  };
  state.bookings.push(booking);
  persist();
  return structuredClone(booking);
}

function bookingByReference(reference) {
  return state.bookings.find((booking) => booking.reference === reference) ?? null;
}

export async function getBooking(reference) {
  await ready();
  const booking = bookingByReference(reference);
  if (!booking) throw new AppError('NOT_FOUND', 'Booking not found');
  return structuredClone(booking);
}

export async function latestBookingForEvent(eventId) {
  await ready();
  const matches = state.bookings.filter((booking) => booking.eventId === eventId);
  if (matches.length === 0) return null;
  return structuredClone(matches[matches.length - 1]);
}

// Not on a screen in this build. It exists so a cancelled booking can be
// refused at payment, which is an S07 rule. The cancel screen is a later build.
export async function cancelPendingBooking(reference) {
  await ready();
  const booking = bookingByReference(reference);
  if (!booking) throw new AppError('NOT_FOUND', 'Booking not found');
  if (booking.status !== 'pending') {
    throw new AppError('INVALID_STATE', `A ${booking.status} booking cannot be cancelled`);
  }
  const found = findTier(booking.tierId);
  if (found) found.tier.sold -= booking.quantity;
  booking.status = 'cancelled';
  persist();
  return structuredClone(booking);
}

export async function pay(reference, options = {}) {
  await ready();
  if (typeof reference !== 'string' || reference.trim() === '') {
    throw new AppError('VALIDATION', 'reference is required');
  }
  const booking = bookingByReference(reference);
  const now = options.now ?? Date.now();
  assertCanPay(booking, { inFlight: state.paying.has(reference), now });
  state.paying.add(reference);
  try {
    const result = await charge({
      mockResult: options.mockResult,
      amountCents: booking.amountCents,
      reference: booking.reference,
      delayMs: options.delayMs ?? 0,
    });
    if (!result.ok) {
      throw new AppError('PAYMENT_DECLINED', 'The mock card was declined. You can try again.');
    }
    state.successfulCharges += 1;
    booking.status = 'paid';
    booking.paidAt = new Date(now).toISOString();
    persist();
    return structuredClone(booking);
  } finally {
    state.paying.delete(reference);
  }
}

export async function saveSelection(selection) {
  await ready();
  state.selection = selection;
  persist();
  return selection ? structuredClone(selection) : null;
}

export async function readSelection(eventId) {
  await ready();
  if (!state.selection || state.selection.eventId !== eventId) return null;
  return structuredClone(state.selection);
}

hydrate();
export async function previewRefund(reference) {
  return apiRequest(`/api/bookings/${encodeURIComponent(reference)}/refund-preview`, {
    requireAuth: true,
  });
}

export async function joinWaitlist(tierId) {
  return apiRequest('/api/waitlist', {
    method: 'POST',
    body: { tierId },
    requireAuth: true,
  });
}

export async function listMyWaitlist() {
  const data = await apiRequest('/api/waitlist', { requireAuth: true });
  return data.entries || [];
}

export async function acceptWaitlistOffer(entryId) {
  return apiRequest(`/api/waitlist/${encodeURIComponent(entryId)}/accept`, {
    method: 'POST',
    body: {},
    requireAuth: true,
  });
}