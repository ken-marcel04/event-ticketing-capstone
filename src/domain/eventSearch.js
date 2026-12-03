import { DomainError } from './errors.js';
import { mergeSort } from './sorting.js';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_SORTS = new Set(['date', 'price', 'availability']);

function parseDateBound(value, field, endOfDay = false) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new DomainError('VALIDATION', `${field} must be a valid date`);
  }
  const trimmed = value.trim();
  const isoString =
    endOfDay && DATE_ONLY_REGEX.test(trimmed)
      ? `${trimmed}T23:59:59.999Z`
      : trimmed;

  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) {
    throw new DomainError('VALIDATION', `${field} must be a valid date`);
  }
  return ms;
}

export function filterEvents(summaries, criteria = {}) {
  const { q, city, from, to, maxPriceCents, onlyAvailable } = criteria;

  const fromMs = from !== undefined && from !== '' ? parseDateBound(from, 'from', false) : null;
  const toMs = to !== undefined && to !== '' ? parseDateBound(to, 'to', true) : null;

  if (maxPriceCents !== undefined && maxPriceCents !== null) {
    if (!Number.isInteger(maxPriceCents) || maxPriceCents < 0) {
      throw new DomainError('VALIDATION', 'maxPriceCents must be a whole number of at least 0');
    }
  }

  const queryText = typeof q === 'string' && q.trim() !== '' ? q.trim().toLowerCase() : null;
  const cityText = typeof city === 'string' && city.trim() !== '' ? city.trim().toLowerCase() : null;

  return summaries.filter((event) => {
    if (queryText) {
      const titleMatch = event.title.toLowerCase().includes(queryText);
      const venueMatch = (event.venue || '').toLowerCase().includes(queryText);
      if (!titleMatch && !venueMatch) return false;
    }

    if (cityText && event.city.toLowerCase() !== cityText) {
      return false;
    }

    const eventMs = Date.parse(event.startsAt);
    if (fromMs !== null && eventMs < fromMs) return false;
    if (toMs !== null && eventMs > toMs) return false;

    if (maxPriceCents !== undefined && maxPriceCents !== null) {
      if (event.minPriceCents === null || event.minPriceCents > maxPriceCents) {
        return false;
      }
    }

    if (onlyAvailable && event.seatsLeft <= 0) {
      return false;
    }

    return true;
  });
}

function compareTies(a, b) {
  const titleCompare = a.title.localeCompare(b.title);
  if (titleCompare !== 0) return titleCompare;
  return a.id.localeCompare(b.id);
}

export function sortEvents(summaries, sortBy = 'date') {
  if (!VALID_SORTS.has(sortBy)) {
    throw new DomainError('VALIDATION', `Unknown sortBy option: ${sortBy}`);
  }

  return mergeSort(summaries, (a, b) => {
    let diff = 0;

    if (sortBy === 'date') {
      diff = Date.parse(a.startsAt) - Date.parse(b.startsAt);
    } else if (sortBy === 'price') {
      const aHasPrice = a.minPriceCents !== null;
      const bHasPrice = b.minPriceCents !== null;
      if (aHasPrice && !bHasPrice) return -1;
      if (!aHasPrice && bHasPrice) return 1;
      if (aHasPrice && bHasPrice) {
        diff = a.minPriceCents - b.minPriceCents;
      }
    } else if (sortBy === 'availability') {
      diff = b.seatsLeft - a.seatsLeft;
    }

    if (diff !== 0) return diff;
    return compareTies(a, b);
  });
}

export function searchEvents(summaries, criteria = {}, sortBy = 'date') {
  const filtered = filterEvents(summaries, criteria);
  return sortEvents(filtered, sortBy);
}