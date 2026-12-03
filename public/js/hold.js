// How long a pending booking keeps its seats on the checkout screen.
// Build 8 owns real expiry. This countdown is the Build 6 screen check.
export const HOLD_MS = 10 * 60 * 1000;

export function remainingHoldMs(holdExpiresAt, now = Date.now()) {
  const end = Date.parse(holdExpiresAt);
  if (Number.isNaN(end)) return 0;
  return Math.max(0, end - now);
}

export function formatCountdown(ms) {
  const safe = Number.isFinite(ms) ? Math.max(0, ms) : 0;
  const totalSeconds = Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
