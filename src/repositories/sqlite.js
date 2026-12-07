// SQLite repository using Node's built-in node:sqlite.
// All queries use parameterised placeholders (?) and atomic seat reservation.

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash: row.password_hash,
  };
}

function mapEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    city: row.city,
    venue: row.venue,
    startsAt: row.starts_at,
    status: row.status,
  };
}

function mapTier(row) {
  if (!row) return null;
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
  };
}

function mapBooking(row) {
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    transactionId: row.transaction_id ?? undefined,
    createdAt: row.created_at,
  };
}

export function createSqliteRepository(db) {
  function ensureUser(userId, role = 'attendee') {
    db.prepare(
      'INSERT OR IGNORE INTO users (id, name, email, role, password_hash) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, userId, `${userId}@example.local`, role, '');
  }

  return {
    // Users
    async createUser(user) {
      db.prepare(
        `INSERT INTO users (id, name, email, role, password_hash)
         VALUES (?, ?, ?, ?, ?)`
      ).run(user.id, user.name, user.email, user.role, user.passwordHash);
      return { ...user };
    },

    async getUserByEmail(email) {
      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      return mapUser(row);
    },

    async getUserById(userId) {
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      return mapUser(row);
    },

    // Events
    async createEvent(event) {
      ensureUser(event.organizerId, 'organizer');
      db.prepare(
        `INSERT INTO events (id, organizer_id, title, city, venue, starts_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        event.id,
        event.organizerId,
        event.title,
        event.city,
        event.venue,
        event.startsAt,
        event.status
      );
      return { ...event };
    },

    async getEventById(eventId) {
      const row = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
      return mapEvent(row);
    },

    async updateEvent(event) {
      db.prepare(
        `UPDATE events
         SET title = ?, city = ?, venue = ?, starts_at = ?, status = ?
         WHERE id = ?`
      ).run(event.title, event.city, event.venue, event.startsAt, event.status, event.id);
      return { ...event };
    },

    async listEvents() {
      const rows = db.prepare('SELECT * FROM events').all();
      return rows.map(mapEvent);
    },

    // Tiers
    async createTier(tier) {
      db.prepare(
        `INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
      return { ...tier };
    },

    async getTierById(tierId) {
      const row = db.prepare('SELECT * FROM ticket_tiers WHERE id = ?').get(tierId);
      return mapTier(row);
    },

    async updateTier(tier) {
      db.prepare(
        `UPDATE ticket_tiers
         SET name = ?, price_cents = ?, capacity = ?, sold = ?
         WHERE id = ?`
      ).run(tier.name, tier.priceCents, tier.capacity, tier.sold, tier.id);
      return { ...tier };
    },

    async listTiersByEventId(eventId) {
      const rows = db.prepare('SELECT * FROM ticket_tiers WHERE event_id = ?').all(eventId);
      return rows.map(mapTier);
    },

    async reserveSeats(tierId, quantity) {
      const result = db
        .prepare(
          `UPDATE ticket_tiers
           SET sold = sold + ?
           WHERE id = ? AND sold + ? <= capacity`
        )
        .run(quantity, tierId, quantity);
      return result.changes === 1;
    },

    async releaseSeats(tierId, quantity) {
      db.prepare(
        `UPDATE ticket_tiers
         SET sold = sold - ?
         WHERE id = ? AND sold >= ?`
      ).run(quantity, tierId, quantity);
    },

    // Bookings
    async createBooking(booking) {
      ensureUser(booking.userId, 'attendee');
      db.prepare(
        `INSERT INTO bookings (id, reference, user_id, tier_id, quantity, amount_cents, status, transaction_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        booking.id,
        booking.reference,
        booking.userId,
        booking.tierId,
        booking.quantity,
        booking.amountCents,
        booking.status,
        booking.transactionId ?? null,
        booking.createdAt
      );
      return { ...booking };
    },

    async getBookingByReference(reference) {
      const row = db.prepare('SELECT * FROM bookings WHERE reference = ?').get(reference);
      return mapBooking(row);
    },

    async listBookingsByUserId(userId) {
      const rows = db
        .prepare('SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC')
        .all(userId);
      return rows.map(mapBooking);
    },

    async updateBooking(booking) {
      db.prepare(
        `UPDATE bookings
         SET status = ?, transaction_id = ?
         WHERE id = ?`
      ).run(booking.status, booking.transactionId ?? null, booking.id);
      return { ...booking };
    },
    async listBookings() {
  const rows = db.prepare('SELECT * FROM bookings').all();
  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    userId: row.user_id,
    tierId: row.tier_id,
    quantity: row.quantity,
    amountCents: row.amount_cents,
    status: row.status,
    transactionId: row.transaction_id || undefined,
    createdAt: row.created_at,
  }));
  
},
async atomicCheckIn(reference, checkedInAt) {
      const info = db
        .prepare(
          `UPDATE bookings
           SET status = 'checked_in', checked_in_at = ?
           WHERE reference = ? AND status = 'paid'`
        )
        .run(checkedInAt, reference);

      if (info.changes !== 1) return null;
      return this.getBookingByReference(reference);
    },
  };
}