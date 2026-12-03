import { listEvents } from '../api.js';
import { el } from '../ui.js';
import { nairaToCents } from '../format.js';
import { eventCard } from '../components/eventCard.js';
import { mountShell } from '../shell.js';

const form = document.querySelector('#filters');
const status = document.querySelector('#status');
const errorBox = document.querySelector('#error');
const list = document.querySelector('#events');
const citySelect = document.querySelector('#city');

let requestId = 0;
let citiesReady = false;

function showError(message) {
  errorBox.hidden = false;
  errorBox.textContent = message;
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function readCriteria() {
  const data = new FormData(form);
  return {
    q: String(data.get('q') || ''),
    city: String(data.get('city') || ''),
    from: String(data.get('from') || ''),
    to: String(data.get('to') || ''),
    maxPriceCents: nairaToCents(String(data.get('maxPrice') || '')),
    onlyAvailable: data.get('onlyAvailable') === 'on',
    sortBy: String(data.get('sort') || 'date'),
  };
}

function fillCities(events) {
  if (citiesReady) return;
  const cities = [...new Set(events.map((event) => event.city))].sort((a, b) => a.localeCompare(b));
  for (const city of cities) {
    citySelect.append(el('option', { value: city, text: city }));
  }
  citiesReady = true;
}

function renderEvents(events) {
  if (events.length === 0) {
    list.replaceChildren();
    status.textContent = 'No published events match your search or filters.';
    return;
  }
  status.textContent = events.length === 1 ? '1 event' : `${events.length} events`;
  list.replaceChildren(...events.map((event) => el('li', {}, [eventCard(event)])));
}

async function runSearch() {
  const id = ++requestId;
  clearError();
  status.textContent = 'Loading events…';
  let criteria;
  try {
    criteria = readCriteria();
  } catch (error) {
    if (id !== requestId) return;
    list.replaceChildren();
    status.textContent = '';
    showError(error.message || 'Check the filters and try again.');
    return;
  }
  try {
    const { events } = await listEvents(criteria);
    if (id !== requestId) return;
    if (!criteria.q && !criteria.city && !criteria.from && !criteria.to
      && criteria.maxPriceCents == null && !criteria.onlyAvailable) {
      fillCities(events);
    }
    renderEvents(events);
  } catch (error) {
    if (id !== requestId) return;
    if (!error || !error.code) console.error(error);
    list.replaceChildren();
    status.textContent = '';
    showError(error.message || 'Events could not be loaded.');
  }
}

function scheduleSearch() {
  window.clearTimeout(scheduleSearch.timer);
  scheduleSearch.timer = window.setTimeout(runSearch, 200);
}

async function init() {
  mountShell();
  const { events } = await listEvents({});
  fillCities(events);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    window.clearTimeout(scheduleSearch.timer);
    runSearch();
  });
  form.addEventListener('reset', () => {
    window.clearTimeout(scheduleSearch.timer);
    window.setTimeout(runSearch, 0);
  });
  document.querySelector('#q').addEventListener('input', scheduleSearch);
  for (const id of ['city', 'from', 'to', 'max-price', 'sort', 'only-available']) {
    document.querySelector(`#${id}`).addEventListener('change', () => {
      window.clearTimeout(scheduleSearch.timer);
      runSearch();
    });
  }
  await runSearch();
}

init().catch((error) => {
  console.error(error);
  status.textContent = '';
  showError('Events could not be loaded.');
});
