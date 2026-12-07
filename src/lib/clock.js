export const systemClock = {
  nowMs() {
    return Date.now();
  },
  now() {
    return new Date();
  },
  isoNow() {
    return new Date().toISOString();
  },
};

export function createFakeClock(initialTime = '2026-12-01T12:00:00Z') {
  let currentMs =
    typeof initialTime === 'number' ? initialTime : new Date(initialTime).getTime();

  return {
    nowMs() {
      return currentMs;
    },
    now() {
      return new Date(currentMs);
    },
    isoNow() {
      return new Date(currentMs).toISOString();
    },
    advanceMs(ms) {
      currentMs += ms;
    },
    set(time) {
      currentMs = typeof time === 'number' ? time : new Date(time).getTime();
    },
  };
}