import { canSubmitPayment } from './mockPayment.js';
import { HOLD_MS } from './hold.js';
import { AppError } from './errors.js';
import { authHeaders, getToken } from './session.js';

export { canSubmitPayment };

const SELECTION_KEY = 'ticketing.selection.v1';

async function apiRequest(url, { method = 'GET', body, requireAuth = false } = {}) {
  if (requireAuth && !getToken()) {
    throw new AppError('UNAUTHENTICATED', 'Please log in first to continue.');
  }

  const headers = authHeaders(body !== undefined ? { 'Content-Type': 'application/json' } : {});
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code || 'INTERNAL_ERROR';
    const message = data?.error?.message || 'Request failed';
    throw new AppError(code, message);
  }
  return data;
}

function normalizeEvent(event) {
  const tiers = (event.tiers || []).map((t) => ({
    ...t,
    seatsLeft: t.seatsLeft ?? Math.max(0, t.capacity - t.sold),
  }));
  const prices = tiers.map((t) => t.priceCents);
  return {
    ...event,
    description: event.description || '',
    tiers,
    cheapestPriceCents:
      event.minPriceCents ?? (prices.length > 0 ? Math.min(...prices) : null),
    seatsLeft:
      event.seatsLeft ?? tiers.reduce((sum, t) => sum + t.seatsLeft, 0),
  };
}

export async function listEvents(criteria = {}) {
  const params = new URLSearchParams();
  if (criteria.q) params.set('q', criteria.q);
  if (criteria.city) params.set('city', criteria.city);
  if (criteria.maxPriceCents !== '' && criteria.maxPriceCents != null) {
    params.set('maxPriceCents', String(criteria.maxPriceCents));
  }
  if (criteria.onlyAvailable === true || criteria.onlyAvailable === 'true') {
    params.set('onlyAvailable', 'true');
  }
  if (criteria.sortBy) params.set('sort', criteria.sortBy);

  const qs = params.toString();
  const data = await apiRequest(`/api/events${qs ? `?${qs}` : ''}`);
  return { events: (data.events || []).map(normalizeEvent) };
}

export async function getEvent(eventId) {
  if (typeof eventId !== 'string' || eventId.trim() === '') {
    throw new AppError('VALIDATION', 'eventId is required');
  }
  const event = await apiRequest(`/api/events/${encodeURIComponent(eventId)}`);
  return normalizeEvent(event);
}

export async function createBooking({ tierId, quantity }) {
  const booking = await apiRequest('/api/bookings', {
    method: 'POST',
    body: { tierId, quantity },
    requireAuth: true,
  });
  return {
    ...booking,
    holdExpiresAt:
      booking.holdExpiresAt || new Date(Date.now() + HOLD_MS).toISOString(),
  };
}

export async function getBooking(reference) {
  return apiRequest(`/api/bookings/${encodeURIComponent(reference)}`, {
    requireAuth: true,
  });
}

export async function listMyBookings() {
  const data = await apiRequest('/api/bookings', { requireAuth: true });
  return data.bookings || [];
}

export async function latestBookingForEvent(eventId) {
  if (!getToken()) return null;
  try {
    const bookings = await listMyBookings();
    const match = bookings.find((b) => b.eventId === eventId);
    return match || null;
  } catch {
    return null;
  }
}

export async function cancelPendingBooking(reference) {
  return apiRequest(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST',
    body: {},
    requireAuth: true,
  });
}

export async function pay(reference, options = {}) {
  const decline = options.mockResult === 'decline' || options.decline === true;
  return apiRequest(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: { decline },
    requireAuth: true,
  });
}

export async function listOrganizerEvents() {
  const data = await apiRequest('/api/organizer/events', { requireAuth: true });
  return (data.events || []).map(normalizeEvent);
}

export async function createEvent(payload) {
  return apiRequest('/api/events', {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function addTier(eventId, payload) {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}/tiers`, {
    method: 'POST',
    body: payload,
    requireAuth: true,
  });
}

export async function publishEvent(eventId) {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}/publish`, {
    method: 'POST',
    body: {},
    requireAuth: true,
  });
}

export async function unpublishEvent(eventId) {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}/unpublish`, {
    method: 'POST',
    body: {},
    requireAuth: true,
  });
}

export async function saveSelection(selection) {
  try {
    if (selection) sessionStorage.setItem(SELECTION_KEY, JSON.stringify(selection));
    else sessionStorage.removeItem(SELECTION_KEY);
  } catch {
    // Ignore storage errors
  }
  return selection ? structuredClone(selection) : null;
}

export async function readSelection(eventId) {
  try {
    const raw = sessionStorage.getItem(SELECTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.eventId === eventId ? parsed : null;
  } catch {
    return null;
  }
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

export async function checkInTicket({ token, eventId }) {
  return apiRequest('/api/checkin', {
    method: 'POST',
    body: { token, eventId: eventId || undefined },
    requireAuth: true,
  });
}