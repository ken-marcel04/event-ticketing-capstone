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

## Build 1: Domain Core in the Terminal

* **What we asked:** We asked our AI to help us set up our Git/Node environment, verify the Build 1 domain core (`errors.js`, `ids.js`, `inventory.js`, `waitlistQueue.js`), and explain the `Array.find` vs `Map.get` benchmark in Big O terms.
* **What came back:** Step-by-step setup commands, verification of the starter code against the Build 1 checklist, and an explanation of $O(n)$ vs $O(1)$ lookup time.
* **What was wrong / what we changed:** Running `npm` in Windows PowerShell threw a script execution policy error (`UnauthorizedAccess`). We fixed it by switching the VS Code terminal to `cmd` before running `npm run demo` and `npm run benchmark`.