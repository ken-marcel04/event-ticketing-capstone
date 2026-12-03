import {
  canSubmitPayment,
  createBooking,
  getEvent,
  latestBookingForEvent,
  pay,
  readSelection,
  saveSelection,
} from '../api.js';
import { el } from '../ui.js';
import { formatMoney, formatWhen, statusLabel } from '../format.js';
import { formatCountdown, remainingHoldMs } from '../hold.js';
import {
  MAX_TICKETS_PER_BOOKING,
  bookingTotalCents,
  isSoldOut,
  quantityIssue,
  seatsLeft,
} from '../bookingRules.js';
import { mountShell } from '../shell.js';

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
const eventId = params.get('id');
const freshVisit = params.get('new') === '1';

const state = {
  event: null,
  tierId: null,
  booking: null,
  processing: false,
  holding: false,
  expired: false,
  timer: 0,
};

const ui = {};

function stopCountdown() {
  window.clearInterval(state.timer);
  state.timer = 0;
}

function summaryList(details) {
  const rows = [
    ['Event', details.eventTitle || state.event.title],
    ['Date', formatWhen(state.event.startsAt)],
    ['City', state.event.city],
    ['Venue', state.event.venue || 'Venue to be confirmed'],
    ['Tier', details.tierName],
    ['Quantity', String(details.quantity)],
    ['Total', formatMoney(details.amountCents)],
  ];
  if (details.reference) rows.push(['Reference', details.reference]);
  if (details.status) rows.push(['Status', statusLabel(details.status)]);
  return el('dl', { className: 'summary' }, rows.map(([term, value]) => (
    el('div', {}, [el('dt', { text: term }), el('dd', { text: value })])
  )));
}

function currentTier() {
  return state.event?.tiers.find((tier) => tier.id === state.tierId) ?? null;
}

function parsedQuantity() {
  const raw = ui.quantity.value.trim();
  if (!/^-?\d+$/.test(raw)) return Number.NaN;
  return Number(raw);
}

function remember(step) {
  saveSelection({
    eventId: state.event.id,
    tierId: state.tierId,
    quantityText: ui.quantity.value,
    step,
  });
}

function syncQuantityUi() {
  const tier = currentTier();
  if (!tier || isSoldOut(tier)) {
    ui.review.disabled = true;
    ui.minus.disabled = true;
    ui.plus.disabled = true;
    ui.quantity.disabled = !tier;
    ui.total.textContent = 'Total: —';
    ui.qtyError.textContent = tier
      ? `${tier.name} is sold out`
      : (state.event.tiers.length ? 'Every ticket tier is sold out.' : 'No tickets are on sale for this event.');
    ui.qtyError.hidden = false;
    ui.hint.textContent = tier ? `${tier.name} is sold out and cannot be booked.` : '';
    ui.quantity.setAttribute('aria-invalid', 'true');
    return false;
  }
  const max = Math.min(MAX_TICKETS_PER_BOOKING, seatsLeft(tier));
  ui.quantity.disabled = false;
  ui.minus.disabled = false;
  ui.plus.disabled = false;
  ui.quantity.max = String(max);
  ui.hint.textContent = `${seatsLeft(tier)} seat(s) left in ${tier.name}. You can book up to ${max}.`;
  const quantity = parsedQuantity();
  const issue = quantityIssue(quantity, tier);
  if (issue) {
    ui.qtyError.textContent = issue.message;
    ui.qtyError.hidden = false;
    ui.quantity.setAttribute('aria-invalid', 'true');
    ui.review.disabled = true;
    ui.total.textContent = 'Total: —';
    return false;
  }
  ui.qtyError.textContent = '';
  ui.qtyError.hidden = true;
  ui.quantity.setAttribute('aria-invalid', 'false');
  ui.review.disabled = false;
  ui.total.textContent = `Total: ${formatMoney(bookingTotalCents(tier.priceCents, quantity))}`;
  return true;
}

