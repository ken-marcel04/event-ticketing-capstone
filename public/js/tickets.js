import { getUser, renderAuthNav } from '/js/session.js';
import {
  listMyBookings,
  cancelPendingBooking,
  previewRefund,
  listMyWaitlist,
  acceptWaitlistOffer,
} from '/js/api.js';
import * as qrModule from '/js/qr.js';

renderAuthNav(document.getElementById('auth-nav'));
const statusEl = document.getElementById('status-msg');
const listEl = document.getElementById('tickets-list');
const waitlistEl = document.getElementById('waitlist-list');
let countdownTimer = null;

function formatCountdown(expiresAt) {
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return 'Expired';
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

function renderQrInto(container, token) {
  const fn = qrModule.renderQR || qrModule.toSvg || qrModule.default;
  if (typeof fn === 'function') {
    try {
      const out = fn(token);
      if (typeof out === 'string') {
        container.innerHTML = out;
        return;
      }
      if (out instanceof Node) {
        container.appendChild(out);
        return;
      }
    } catch {
      // Fallback below
    }
  }
  container.textContent = token;
}

async function loadAll() {
  if (!getUser()) {
    statusEl.innerHTML = 'Please <a href="/login.html">log in</a> to view your bookings.';
    return;
  }

  statusEl.textContent = 'Loading...';
  try {
    const [bookings, entries] = await Promise.all([
      listMyBookings(),
      listMyWaitlist().catch(() => []),
    ]);

    statusEl.textContent = bookings.length === 0 ? 'You have no bookings yet.' : '';
    listEl.innerHTML = bookings
      .map(
        (b) => `
      <article style="padding:1rem;border:1px solid #e5e7eb;border-radius:8px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>${b.eventTitle || 'Event'} — ${b.tierName || b.tierId}</strong>
          <span style="text-transform:uppercase;font-size:0.85rem;font-weight:600;">${b.status}</span>
        </div>
        <p style="margin:0.5rem 0;">
          Reference: <code>${b.reference}</code> · Qty: ${b.quantity} · Total: ₦${(b.amountCents / 100).toLocaleString()}
        </p>
        ${
          b.status === 'paid' && b.ticketToken
            ? `<div style="margin:0.75rem 0;">
                 <div data-qr="${b.ticketToken}" style="margin-bottom:0.5rem;"></div>
                 <small style="word-break:break-all;color:#4b5563;">Token: <code>${b.ticketToken}</code></small>
               </div>`
            : ''
        }
        ${
          b.status === 'pending' || b.status === 'paid'
            ? `<button data-cancel="${b.reference}" data-status="${b.status}">Cancel booking</button>`
            : ''
        }
      </article>
    `
      )
      .join('');

    listEl.querySelectorAll('[data-qr]').forEach((el) => {
      renderQrInto(el, el.dataset.qr);
    });

    listEl.querySelectorAll('[data-cancel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const ref = btn.dataset.cancel;
          let promptMsg = 'Cancel this unpaid booking?';
          if (btn.dataset.status === 'paid') {
            const preview = await previewRefund(ref);
            promptMsg = `Refund policy: ${preview.percentage}% (₦${(preview.refundCents / 100).toLocaleString()}). Confirm cancel & refund?`;
          }
          if (!window.confirm(promptMsg)) {
            btn.disabled = false;
            return;
          }
          await cancelPendingBooking(ref);
          await loadAll();
        } catch (err) {
          statusEl.textContent = err.message || 'Could not cancel booking';
          btn.disabled = false;
        }
      });
    });

    if (entries.length === 0) {
      waitlistEl.innerHTML = '<p>You are not on any waitlists.</p>';
    } else {
      waitlistEl.innerHTML = entries
        .map(
          (w) => `
        <article style="padding:1rem;border:1px solid #e5e7eb;border-radius:8px;background:#fff;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Tier: <code>${w.tierId}</code></strong>
            <span style="text-transform:uppercase;font-size:0.85rem;font-weight:600;">${w.status}</span>
          </div>
          ${
            w.status === 'offered'
              ? `<p style="margin:0.5rem 0;">Offer expires in: <strong data-expires="${w.offerExpiresAt}">${formatCountdown(w.offerExpiresAt)}</strong></p>
                 <button data-accept="${w.id}">Accept Offer</button>`
              : ''
          }
        </article>
      `
        )
        .join('');

      waitlistEl.querySelectorAll('[data-accept]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            await acceptWaitlistOffer(btn.dataset.accept);
            await loadAll();
          } catch (err) {
            statusEl.textContent = err.message || 'Could not accept offer';
            btn.disabled = false;
          }
        });
      });

      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = setInterval(() => {
        waitlistEl.querySelectorAll('[data-expires]').forEach((el) => {
          el.textContent = formatCountdown(el.dataset.expires);
        });
      }, 1000);
    }
  } catch (err) {
    statusEl.textContent = err.message || 'Failed to load bookings';
  }
}

loadAll();