import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertQuantity,
  bookingTotalCents,
  isSoldOut,
  seatsLeft,
} from '../../public/js/bookingRules.js';

const tier = { name: 'General', priceCents: 250000, capacity: 3, sold: 0 };
const soldOut = { name: 'General', priceCents: 400000, capacity: 3, sold: 3 };

function code(expected) {
  return (error) => {
    assert.equal(error.code, expected);
    return true;
  };
}

describe('ticket quantities', () => {
  it('accepts a quantity inside the seats left and the booking cap', () => {
    assert.equal(assertQuantity(2, tier), 2);
    assert.equal(seatsLeft(tier), 3);
    assert.equal(bookingTotalCents(250000, 2), 500000);
    assert.equal(bookingTotalCents(250000, 10), 2500000);
  });

  it('rejects zero, negative, fractional and more than 10', () => {
    for (const quantity of [0, -1, 1.5, 11, Number.NaN]) {
      assert.throws(() => assertQuantity(quantity, { ...tier, capacity: 100 }), code('VALIDATION'));
    }
    assert.throws(() => bookingTotalCents(250000, 0), code('VALIDATION'));
    assert.throws(() => bookingTotalCents(10.5, 1), code('VALIDATION'));
  });

  it('rejects a quantity above the seats left', () => {
    assert.throws(() => assertQuantity(2, { ...tier, capacity: 3, sold: 2 }), code('SOLD_OUT'));
  });

  it('marks a tier sold out when no seats remain', () => {
    assert.equal(isSoldOut(soldOut), true);
    assert.equal(isSoldOut(tier), false);
    assert.throws(() => assertQuantity(1, soldOut), code('SOLD_OUT'));
  });
});
