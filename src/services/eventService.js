import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { filterEvents } from '../domain/eventSearch.js';
import { mergeSort } from '../domain/sorting.js';

export function createEventService(repo) {
  async function attachSummaries(eventList) {
    const results = [];
    for (const event of eventList) {
      const tiers = await repo.listTiersByEventId(event.id);
      const minPriceCents =
        tiers.length > 0 ? Math.min(...tiers.map((t) => t.priceCents)) : null;
      const seatsLeft = tiers.reduce((sum, t) => sum + Math.max(0, t.capacity - t.sold), 0);
      results.push({ ...event, tiers, minPriceCents, seatsLeft });
    }
    return results;
  }

  return {
    async createEvent(organizerId, { title, city, venue = '', startsAt } = {}) {
      if (typeof title !== 'string' || title.trim() === '') {
        throw new DomainError('VALIDATION', 'title is required');
      }
      if (typeof city !== 'string' || city.trim() === '') {
        throw new DomainError('VALIDATION', 'city is required');
      }
      if (!startsAt || Number.isNaN(Date.parse(startsAt))) {
        throw new DomainError('VALIDATION', 'startsAt must be a valid ISO date');
      }

      const event = {
        id: newId(),
        organizerId,
        title: title.trim(),
        city: city.trim(),
        venue: typeof venue === 'string' ? venue.trim() : '',
        startsAt,
        status: 'draft',
      };

      return repo.createEvent(event);
    },

    async addTier(eventId, { name, priceCents, capacity } = {}, organizerId = null) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      if (organizerId && event.organizerId !== organizerId) {
        throw new DomainError('FORBIDDEN', 'You can only add tiers to your own events');
      }

      if (typeof name !== 'string' || name.trim() === '') {
        throw new DomainError('VALIDATION', 'Tier name is required');
      }
      if (!Number.isInteger(priceCents) || priceCents < 0) {
        throw new DomainError('VALIDATION', 'priceCents must be a whole integer >= 0');
      }
      if (!Number.isInteger(capacity) || capacity < 1) {
        throw new DomainError('VALIDATION', 'capacity must be a whole integer >= 1');
      }

      const tier = {
        id: newId(),
        eventId: event.id,
        name: name.trim(),
        priceCents,
        capacity,
        sold: 0,
      };

      return repo.createTier(tier);
    },

    async publishEvent(eventId, organizerId = null) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      if (organizerId && event.organizerId !== organizerId) {
        throw new DomainError('FORBIDDEN', 'You can only publish your own events');
      }

      const tiers = await repo.listTiersByEventId(eventId);
      if (tiers.length === 0) {
        throw new DomainError('INVALID_STATE', 'Cannot publish an event with no ticket tiers');
      }

      event.status = 'published';
      return repo.updateEvent(event);
    },

    async unpublishEvent(eventId, organizerId = null) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      if (organizerId && event.organizerId !== organizerId) {
        throw new DomainError('FORBIDDEN', 'You can only unpublish your own events');
      }

      event.status = 'draft';
      return repo.updateEvent(event);
    },

    async getEventWithTiers(eventId) {
      const event = await repo.getEventById(eventId);
      if (!event) {
        throw new DomainError('NOT_FOUND', 'Event not found');
      }
      const tiers = await repo.listTiersByEventId(eventId);
      return {
        ...event,
        tiers: tiers.map((t) => ({
          ...t,
          seatsLeft: Math.max(0, t.capacity - t.sold),
        })),
      };
    },

    async listOrganizerEvents(organizerId) {
      const all = await repo.listEvents();
      const mine = all.filter((e) => e.organizerId === organizerId);
      return attachSummaries(mine);
    },

    async searchPublishedEvents(criteria = {}, sortBy = 'date') {
      const all = await repo.listEvents();
      const published = all.filter((e) => e.status === 'published');
      const withSummaries = await attachSummaries(published);
      const filtered = filterEvents(withSummaries, criteria);

      return mergeSort(filtered, (a, b) => {
        if (sortBy === 'price') {
          const pa = a.minPriceCents ?? Number.POSITIVE_INFINITY;
          const pb = b.minPriceCents ?? Number.POSITIVE_INFINITY;
          if (pa !== pb) return pa - pb;
        } else if (sortBy === 'availability') {
          if (a.seatsLeft !== b.seatsLeft) return b.seatsLeft - a.seatsLeft;
        } else {
          const da = new Date(a.startsAt).getTime();
          const db = new Date(b.startsAt).getTime();
          if (da !== db) return da - db;
        }
        return a.title.localeCompare(b.title);
      });
    },
  };
}