function renderTiers() {
  const legend = el('legend', { text: 'Ticket tier' });
  ui.tiers.replaceChildren(legend);
  if (state.event.tiers.length === 0) {
    ui.tiers.append(el('p', { text: 'No tickets are on sale for this event.' }));
    return;
  }
  for (const tier of state.event.tiers) {
    const soldOut = isSoldOut(tier);
    const id = `tier-${tier.id}`;
    ui.tiers.append(el('label', { className: soldOut ? 'tier sold-out' : 'tier', htmlFor: id }, [
      el('input', {
        type: 'radio',
        name: 'tier',
        id,
        value: tier.id,
        checked: tier.id === state.tierId,
        disabled: soldOut,
      }),
      el('span', { className: 'tier-name', text: tier.name }),
      el('span', { className: 'tier-price', text: formatMoney(tier.priceCents) }),
      el('span', { className: soldOut ? 'tier-seats sold' : 'tier-seats', text: soldOut ? 'Sold out' : `${tier.seatsLeft} left` }),
    ]));
  }
}

function showChoose() {
  ui.choose.hidden = false;
  ui.reviewSection.hidden = true;
  ui.paySection.hidden = true;
  ui.done.hidden = true;
  syncQuantityUi();
}

function showReview() {
  if (!syncQuantityUi()) return;
  const tier = currentTier();
  const quantity = parsedQuantity();
  ui.reviewSummary.replaceChildren(summaryList({
    tierName: tier.name,
    quantity,
    amountCents: bookingTotalCents(tier.priceCents, quantity),
  }));
  ui.reviewSection.hidden = false;
  ui.paySection.hidden = true;
  ui.done.hidden = true;
  ui.reviewHeading.focus();
  remember('review');
}

function syncPayButton() {
  if (!state.booking) {
    ui.payButton.disabled = true;
    return;
  }
  const allowed = canSubmitPayment({
    status: state.booking.status,
    processing: state.processing,
    remainingMs: remainingHoldMs(state.booking.holdExpiresAt),
  });
  ui.payButton.disabled = !allowed;
}

function tick() {
  if (!state.booking || ui.paySection.hidden) return;
  const remaining = remainingHoldMs(state.booking.holdExpiresAt);
  if (remaining <= 0) {
    ui.countdown.textContent = 'Seat hold expired';
    if (!state.expired) {
      state.expired = true;
      ui.payError.hidden = false;
      ui.payError.textContent = 'The seat hold has expired. Reset demo data in the footer to release the seats and book again.';
    }
    syncPayButton();
    return;
  }
  ui.countdown.textContent = `Seats held for ${formatCountdown(remaining)}`;
}

function startCountdown() {
  stopCountdown();
  tick();
  state.timer = window.setInterval(tick, 1000);
}

function showCheckout(booking) {
  state.booking = booking;
  state.expired = false;
  state.processing = false;
  ui.choose.hidden = true;
  ui.reviewSection.hidden = true;
  ui.paySection.hidden = false;
  ui.done.hidden = true;
  ui.payError.textContent = '';
  ui.payError.hidden = true;
  ui.processing.textContent = '';
  ui.paySummary.replaceChildren(summaryList(booking));
  syncPayButton();
  startCountdown();
  ui.payHeading.focus();
}

function showDone(booking) {
  stopCountdown();
  state.booking = booking;
  state.processing = false;
  ui.choose.hidden = true;
  ui.reviewSection.hidden = true;
  ui.paySection.hidden = true;
  ui.done.hidden = false;
  ui.doneSummary.replaceChildren(summaryList(booking));
  ui.reference.textContent = booking.reference;
  ui.doneHeading.focus();
}

function stepQuantity(delta) {
  const tier = currentTier();
  if (!tier || isSoldOut(tier)) return;
  const max = Math.min(MAX_TICKETS_PER_BOOKING, seatsLeft(tier));
  const current = parsedQuantity();
  const base = Number.isInteger(current) ? current : 1;
  const next = Math.min(max, Math.max(1, base + delta));
  ui.quantity.value = String(next);
  syncQuantityUi();
  remember('choose');
}

async function reloadEvent() {
  state.event = await getEvent(state.event.id);
  const stillThere = state.event.tiers.some((tier) => tier.id === state.tierId && !isSoldOut(tier));
  if (!stillThere) {
    const next = state.event.tiers.find((tier) => !isSoldOut(tier));
    state.tierId = next ? next.id : null;
  }
  renderTiers();
  syncQuantityUi();
}

