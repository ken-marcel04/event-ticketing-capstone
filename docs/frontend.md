# Build 6 frontend

The attendee website is plain HTML, CSS and JavaScript. There is no framework and no build step. Pages do not read mock data themselves and they do not call `fetch`. They call `public/js/api.js`, which is the only module a later build has to replace when the real API exists.

## Install and run

The project has no packages to install. Node.js 22.13 or newer is enough (this was checked on Node 24).

```bash
npm test
npm run serve
```

`npm test` runs `node --test`. `npm run serve` serves `public/` at http://localhost:3000 . Set `PORT` to use another port. Open the site over HTTP. Browser modules will not load from a `file://` address.

`npm run demo` still runs the Build 1 domain tour. It does not start the website.

There is no production bundle. The files in `public/` are what the browser runs. There is no ESLint config in the repo; `node --check` and `npm test` are the checks that exist today.

Use **Reset demo data** in the footer to clear the seat holds stored for this tab.

## Architecture

```
public/index.html              search, filter, sort
public/event.html              tiers, quantity, review, checkout, confirmation
public/css/styles.css
public/js/pages/home.js        listing page
public/js/pages/event.js       booking and payment page
public/js/components/eventCard.js
public/js/ui.js                el() builds DOM nodes with textContent
public/js/api.js               listEvents, getEvent, createBooking, pay
public/js/mockData.js          seed catalogue
public/js/search.js            filter, stable merge sort
public/js/bookingRules.js      quantity, totals, sold out
public/js/mockPayment.js       simulated charge, no card numbers
public/js/format.js            kobo to naira, dates
public/js/hold.js              10 minute checkout countdown
public/js/shell.js             reset control
```

`src/domain/` is unchanged. The browser cannot import it, because `src/domain/ids.js` loads `node:crypto`. The website therefore keeps its own copies of the booking cap (10), the reference alphabet, and the error shape `{ code, message }`. Those copies must stay in step with the domain when the API arrives.

Money is a whole number of kobo until `formatMoney`. `250000` is shown as `₦2,500`.

## Event discovery (S05)

`index.html` lists published events only. A draft in the seed data (Draft Jazz Rehearsal) is never returned.

Each card shows title, description, date (UTC), city, venue, the cheapest tier and how many seats are left. The domain model has no category field, so the cards do not invent one. Description is display text on the mock events. The API may omit it; the card already hides an empty description.

The form can:

- search title or venue, ignoring case, including as the user types
- filter by city, from date, to date, maximum price in naira, and "seats left"
- sort by date (earliest), price (lowest) or seats left (most)
- clear every filter

A date-only "to" includes that whole UTC day, so Lagos Tech Meetup at 17:00 on 5 December 2026 is included when the filter ends on `2026-12-05`. Equal start times are ordered by title, then id. Events with no tiers are left out of a price filter and sort last by price. An empty search shows the full public list. A search with no matches says so. A bad date or price is shown as an error and does not change the list the user already has.

## Ticket booking (S06)

`event.html?id=` loads one published event. Each tier shows its name, price and seats left. A tier with no seats left is marked **Sold out**, its radio is disabled, and it cannot be submitted.

Quantity is a whole number from 1 to 10, and also not above the seats left. Zero, negative, fractional and oversized values stay on screen with an error. Review stays disabled until the quantity is valid. The total is `priceCents * quantity`, formatted once.

**Review booking** shows the event, tier, quantity and total before any seats are held. **Back to tickets** returns without creating a booking. **Hold seats and continue to checkout** calls `createBooking`, which stores a pending booking and reduces `sold`.

The pending booking and the in-progress tier selection are saved in `sessionStorage` under `ticketing.mockState.v1`. Refreshing the event page, or leaving and coming back, restores a pending checkout or a paid confirmation. Until Build 7 there is no login. Bookings are stored as `attendee-demo`.

## Mock payment (S07)

Checkout shows the event, the booking summary, the quantity, the total and the booking reference. A countdown shows the 10 minutes the seats are held (`HOLD_MS` in `public/js/hold.js`).

The only payment control is a **Mock card** select (approved or declined) and **Pay with mock card**. The form has no card number, expiry or security code. `charge()` in `public/js/mockPayment.js` throws if one is passed.

