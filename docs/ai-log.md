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

## Build 6

### Prompt: Frontend on mock data (S05, S06, S07)
- **What I asked:** Build the attendee website for search, filter and sort, ticket booking, and mock payment, on the existing project rather than a new framework. Follow Build 6: plain HTML, CSS and browser ES modules, data access in one file, prices in kobo, no real card details. Add tests, docs and an AI log entry. Do not commit.
- **What came back:** A `public/` site (`index.html`, `event.html`, `api.js`, mock data, search, booking rules, mock payment) plus `npm test` and `npm run serve`. Pages never call `fetch`. `250000` formats as `₦2,500`.
- **What was wrong / what we changed:** The first event-page draft imported the countdown helpers from `format.js`, which only formats money and dates. That import was moved to `hold.js` before the page was opened. On the event page, review, checkout and confirmation were all visible at once: `.panel { display: grid }` overrode the `hidden` attribute. The stylesheet now forces `[hidden] { display: none }`. The brief also asked for an event category and a production build. This repository has no category on an event, and Build 6 forbids a build step, so neither was added. Search matches title and venue, not title alone, because that is the S05 rule in Build 2.

## Build 1: Domain Core in the Terminal

* **What we asked:** We asked our AI to help us set up our Git/Node environment, verify the Build 1 domain core (`errors.js`, `ids.js`, `inventory.js`, `waitlistQueue.js`), and explain the `Array.find` vs `Map.get` benchmark in Big O terms.
* **What came back:** Step-by-step setup commands, verification of the starter code against the Build 1 checklist, and an explanation of $O(n)$ vs $O(1)$ lookup time.
* **What was wrong / what we changed:** Running `npm` in Windows PowerShell threw a script execution policy error (`UnauthorizedAccess`). We fixed it by switching the VS Code terminal to `cmd` before running `npm run demo` and `npm run benchmark`.