// In-memory async repository for Build 4.
// Build 5 swaps this out for a SQLite repository with the same interface.

export function createMemoryRepository() {
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();
  const bookingsByReference = new Map();

  return {
    // Events
    async createEvent(event) {
      const copy = { ...event };
      events.set(copy.id, copy);
      return { ...copy };
    },

    async getEventById(eventId) {
      const event = events.get(eventId);
      return event ? { ...event } : null;
    },

    async updateEvent(event) {
      const copy = { ...event };
      events.set(copy.id, copy);
      return { ...copy };
    },

    async listEvents() {
      return Array.from(events.values(), (e) => ({ ...e }));
    },

    // Tiers
    async createTier(tier) {
      const copy = { ...tier };
      tiers.set(copy.id, copy);
      return { ...copy };
    },

    async getTierById(tierId) {
      const tier = tiers.get(tierId);
      return tier ? { ...tier } : null;
    },

    async updateTier(tier) {
      const copy = { ...tier };
      tiers.set(copy.id, copy);
      return { ...copy };
    },

    async listTiersByEventId(eventId) {
      const result = [];
      for (const tier of tiers.values()) {
        if (tier.eventId === eventId) {
          result.push({ ...tier });
        }
      }
      return result;
    },

    async reserveSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (!tier || tier.sold + quantity > tier.capacity) return false;
      tier.sold += quantity;
      return true;
    },

    async releaseSeats(tierId, quantity) {
      const tier = tiers.get(tierId);
      if (tier && tier.sold >= quantity) {
        tier.sold -= quantity;
      }
    },

    // Bookings
    async createBooking(booking) {
      const copy = { ...booking };
      bookings.set(copy.id, copy);
      bookingsByReference.set(copy.reference, copy);
      return { ...copy };
    },

    async getBookingByReference(reference) {
      const booking = bookingsByReference.get(reference);
      return booking ? { ...booking } : null;
    },

    async updateBooking(booking) {
      const copy = { ...booking };
      bookings.set(copy.id, copy);
      bookingsByReference.set(copy.reference, copy);
      return { ...copy };
    },

    async listBookings() {
      return Array.from(bookings.values(), (b) => ({ ...b }));
    },
  };
}