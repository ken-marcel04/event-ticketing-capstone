import { DomainError } from '../domain/errors.js';

export function createRateLimiter({ windowMs = 60_000, maxAttempts = 20 } = {}) {
  const buckets = new Map();

  return {
    check(key) {
      const now = Date.now();
      const entry = buckets.get(key);

      if (!entry || now > entry.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return;
      }

      if (entry.count >= maxAttempts) {
        throw new DomainError('RATE_LIMITED', 'Too many requests. Please try again later.');
      }

      entry.count += 1;
    },
  };
}