async function onHold() {
  if (state.holding || !syncQuantityUi()) return;
  state.holding = true;
  ui.hold.disabled = true;
  ui.pageAlert.textContent = '';
  ui.pageAlert.hidden = true;
  try {
    const booking = await createBooking({
      tierId: state.tierId,
      quantity: parsedQuantity(),
    });
    showCheckout(booking);
  } catch (error) {
    if (!error || !error.code) console.error(error);
    ui.pageAlert.hidden = false;
    ui.pageAlert.textContent = error.message || 'Those seats could not be held.';
    try {
      await reloadEvent();
    } catch (reloadError) {
      console.error(reloadError);
    }
  } finally {
    state.holding = false;
    ui.hold.disabled = false;
  }
}

async function onPay(event) {
  event.preventDefault();
  if (!state.booking || state.processing) return;
  const allowed = canSubmitPayment({
    status: state.booking.status,
    processing: false,
    remainingMs: remainingHoldMs(state.booking.holdExpiresAt),
  });
  if (!allowed) {
    syncPayButton();
    return;
  }
  state.processing = true;
  syncPayButton();
  ui.payError.textContent = '';
  ui.payError.hidden = true;
  ui.processing.textContent = 'Processing mock payment…';
  try {
    const paid = await pay(state.booking.reference, {
      mockResult: ui.mockResult.value,
      delayMs: 700,
    });
    await saveSelection(null);
    showDone(paid);
  } catch (error) {
    if (!error || !error.code) console.error(error);
    state.processing = false;
    ui.payError.hidden = false;
    ui.payError.textContent = error.message || 'The payment could not be completed.';
    syncPayButton();
  } finally {
    ui.processing.textContent = '';
  }
}

function build(event) {
  state.event = event;
  const available = event.tiers.find((tier) => !isSoldOut(tier));
  state.tierId = available ? available.id : null;

  ui.pageAlert = el('p', { className: 'alert', role: 'alert', hidden: true });
  ui.tiers = el('fieldset', { className: 'tiers' });
  ui.quantity = el('input', {
    id: 'quantity',
    type: 'number',
    inputMode: 'numeric',
    name: 'quantity',
    min: '1',
    step: '1',
    value: '1',
    'aria-describedby': 'qty-error qty-hint',
  });
  ui.minus = el('button', { type: 'button', className: 'secondary', text: '−', 'aria-label': 'Decrease quantity' });
  ui.plus = el('button', { type: 'button', className: 'secondary', text: '+', 'aria-label': 'Increase quantity' });
  ui.qtyError = el('p', { id: 'qty-error', className: 'alert', role: 'status', hidden: true });
  ui.hint = el('p', { id: 'qty-hint', className: 'hint' });
  ui.total = el('p', { className: 'total', text: 'Total: —' });
  ui.review = el('button', { type: 'submit', className: 'button', text: 'Review booking' });
  ui.choose = el('form', { id: 'ticket-form', novalidate: true }, [
    ui.tiers,
    el('div', { className: 'field' }, [
      el('label', { htmlFor: 'quantity', text: 'Quantity' }),
      el('div', { className: 'quantity' }, [ui.minus, ui.quantity, ui.plus]),
      ui.qtyError,
      ui.hint,
    ]),
    ui.total,
    ui.review,
  ]);

  ui.reviewHeading = el('h2', { tabIndex: -1, text: 'Review your booking' });
  ui.reviewSummary = el('div');
  ui.hold = el('button', { type: 'button', className: 'button', text: 'Hold seats and continue to checkout' });
  const back = el('button', { type: 'button', className: 'secondary', text: 'Back to tickets' });
  ui.reviewSection = el('section', { className: 'panel', hidden: true }, [
    ui.reviewHeading,
    el('p', { text: 'Check the tier, quantity and total before the seats are held.' }),
    ui.reviewSummary,
    el('div', { className: 'actions' }, [back, ui.hold]),
  ]);

  ui.payHeading = el('h2', { tabIndex: -1, text: 'Checkout' });
  ui.paySummary = el('div');
  ui.countdown = el('p', { className: 'countdown', role: 'timer' });
  ui.mockResult = el('select', { id: 'mock-result', name: 'mockResult' }, [
    el('option', { value: 'approved', text: 'Approved test card', selected: true }),
    el('option', { value: 'declined', text: 'Declined test card' }),
  ]);
  ui.processing = el('p', { className: 'hint', role: 'status' });
  ui.payError = el('p', { className: 'alert', role: 'alert', hidden: true });
  ui.payButton = el('button', { type: 'submit', className: 'button', text: 'Pay with mock card' });
  ui.paySection = el('section', { className: 'panel', hidden: true }, [
    ui.payHeading,
    el('p', { text: 'No bank card number is collected. This payment is simulated.' }),
    ui.paySummary,
    ui.countdown,
    el('form', { id: 'pay-form', novalidate: true }, [
      el('div', { className: 'field' }, [
        el('label', { htmlFor: 'mock-result', text: 'Mock card' }),
        ui.mockResult,
      ]),
      ui.processing,
      ui.payError,
      ui.payButton,
    ]),
  ]);

  ui.doneHeading = el('h2', { tabIndex: -1, text: 'Booking confirmed' });
  ui.reference = el('p', { className: 'reference' });
  ui.doneSummary = el('div');
  ui.done = el('section', { className: 'panel', hidden: true }, [
    ui.doneHeading,
    el('p', { text: 'Your mock payment succeeded. Keep this booking reference.' }),
    ui.reference,
    ui.doneSummary,
    el('div', { className: 'actions' }, [
      el('a', { className: 'button', href: '/', text: 'All events' }),
      el('a', { className: 'button secondary', href: `/event.html?id=${encodeURIComponent(event.id)}&new=1`, text: 'Book more tickets' }),
    ]),
  ]);

  const description = event.description ? el('p', { className: 'lede', text: event.description }) : null;
  app.replaceChildren(
    el('p', { className: 'back' }, [el('a', { href: '/', text: 'All events' })]),
    el('article', {}, [
      el('header', { className: 'event-header' }, [
        el('h1', { text: event.title }),
        description,
        el('dl', { className: 'facts' }, [
          fact('Date', formatWhen(event.startsAt)),
          fact('City', event.city),
          fact('Venue', event.venue || 'Venue to be confirmed'),
        ]),
      ]),
      ui.pageAlert,
      ui.choose,
      ui.reviewSection,
      ui.paySection,
      ui.done,
    ]),
  );

  renderTiers();
  ui.choose.addEventListener('submit', (submitEvent) => {
    submitEvent.preventDefault();
    showReview();
  });
  ui.choose.addEventListener('change', (changeEvent) => {
    if (changeEvent.target.name !== 'tier') return;
    state.tierId = changeEvent.target.value;
    syncQuantityUi();
    remember('choose');
  });
  ui.quantity.addEventListener('input', () => {
    syncQuantityUi();
    remember('choose');
  });
  ui.minus.addEventListener('click', () => stepQuantity(-1));
  ui.plus.addEventListener('click', () => stepQuantity(1));
  back.addEventListener('click', () => {
    showChoose();
    remember('choose');
    ui.review.focus();
  });
  ui.hold.addEventListener('click', onHold);
  ui.paySection.querySelector('#pay-form').addEventListener('submit', onPay);
  document.title = `${event.title} · Event Ticketing`;
}

