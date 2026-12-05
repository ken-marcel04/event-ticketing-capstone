import { AppError } from './errors.js';

// Stable merge sort. Equal items keep their original order.
// Returns a new array and does not modify the one it was given.
export function mergeSort(items, compare) {
  if (!Array.isArray(items)) {
    throw new AppError('VALIDATION', 'items must be an array');
  }
  if (typeof compare !== 'function') {
    throw new AppError('VALIDATION', 'compare must be a function');
  }
  return sortCopy(items, compare);
}

function sortCopy(items, compare) {
  if (items.length <= 1) return items.slice();
  const mid = Math.floor(items.length / 2);
  const left = sortCopy(items.slice(0, mid), compare);
  const right = sortCopy(items.slice(mid), compare);
  const merged = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (compare(left[i], right[j]) <= 0) merged.push(left[i++]);
    else merged.push(right[j++]);
  }
  return merged.concat(left.slice(i), right.slice(j));
}

function optionalText(value, field) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string') {
    throw new AppError('VALIDATION', `${field} must be text`);
  }
  return value.trim();
}

function isRealDate(value) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  }
  return !Number.isNaN(Date.parse(value));
}

// A date-only value covers that whole UTC day. A full timestamp is exact.
function boundaryTime(value, end) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    if (end) return Date.UTC(year, month - 1, day, 23, 59, 59, 999);
    return Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  }
  return Date.parse(value);
}

function tieBreak(a, b) {
  const byTitle = a.title.localeCompare(b.title);
  if (byTitle !== 0) return byTitle;
  return String(a.id).localeCompare(String(b.id));
}

function timeValue(event) {
  const time = Date.parse(event.startsAt);
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

function compareDate(a, b) {
  const diff = timeValue(a) - timeValue(b);
  if (diff !== 0) return diff;
  return tieBreak(a, b);
}

function comparePrice(a, b) {
  const aPrice = a.cheapestPriceCents;
  const bPrice = b.cheapestPriceCents;
  if (aPrice == null && bPrice == null) return tieBreak(a, b);
  if (aPrice == null) return 1;
  if (bPrice == null) return -1;
  if (aPrice !== bPrice) return aPrice - bPrice;
  return tieBreak(a, b);
}

function compareAvailability(a, b) {
  const diff = (b.seatsLeft ?? 0) - (a.seatsLeft ?? 0);
  if (diff !== 0) return diff;
  return tieBreak(a, b);
}

const SORTERS = {
  date: compareDate,
  price: comparePrice,
  availability: compareAvailability,
};

export function filterEvents(summaries, criteria = {}) {
  if (!Array.isArray(summaries)) {
    throw new AppError('VALIDATION', 'events must be an array');
  }
  const q = optionalText(criteria.q, 'q').toLowerCase();
  const city = optionalText(criteria.city, 'city').toLowerCase();
  const from = optionalText(criteria.from, 'from');
  const to = optionalText(criteria.to, 'to');
  if (from && !isRealDate(from)) {
    throw new AppError('VALIDATION', 'from must be a valid date');
  }
  if (to && !isRealDate(to)) {
    throw new AppError('VALIDATION', 'to must be a valid date');
  }
  const { maxPriceCents, onlyAvailable } = criteria;
  if (maxPriceCents != null && maxPriceCents !== '') {
    if (!Number.isInteger(maxPriceCents) || maxPriceCents < 0) {
      throw new AppError('VALIDATION', 'maxPriceCents must be a whole number of kobo');
    }
  }
  if (onlyAvailable != null && onlyAvailable !== false && onlyAvailable !== true) {
    throw new AppError('VALIDATION', 'onlyAvailable must be true or false');
  }
  const hasMax = maxPriceCents != null && maxPriceCents !== '';
  const fromTime = from ? boundaryTime(from, false) : null;
  const toTime = to ? boundaryTime(to, true) : null;

  return summaries.filter((event) => {
    if (q) {
      const title = String(event.title || '').toLowerCase();
      const venue = String(event.venue || '').toLowerCase();
      if (!title.includes(q) && !venue.includes(q)) return false;
    }
    if (city && String(event.city || '').toLowerCase() !== city) return false;
    const starts = Date.parse(event.startsAt);
    if (fromTime != null && starts < fromTime) return false;
    if (toTime != null && starts > toTime) return false;
    if (hasMax) {
      if (event.cheapestPriceCents == null) return false;
      if (event.cheapestPriceCents > maxPriceCents) return false;
    }
    if (onlyAvailable === true && !(event.seatsLeft > 0)) return false;
    return true;
  });
}

export function sortEvents(summaries, sortBy) {
  if (!Array.isArray(summaries)) {
    throw new AppError('VALIDATION', 'events must be an array');
  }
  const compare = SORTERS[sortBy];
  if (!compare) {
    throw new AppError('VALIDATION', 'sortBy must be date, price or availability');
  }
  return mergeSort(summaries, compare);
}

export function searchEvents(summaries, criteria = {}, sortBy = 'date') {
  return sortEvents(filterEvents(summaries, criteria), sortBy);
}
