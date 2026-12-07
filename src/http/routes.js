import { sendJson } from './app.js';

function getUserId(req) {
  const value = req.headers['x-user-id'];
  return typeof value === 'string' ? value.trim() : '';
}

export function registerApiRoutes(
  router,
  { eventService, bookingService, authService, waitlistService, tokenSecret }
) {
  // S02: Create event
  router.post('/api/events', async (req, res, { body }) => {
    const event = await eventService.createEvent(getUserId(req), body);
    sendJson(res, 201, event);
  });

  // S03: Add ticket tier
  router.post('/api/events/:id/tiers', async (_req, res, { params, body }) => {
    const tier = await eventService.addTier(params.id, body);
    sendJson(res, 201, tier);
  });

  // S04: Publish & unpublish event
  router.post('/api/events/:id/publish', async (_req, res, { params }) => {
    const event = await eventService.publishEvent(params.id);
    sendJson(res, 200, event);
  });

  router.post('/api/events/:id/unpublish', async (_req, res, { params }) => {
    const event = await eventService.unpublishEvent(params.id);
    sendJson(res, 200, event);
  });

  // S05: Search, filter, and sort published events
  router.get('/api/events', async (_req, res, { query }) => {
    const criteria = {};
    if (query.has('q')) criteria.q = query.get('q');
    if (query.has('city')) criteria.city = query.get('city');
    if (query.has('from')) criteria.from = query.get('from');
    if (query.has('to')) criteria.to = query.get('to');
    if (query.has('maxPriceCents') && query.get('maxPriceCents') !== '') {
      criteria.maxPriceCents = Number(query.get('maxPriceCents'));
    }
    if (query.get('onlyAvailable') === 'true') {
      criteria.onlyAvailable = true;
    }

    const sortBy = query.get('sortBy') || 'date';
    const events = await eventService.listPublishedEvents(criteria, sortBy);
    sendJson(res, 200, { events });
  });

  // S06: Book tickets
  router.post('/api/bookings', async (req, res, { body }) => {
    const booking = await bookingService.bookTickets(getUserId(req), body);
    sendJson(res, 201, booking);
  });

  // S07: Pay for a booking
  router.post('/api/bookings/:reference/pay', async (req, res, { params, body }) => {
    const booking = await bookingService.payBooking(getUserId(req), params.reference, body);
    sendJson(res, 200, booking);
  });

  // Cancel an unpaid booking
  router.post('/api/bookings/:reference/cancel', async (req, res, { params }) => {
    const booking = await bookingService.cancelBooking(getUserId(req), params.reference);
    sendJson(res, 200, booking);
    // Attendee: preview refund before cancelling
  router.add('GET', '/api/bookings/:reference/refund-preview', async (req, res, { params }) => {
    const user = requireUser(req, tokenSecret);
    const preview = await bookingService.previewRefund(user.id, params.reference);
    sendJson(res, 200, preview);
  });

  // Waitlist routes (S11, S12)
  if (waitlistService) {
    router.add('POST', '/api/waitlist', async (req, res, { body }) => {
      const user = requireUser(req, tokenSecret);
      const entry = await waitlistService.joinWaitlist(user.id, body);
      sendJson(res, 201, entry);
    });

    router.add('GET', '/api/waitlist', async (req, res) => {
      const user = requireUser(req, tokenSecret);
      const entries = waitlistService.listUserEntries(user.id);
      sendJson(res, 200, { entries });
    });

    router.add('POST', '/api/waitlist/:id/accept', async (req, res, { params }) => {
      const user = requireUser(req, tokenSecret);
      const booking = await waitlistService.acceptOffer(user.id, params.id);
      sendJson(res, 201, booking);
    });
  }
  });
}