function fact(term, value) {
  return el('div', {}, [el('dt', { text: term }), el('dd', { text: value })]);
}

function showLoadError(message) {
  app.replaceChildren(
    el('p', { className: 'alert', role: 'alert', text: message }),
    el('p', {}, [el('a', { href: '/', text: 'Back to events' })]),
  );
}

async function restoreOrChoose() {
  if (!freshVisit) {
    const existing = await latestBookingForEvent(state.event.id);
    if (existing?.status === 'pending') {
      showCheckout(existing);
      return;
    }
    if (existing?.status === 'paid') {
      showDone(existing);
      return;
    }
    const saved = await readSelection(state.event.id);
    if (saved && state.event.tiers.some((tier) => tier.id === saved.tierId)) {
      const savedTier = state.event.tiers.find((tier) => tier.id === saved.tierId);
      if (savedTier && !isSoldOut(savedTier)) state.tierId = saved.tierId;
      if (typeof saved.quantityText === 'string') ui.quantity.value = saved.quantityText;
      renderTiers();
      if (saved.step === 'review') showReview();
      else showChoose();
      return;
    }
  }
  showChoose();
}

async function init() {
  mountShell();
  window.addEventListener('pagehide', stopCountdown);
  if (!eventId) {
    showLoadError('Choose an event from the list.');
    return;
  }
  try {
    const event = await getEvent(eventId);
    build(event);
    await restoreOrChoose();
  } catch (error) {
    if (!error || !error.code) console.error(error);
    showLoadError(error.code === 'NOT_FOUND' ? 'That event is not available.' : (error.message || 'The event could not be loaded.'));
  }
}

init();
