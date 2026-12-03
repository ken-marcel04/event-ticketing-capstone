import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatMoney, formatWhen, nairaToCents } from '../../public/js/format.js';
import { formatCountdown, remainingHoldMs } from '../../public/js/hold.js';

describe('money and dates', () => {
  it('formats 250000 kobo as ₦2,500', () => {
    assert.equal(formatMoney(250000), '₦2,500');
    assert.equal(formatMoney(250050), '₦2,500.50');
    assert.equal(formatMoney(0), '₦0');
    assert.throws(() => formatMoney(1.5), (error) => error.code === 'VALIDATION');
  });

  it('converts a naira field into whole kobo', () => {
    assert.equal(nairaToCents(''), undefined);
    assert.equal(nairaToCents('2500'), 250000);
    assert.equal(nairaToCents('2,500.50'), 250050);
    assert.equal(nairaToCents('₦2500'), 250000);
    assert.throws(() => nairaToCents('12.345'), (error) => error.code === 'VALIDATION');
    assert.throws(() => nairaToCents('abc'), (error) => error.code === 'VALIDATION');
  });

  it('formats an instant in UTC', () => {
    assert.match(formatWhen('2026-12-05T17:00:00.000Z'), /5 Dec 2026, 17:00 UTC$/);
  });

  it('formats the seat hold countdown', () => {
    assert.equal(formatCountdown(90_000), '01:30');
    assert.equal(formatCountdown(0), '00:00');
    assert.equal(formatCountdown(1000), '00:01');
    const expiry = new Date(Date.now() + 5000).toISOString();
    assert.ok(remainingHoldMs(expiry) > 0);
    assert.equal(remainingHoldMs('2000-01-01T00:00:00.000Z'), 0);
  });
});
