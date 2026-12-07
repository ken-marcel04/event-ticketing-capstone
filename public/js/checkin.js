import { getUser, renderAuthNav } from '/js/session.js';
import { checkInTicket } from '/js/api.js';

renderAuthNav(document.getElementById('auth-nav'));

const form = document.getElementById('checkin-form');
const tokenInput = document.getElementById('ticket-token');
const eventInput = document.getElementById('event-id');
const resultEl = document.getElementById('checkin-result');

const user = getUser();
if (!user || user.role !== 'staff') {
  resultEl.style.color = '#b91c1c';
  resultEl.textContent = 'Staff login required to scan tickets.';
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  resultEl.style.color = '#374151';
  resultEl.textContent = 'Checking ticket...';

  try {
    const res = await checkInTicket({
      token: tokenInput.value.trim(),
      eventId: eventInput.value.trim(),
    });
    resultEl.style.color = '#15803d';
    resultEl.textContent = `ADMITTED — Ref: ${res.reference} (Checked in at ${res.checkedInAt})`;
    tokenInput.value = '';
  } catch (err) {
    resultEl.style.color = '#b91c1c';
    resultEl.textContent = `REJECTED — ${err.message || 'Invalid ticket'}`;
  }
});