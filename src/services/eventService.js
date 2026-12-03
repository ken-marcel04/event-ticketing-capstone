import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { seatsLeft } from '../domain/inventory.js';
import { searchEvents } from '../domain/eventSearch.js';

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('VALIDATION', `${field} is required`);
  }
  return value.trim();
}

function requireWholeNumber(value, field, min) {
  if (!Number.isInteger(value) || value < min) {
    throw new DomainError('VALIDATION', `${field} must be a whole number of at least ${min}`);
  }
  return value;
}

export function createEventService(repo) {
  return {
    async createEvent(organizerId, { title, city, venue = '', startsAt } = {}) {
      requireText(organizerId, 'organizerId');
      const date = new Date(startsAt);
      if (Number.isNaN(date.getTime())) {
        throw new DomainError('VALIDATION', 'startsAt must be a valid date');
      }

      const event = {
        id: newId(),
        organizerId: organizerId.trim(),
        title: requireText(title, 'Title'),
        city: requireText(city, 'City'),
        venue: String(venue ?? '').trim(),
        startsAt: date.toISOString(),
        status: 'draft',
      };

      return repo.createEvent(event);
    },

    async addTier(eventId, { name, priceCents, capacity } = {}) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }

      const tier = {
        id: newId(),
        eventId,
        name: requireText(name, 'Tier name'),
        priceCents: requireWholeNumber(priceCents, 'priceCents', 0),
        capacity: requireWholeNumber(capacity, 'capacity', 1),
        sold: 0,
      };

      return repo.createTier(tier);
    },

    async publishEvent(eventId) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }

      const tiers = await repo.listTiersByEventId(eventId);
      if (tiers.length === 0) {
        throw new DomainError('INVALID_STATE', 'Cannot publish an event with no ticket tiers');
      }

      event.status = 'published';
      return repo.updateEvent(event);
    },

    async unpublishEvent(eventId) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }

      event.status = 'draft';
      return repo.updateEvent(event);
    },

    async listPublishedEvents(criteria = {}, sortBy = 'date') {
      const allEvents = await repo.listEvents();
      const published = allEvents.filter((e) => e.status === 'published');

      const summaries = [];
      for (const event of published) {
        const tiers = await repo.listTiersByEventId(event.id);
        const minPriceCents =
          tiers.length > 0 ? Math.min(...tiers.map((t) => t.priceCents)) : null;
        const totalSeatsLeft = tiers.reduce((sum, t) => sum + seatsLeft(t), 0);

        summaries.push({
          id: event.id,
          organizerId: event.organizerId,
          title: event.title,
          city: event.city,
          venue: event.venue,
          startsAt: event.startsAt,
          status: event.status,
          minPriceCents,
          seatsLeft: totalSeatsLeft,
        });
      }

      return searchEvents(summaries, criteria, sortBy);
    },
  };
}