While the charge is in progress the button is disabled, and a second `pay()` call is rejected with `PAYMENT_IN_PROGRESS`. A declined card returns `PAYMENT_DECLINED`, leaves the booking `pending`, and the attendee can choose the approved card and pay again. A successful charge sets the booking to `paid`, records `paidAt`, and shows the reference on the confirmation. Paying that booking again is `INVALID_TRANSITION` and does not charge a second time.

A cancelled booking is also `INVALID_TRANSITION`. Cancelling is not a screen in this build. `cancelPendingBooking` exists so that rule can be tested and so the later API has a place to land. An expired hold is `HOLD_EXPIRED`. The countdown stops payment. It does not put the seats back. That release is Build 8. **Reset demo data** restores the seed catalogue.

## Mock data

`createSeedEvents()` in `public/js/mockData.js` returns a deep copy of the seed. Status is `published` or `draft`. A tier is `{ id, name, priceCents, capacity, sold }`. Summaries add `seatsLeft`, and an event summary adds `cheapestPriceCents` (null when there are no tiers).

| Id | What it is for |
|---|---|
| `evt-lagos-tech` | 5pm on 5 Dec 2026, Lagos, VIP has 2 seats left |
| `evt-abuja-jazz` | title search for "jazz" |
| `evt-lagos-food` | cheapest public tier, ₦2,500 |
| `evt-ph-art` | Day pass is sold out, Weekend is not |
| `evt-ibadan-books` | General is sold out, Student is not |
| `evt-soldout-symphony` | the only tier is sold out |
| `evt-calabar-boat` | 3 seats, used to test booking 2 |
| `evt-amber`, `evt-cedar` | same start time, title order |
| `evt-rehearsal` | published, no tiers |
| `evt-draft-jazz` | draft, hidden from search even though the title contains "jazz" |

## Tests

Tests use `node:test` and `node:assert/strict` in `test/frontend/`. They cover search hits and misses, combined filters and sorts, quantities, totals, sold-out tiers, a successful charge, a declined charge, a second charge, an in-flight charge, and the static server refusing a path outside `public/`.

The page scripts are not imported by Node, because they need `document`. `test/frontend/boundaries.test.js` reads them and fails if they grow an `innerHTML` assignment or a `fetch(` call.

## Backend handoff

Replace the bodies in `public/js/api.js`. Keep the function names and the returned objects. Suggested routes, which Build 4 still has to publish in `docs/api-examples.md`:

| Call | Route |
|---|---|
| `listEvents(criteria)` | `GET /api/events` |
| `getEvent(id)` | `GET /api/events/:id` |
| `createBooking({ tierId, quantity })` | `POST /api/bookings` |
| `pay(reference, { mockResult })` | `POST /api/bookings/:reference/pay` |

Query and body fields the pages already send: `q`, `city`, `from`, `to`, `maxPriceCents` (integer kobo), `onlyAvailable`, `sortBy` (`date`, `price`, `availability`), `tierId`, `quantity`, `mockResult` (`approved` or `declined`).

Errors should stay `{ code, message }` with the codes the screens already handle: `VALIDATION`, `NOT_FOUND`, `SOLD_OUT`, `PAYMENT_DECLINED`, `PAYMENT_IN_PROGRESS`, `INVALID_TRANSITION`, `HOLD_EXPIRED`. Build 4's state machine uses `INVALID_TRANSITION` for an illegal payment. `HOLD_EXPIRED` is a frontend stand-in until Build 8 names the real expiry code.

`mockResult` is only for this simulated gateway. Do not add it to a real charge, and do not start collecting card numbers in the page. Until Build 7 the API identifies the caller with `x-user-id`. The mock user id is `attendee-demo`.

## Known limits

- No login, roles or "my bookings" list (Build 7).
- An expired hold does not release seats (Build 8). Reset the demo data to do that by hand.
- No waitlist, refund or QR check-in.
- No category field, because the domain model does not have one.
- Description is mock display text, not a Build 2 field.
- Two pending bookings for one event are possible only if the attendee finishes one and then uses **Book more tickets**. The latest one is what the page restores.
- The countdown is 10 minutes in this tab. It is not a server-side hold yet.
