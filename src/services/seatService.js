export function createSeatService(repo) {
  let waitlistHandler = null;

  return {
    setWaitlistHandler(fn) {
      waitlistHandler = fn;
    },

    async reserve(tierId, quantity) {
      return repo.reserveSeats(tierId, quantity);
    },

    async release(tierId, quantity) {
      await repo.releaseSeats(tierId, quantity);
      if (typeof waitlistHandler === 'function') {
        await waitlistHandler(tierId, quantity);
      }
    },
  };
}