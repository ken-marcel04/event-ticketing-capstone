export function createMemoryRepository() {
  const users = new Map();
  const events = new Map();
  const tiers = new Map();
  const bookings = new Map();

  return {
    // Users
    async createUser(user) {
      users.set(user.id, { ...user });
      return { ...user };
    },

    async getUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email === email) return { ...u };
      }
      return null;
    },

    async getUserById(userId) {
      const u = users.get(userId);
      return u ? { ...u } : null;
    },

    // Events
    async createEvent(event) {
      events.set(event.id, { ...event });
      return { ...event };
    },

    async getEventById(eventId) {
      const e = events.get(eventId);
      return e ? { ...e } : null;
    },

    async updateEvent(event) {
      events.set(event.id, { ...event });
      return { ...event };
    },

    async listEvents() {
      return [...events.values()].map((e) => ({ ...e }));
    },

    // Tiers
    async createTier(tier) {
      tiers.set(tier.id, { ...tier });
      return { ...tier };
    },

    async getTierById(tierId) {
      const t = tiers.get(tierId);
      return t ? { ...t } : null;
    },

    async updateTier(tier) {
      tiers.set(tier.id, { ...tier });
      return { ...tier };
    },

    async listTiersByEventId(eventId) {
      return [...tiers.values()]
        .filter((t) => t.eventId === eventId)
        .map((t) => ({ ...t }));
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
      bookings.set(booking.reference, { ...booking });
      return { ...booking };
    },

    async getBookingByReference(reference) {
      const b = bookings.get(reference);
      return b ? { ...b } : null;
    },

    async listBookingsByUserId(userId) {
      return [...bookings.values()]
        .filter((b) => b.userId === userId)
        .map((b) => ({ ...b }));
    },

    async updateBooking(booking) {
      bookings.set(booking.reference, { ...booking });
      return { ...booking };
    },

    async listBookings() {
      return Array.from(bookings.values(), (b) => ({ ...b }));
    },

    async atomicCheckIn(reference, checkedInAt) {
      const booking = bookings.get(reference);
      if (!booking || booking.status !== 'paid') return null;
      booking.status = 'checked_in';
      booking.checkedInAt = checkedInAt;
      return { ...booking };
    },
  };
}