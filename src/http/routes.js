import { sendJson } from './app.js';
import { requireUser, requireRole } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { signTicketToken } from '../lib/ticketToken.js';

export function registerApiRoutes(
  router,
  {
    eventService,
    bookingService,
    authService,
    waitlistService,
    checkinService,
    checkinRateLimiter,
    tokenSecret,
    ticketSecret,
  }
) {
  if (authService) {
    registerAuthRoutes(router, { authService, tokenSecret });
  }

  // Public: list published events
  router.add('GET', '/api/events', async (_req, res, { query }) => {
    const q = query.get('q') || undefined;
    const city = query.get('city') || undefined;
    const maxPriceRaw = query.get('maxPriceCents');
    const maxPriceCents =
      maxPriceRaw !== null && maxPriceRaw !== '' ? Number(maxPriceRaw) : undefined;
    const onlyAvailable = query.get('onlyAvailable') === 'true';
    const sortBy = query.get('sort') || 'date';

    const events = await eventService.searchPublishedEvents(
      { q, city, maxPriceCents, onlyAvailable },
      sortBy
    );
    sendJson(res, 200, { events });
  });

  // Public: get single event with tiers
  router.add('GET', '/api/events/:id', async (_req, res, { params }) => {
    const event = await eventService.getEventWithTiers(params.id);
    sendJson(res, 200, event);
  });

  // Organizer: list own events
  router.add('GET', '/api/organizer/events', async (req, res) => {
    const user = requireUser(req, tokenSecret);
    requireRole(user, 'organizer');
    const events = await eventService.listOrganizerEvents(user.id);
    sendJson(res, 200, { events });
  });

  // Organizer: create event
  router.add('POST', '/api/events', async (req, res, { body }) => {
    const user = requireUser(req, tokenSecret);
    requireRole(user, 'organizer');
    const event = await eventService.createEvent(user.id, body);
    sendJson(res, 201, event);
  });

  // Organizer: add tier to own event
  router.add('POST', '/api/events/:id/tiers', async (req, res, { params, body }) => {
    const user = requireUser(req, tokenSecret);
    requireRole(user, 'organizer');
    const tier = await eventService.addTier(params.id, body, user.id);
    sendJson(res, 201, tier);
  });

  // Organizer: publish own event
  router.add('POST', '/api/events/:id/publish', async (req, res, { params }) => {
    const user = requireUser(req, tokenSecret);
    requireRole(user, 'organizer');
    const event = await eventService.publishEvent(params.id, user.id);
    sendJson(res, 200, event);
  });

  // Organizer: unpublish own event
  router.add('POST', '/api/events/:id/unpublish', async (req, res, { params }) => {
    const user = requireUser(req, tokenSecret);
    requireRole(user, 'organizer');
    const event = await eventService.unpublishEvent(params.id, user.id);
    sendJson(res, 200, event);
  });

  // Attendee: list own bookings (attaches signed QR token for paid bookings)
  router.add('GET', '/api/bookings', async (req, res) => {
    const user = requireUser(req, tokenSecret);
    const bookings = await bookingService.listUserBookings(user.id);
    const enriched = bookings.map((b) =>
      b.status === 'paid' && ticketSecret
        ? { ...b, ticketToken: signTicketToken({ reference: b.reference }, ticketSecret) }
        : b
    );
    sendJson(res, 200, { bookings: enriched });
  });

  // Attendee: get one own booking
  router.add('GET', '/api/bookings/:reference', async (req, res, { params }) => {
    const user = requireUser(req, tokenSecret);
    const booking = await bookingService.getBooking(user.id, params.reference);
    sendJson(res, 200, booking);
  });

  // Attendee: create booking
  router.add('POST', '/api/bookings', async (req, res, { body }) => {
    const user = requireUser(req, tokenSecret);
    const booking = await bookingService.bookTickets(user.id, body);
    sendJson(res, 201, booking);
  });

  // Attendee: pay for own booking
  router.add('POST', '/api/bookings/:reference/pay', async (req, res, { params, body }) => {
    const user = requireUser(req, tokenSecret);
    const booking = await bookingService.payBooking(user.id, params.reference, body);
    sendJson(res, 200, booking);
  });

  // Attendee: cancel own booking
  router.add('POST', '/api/bookings/:reference/cancel', async (req, res, { params }) => {
    const user = requireUser(req, tokenSecret);
    const booking = await bookingService.cancelBooking(user.id, params.reference);
    sendJson(res, 200, booking);
  });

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

  // Staff: check in a ticket QR code (S14, S15)
  if (checkinService) {
    router.add('POST', '/api/checkin', async (req, res, { body }) => {
      if (checkinRateLimiter) {
        const ip = req.socket?.remoteAddress || 'unknown';
        checkinRateLimiter.check(`checkin:${ip}`);
      }
      const user = requireUser(req, tokenSecret);
      requireRole(user, 'staff');
      const result = await checkinService.checkIn(body);
      sendJson(res, 200, result);
    });
  }
}