export async function runMaintenance({ bookingService, waitlistService }) {
  const expiredBookings = bookingService
    ? await bookingService.expirePendingBookings()
    : 0;
  const expiredOffers = waitlistService
    ? await waitlistService.expireOffers()
    : 0;

  return { expiredBookings, expiredOffers };
}

export function startMaintenanceJob({ bookingService, waitlistService, intervalMs = 60_000 }) {
  const timer = setInterval(() => {
    runMaintenance({ bookingService, waitlistService }).catch(() => {
      // Keep background job from crashing the server
    });
  }, intervalMs);

  timer.unref?.();
  return timer;
}