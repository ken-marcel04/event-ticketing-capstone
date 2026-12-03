import { el } from '../ui.js';
import { formatMoney, formatWhen, placeLabel } from '../format.js';
import { availabilityLabel } from '../bookingRules.js';

export function eventCard(event) {
  const href = `/event.html?id=${encodeURIComponent(event.id)}`;
  const price = event.cheapestPriceCents == null
    ? 'Price not set'
    : `From ${formatMoney(event.cheapestPriceCents)}`;
  const soldOut = event.tiers.length > 0 && event.seatsLeft <= 0;
  return el('article', { className: 'card' }, [
    el('div', { className: 'card-body' }, [
      el('p', { className: 'eyebrow', text: placeLabel(event) }),
      el('h2', { className: 'card-title', text: event.title }),
      event.description ? el('p', { text: event.description }) : null,
      el('p', { className: 'when', text: formatWhen(event.startsAt) }),
    ]),
    el('div', { className: 'card-side' }, [
      el('p', { className: 'price', text: price }),
      el('p', { className: soldOut ? 'seats sold' : 'seats', text: availabilityLabel(event) }),
      el('a', {
        className: 'button',
        href,
        text: 'View tickets',
        'aria-label': `View tickets for ${event.title}`,
      }),
    ]),
  ]);
}
