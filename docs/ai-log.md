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