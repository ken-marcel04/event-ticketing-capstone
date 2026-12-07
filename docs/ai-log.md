# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 2

### Prompt 1: Build 2 prompt (docs/build-2.md)
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**

### Prompt 2:
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**


## Build 2: Event Search, Sorting, Backlog, and First Tests

* **What we asked:** We asked our AI to implement a custom stable merge sort (`src/domain/sorting.js`), add `publishEvent`, `unpublishEvent`, and `listEventSummaries` to `src/domain/inventory.js`, build pure search/filter/sort functions (`src/domain/eventSearch.js`), and write automated tests in `test/build2.test.js` using `node:test`.
* **What came back:** Complete implementations using zero external packages, integer-only prices, date-only inclusive `to` bounds, tie-breaking by title then id, and a full test suite covering S02, S03, S04, S05, and S06.
* **What was wrong / what we changed:** Verified all tests pass with `npm test` (`node --test`) and confirmed original event arrays are never mutated. Also added the missing S04 acceptance criteria to `docs/build-2.md`.

## Build 1: Domain Core in the Terminal

* **What we asked:** We asked our AI to help us set up our Git/Node environment, verify the Build 1 domain core (`errors.js`, `ids.js`, `inventory.js`, `waitlistQueue.js`), and explain the `Array.find` vs `Map.get` benchmark in Big O terms.
* **What came back:** Step-by-step setup commands, verification of the starter code against the Build 1 checklist, and an explanation of $O(n)$ vs $O(1)$ lookup time.
* **What was wrong / what we changed:** Running `npm` in Windows PowerShell threw a script execution policy error (`UnauthorizedAccess`). We fixed it by switching the VS Code terminal to `cmd` before running `npm run demo` and `npm run benchmark`.

## Build 4: Working REST API (In Memory)

* **What we asked:** We asked our AI to build an in-memory async repository (`src/repositories/memory.js`), a mock payment gateway (`src/lib/mockPaymentGateway.js`), event and booking services (`src/services/eventService.js`, `src/services/bookingService.js`), thin HTTP routes (`src/http/routes.js`), server wiring (`src/server.js`), curl examples (`docs/api-examples.md`), and end-to-end API tests (`test/build4.test.js`).
* **What came back:** A complete layered REST API reusing our domain rules (`eventSearch.js`, `bookingStateMachine.js`, `inventory.js`), enforcing `x-user-id` ownership on payments/cancellations, and returning consistent `{"error":{"code","message"}}` responses.
* **What was wrong / what we changed:** Added `PAYMENT_DECLINED` (402) and `FORBIDDEN` (403) status mappings to `src/http/app.js` and verified all Build 2, Build 3, and Build 4 tests pass with `npm test`.

## Build 5: SQLite and the Overselling Fix

* **What we asked:** We asked our AI to create `src/db/schema.sql` and `src/db/connection.js` using `node:sqlite`, implement a parameterised `src/repositories/sqlite.js` with an atomic `UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity` seat reservation, add `scripts/seed.js` and `scripts/oversell-demo.js`, wire `src/server.js` to SQLite, and write `test/oversell.test.js` proving 50 simultaneous requests for 1 seat yield 1 success and 49 `SOLD_OUT` plus data persistence across restarts.
* **What came back:** Complete SQLite schema with `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, and `CHECK (sold >= 0 AND sold <= capacity)` constraints, atomic seat reservation in SQLite, seed and oversell scripts, and passing concurrency/persistence tests.
* **Why a JS lock variable or double-check does not work:** A JavaScript lock variable only exists inside a single Node process, so it fails completely if you run multiple server instances or processes against the same database. Checking twice in JavaScript still leaves a time-of-check-to-time-of-use (TOCTOU) gap between reading `sold` and writing the update, whereas an atomic SQL `UPDATE ... WHERE sold + ? <= capacity` executes the check and increment as one indivisible database operation.
* **What was wrong / what we changed:** Verified `npm run oversell` shows 1 success / 49 `SOLD_OUT` and `npm test` passes all Build 2–5 tests cleanly.
## Build 6: Frontend on Mock Data

* **What we integrated:** Pulled the Build 6 frontend (`public/` and `docs/frontend.md`) from `origin/build-6-frontend` onto our up-to-date `build-6` branch so it sits cleanly alongside the Builds 1–5 SQLite backend without overwriting any backend files.
* **What we verified:** Started the server with `npm start`, verified `npm test` remains green, and tested the UI in the browser at `http://localhost:3000` (search, city/date/price filters, sorting, sold-out indicators, quantity picker, checkout countdown, and mock payment flow).
## Build 8: Refunds, Waitlist, Expiry, and Real Test Suite

* **What we built:** Added controllable clock (`src/lib/clock.js`), pure refund policy (`src/domain/refundPolicy.js`), `seatService.js`, FIFO `waitlistService.js` with timed offers, paid booking cancellation/refunds and unpaid hold expiry in `bookingService.js`, background `src/jobs/maintenance.js`, waitlist/refund-preview API routes, and UI support in `public/tickets.html`. Added `test/build8.test.js` covering all refund boundaries, double-cancel safety, unpaid hold expiry, and waitlist FIFO/offer expiry.
* **What was wrong & fixed:** `expirePendingBookings()` initially skipped expiring holds in unit tests because `src/repositories/memory.js` was missing `listBookings()`. Added `listBookings()` to both the memory and SQLite repositories.
* **What we verified:** All 40 automated tests pass (`npm test`).
## Build 9: QR Check-in, CI, Security, Demo-Ready

* **What we built:** Added HMAC-SHA256 ticket signing (`src/lib/ticketToken.js`) with constant-time verification and zero PII in the payload, atomic `checkinService.js` + `POST /api/checkin`, `public/checkin.html`, QR display on `public/tickets.html`, CSP and security headers (`src/http/securityHeaders.js`), per-IP rate limiting (`src/lib/rateLimit.js`), `.env.example`, `docs/security-checklist.md`, `.github/workflows/ci.yml`, and `test/build9.test.js`.
* **What the AI got wrong (Demo Story):** The AI initially assumed `src/repositories/memory.js` stored bookings in a `bookingsByReference` map (throwing `ReferenceError` during `atomicCheckIn`) and called `createApp(router)` instead of `createApp({ registerRoutes })` in `test/build9.test.js` (causing a `404` on `/api/checkin`). Running `npm test` caught both immediately, and we fixed them against the actual repository and app interfaces.
* **What we verified:** All 47 automated tests pass locally (`npm test`) and in GitHub Actions CI.