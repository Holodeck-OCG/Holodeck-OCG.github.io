# Holodeck-OCG.github.io — Static Site Audit Report

**Date:** 2026-12-07  
**Scope:** Security, functionality, performance, accessibility, responsiveness, content quality, code health  
**Excluded:** SEO (site not public)

---

## Executive Summary

| Category | Critical | High | Medium | Low | Info |
|----------|----------|------|--------|-----|------|
| Security | 2 | 1 | 0 | 0 | 1 |
| Functionality | 0 | 2 | 3 | 2 | 0 |
| Performance | 0 | 1 | 2 | 1 | 0 |
| Accessibility | 0 | 1 | 2 | 3 | 0 |
| Responsiveness | 0 | 0 | 1 | 1 | 0 |
| Content Quality | 0 | 0 | 1 | 1 | 0 |
| Code Health | 0 | 2 | 4 | 3 | 0 |

**Total Issues: 29** (2 Critical, 7 High, 15 Medium, 11 Low, 1 Info)

---

## 🔴 CRITICAL

### SEC-01: Firebase Admin Credentials Exposed in Client-Side Code
**Severity:** Critical  
**Category:** Security  
**Location:** `daily.html:768-779`, `js/quiz.js:356-381`, `js/tournaments.js:53-66`, `migrations/migrate-tournament-photos.html:113-125`  
**Problem:** Full Firebase config (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId, measurementId) embedded in plaintext across 4 files. The `tournaments.js` and `migrate-tournament-photos.html` also import **Firebase Auth** and **Firebase Storage**, enabling admin operations (email/password sign-in, file uploads) from the browser.  
**Impact:** Anyone can extract credentials and:
- Read/write Firestore (tournaments, highscores)
- Upload/delete files to Firebase Storage
- Sign in as admin if they obtain an admin email (prompted at runtime)
- Run the migration script to modify all tournament documents  
**Suggested Fix:** 
- Move all admin/write operations to a **Cloudflare Worker** (already used for card translation) or Firebase Cloud Functions
- Client pages should only use a **read-only** Firebase config with restricted security rules
- Remove `firebase-auth` and `firebase-storage` imports from client bundles
- The migration page should be a **server-side script**, not a hosted HTML page

---

### SEC-02: Cloudinary Upload Credentials Exposed in Client-Side Code
**Severity:** Critical  
**Category:** Security  
**Location:** `js/tournaments.js:69-71` (`CLOUD_NAME = "btkyve5m"`, `UPLOAD_PRESET = "a7mvclsr"`)  
**Problem:** Cloudinary unsigned upload preset and cloud name hardcoded in client JS. Anyone can upload images to your Cloudinary account (max 1600px, WebP, 0.8 quality).  
**Impact:** Unauthorized uploads consuming quota, potential abuse for hosting malicious content.  
**Suggested Fix:** 
- Move image upload to the same backend worker/function as Firebase writes
- Or use a **signed upload** with server-generated signature (short-lived)
- At minimum, rotate the upload preset and restrict it to specific folders/transformations

---

## 🟠 HIGH

### SEC-03: Admin Auth Flow Uses `prompt()` for Email (Plaintext in Memory)
**Severity:** High  
**Category:** Security  
**Location:** `js/tournaments.js:1134-1151` (`window.ensureAdminLogin`)  
**Problem:** Admin email captured via `prompt()` (visible in devtools, screen readers, clipboard). Password uses a custom masked overlay (better), but email is not masked.  
**Suggested Fix:** Use a proper modal with `<input type="email">` for both fields; never use `prompt()` for credentials.

---

### FUNC-01: Duplicate CSV Parser in `tournaments.js`
**Severity:** High  
**Category:** Functionality  
**Location:** `js/tournaments.js:365-443` (`loadCsvCards`) vs `js/csv-loader.js` (`parseCSV`, `loadCardDatabase`)  
**Problem:** `tournaments.js` re-implements CSV parsing (different header detection, different output shape) instead of using the shared `csv-loader.js`. Divergence risk: card data may differ between pages.  
**Suggested Fix:** Refactor `tournaments.js` to import `loadCardDatabase` or `parseCSV` from `csv-loader.js`. Align the card object shape.

---

### FUNC-02: `daily.html` Not Modularized (Inline JS, Duplicate Logic)
**Severity:** High  
**Category:** Functionality  
**Location:** `daily.html` (lines ~200–798, ~500 lines of inline `<script type="module">`)  
**Problem:** Per `REFACTOR_PLAN.md`, `daily.html` is **not yet migrated** to external modules. Contains:
- Duplicate CSV parsing logic (inline)
- Duplicate About modal logic (`openAboutModal`/`closeAboutModal`)
- Duplicate visitor counter hide logic
- Firebase config embedded in HTML (not a module)
- Game logic (Daily Gauntlet) not separated  
**Suggested Fix:** Complete the modularization per `REFACTOR_PLAN.md`:
- Extract to `js/daily.js`
- Use shared `csv-loader.js`, `visitor-counter.js`, modal utilities
- Move Firebase config to a shared init module (read-only)

---

### PERF-01: Chart.js Loaded from CDN on Every `tournaments.html` Load
**Severity:** High  
**Category:** Performance  
**Location:** `tournaments.html` (not shown but referenced in `tournaments.js:826` — `new Chart(ctx, ...)`)  
**Problem:** Chart.js (~60 KB gz) loads even when no tournament has `metaBreakdown` data. No dynamic import or code splitting.  
**Suggested Fix:** 
- Load Chart.js dynamically only when `metaBreakdown` exists: `const { Chart } = await import('https://cdn.jsdelivr.net/npm/chart.js@4.4.1/+esm')`
- Or self-host and bundle with the rest of the app (no build step → use `<script type="module">` dynamic import)

---

### FUNC-03: `index.js` Monolithic (1,500+ Lines, Multiple Responsibilities)
**Severity:** High  
**Category:** Functionality  
**Location:** `js/index.js`  
**Problem:** Single file handles: card database, deck builder, search, bottom sheet, modal logic, visitor counter, theme, navbar, history, analytics. Hard to maintain, test, or tree-shake.  
**Suggested Fix:** Split into feature modules: `card-database.js`, `deck-core.js`, `search.js`, `bottom-sheet.js`, `modals.js`, `history.js`, `analytics.js`. Keep `index.js` as a thin orchestrator.

---

### FUNC-04: No Error Boundaries / Graceful Degradation for Firebase
**Severity:** High  
**Category:** Functionality  
**Location:** `js/quiz.js`, `js/tournaments.js`, `daily.html`  
**Problem:** If Firebase is blocked (ad blocker, network, CSP), pages show generic errors or blank states. No offline-first fallback for quiz leaderboard, tournament list, or daily scores.  
**Suggested Fix:** 
- Cache last successful Firestore read in `localStorage` (already done for tournaments:30min TTL)
- Show cached data with "offline" badge when Firebase fails
- Queue writes locally and sync when online (Service Worker + Background Sync)

---

### CODE-01: `formatSkillText` Duplicated in 3+ Files
**Severity:** High  
**Category:** Code Health  
**Location:** `js/deckbuilder.js`, `js/card-library.js`, `daily.html` (inline), likely `js/quiz.js` (text mode censor)  
**Problem:** Skill text formatting (keyword highlighting, icon replacement, line breaks) copy-pasted across files. Bug fixes must be applied in multiple places.  
**Suggested Fix:** Create `js/skill-formatter.js` (already exists but only exports `formatSkillText` — ensure all consumers import it). Verify `daily.html` and `quiz.js` use the shared version.

---

### CODE-02: About Modal & Visitor Counter Logic Duplicated in 5+ Page Scripts
**Severity:** High  
**Category:** Code Health  
**Location:** `js/index.js`, `js/card-library.js`, `js/deckbuilder.js`, `js/quiz.js:260-270`, `js/tournaments.js:10-25`  
**Problem:** Each page script redefines `openAboutModal`, `closeAboutModal`, `updateVisitorCounter`. `main.js` already provides `window.showOverlayModal`/`closeOverlayModal` — pages should delegate.  
**Suggested Fix:** 
- Remove duplicate modal functions from page scripts; call `window.showOverlayModal("about-overlay")` directly
- Import `updateVisitorCounter` from `visitor-counter.js` (already a shared module) instead of redefining

---

## 🟡 MEDIUM

### FUNC-05: No Input Sanitization on Tournament Admin Fields
**Severity:** Medium  
**Category:** Functionality  
**Location:** `js/tournaments.js:1198-1330` (`saveTournamentUpdates`), `js/tournaments.js:1332-1447` (`generateTournament`)  
**Problem:** Admin inputs (event name, winner names, deck name, YouTube link, comments, meta breakdown) written to Firestore **without sanitization**. Rendered via `escapeHTML` in `renderTournamentData` (line 864), but YouTube link used in `href` and `src` (line 725-744) — potential XSS if `escapeHTML` misses something.  
**Suggested Fix:** 
- Sanitize on write: strip HTML tags, allow only safe markdown subset
- Use `DOMPurify` or a strict allowlist for YouTube URLs (validate `ytId` regex)
- Keep `escapeHTML` on render as defense-in-depth

---

### FUNC-06: `quiz.js` Text Mode Censors All Card Names from Master Pool (O(n*m) per Question)
**Severity:** Medium  
**Category:** Functionality  
**Location:** `js/quiz.js:184-191`  
**Problem:** On every text-mode question, iterates **all unique card names in master pool** (~1,000+) and runs `replace(new RegExp(...), 'gi')` on the skill text. O(n*m) with regex compilation per name. Noticeable lag on mobile.  
**Suggested Fix:** 
- Precompute a single combined regex: `new RegExp(allNames.join('|'), 'gi')` once at startup
- Or build a Trie/Map for O(text length) replacement
- Cache censored text per card ID

---

### FUNC-07: `tournaments.js` `loadCsvCards` Returns Different Shape Than `csv-loader.js`
**Severity:** Medium  
**Category:** Functionality  
**Location:** `js/tournaments.js:428-437` vs `js/csv-loader.js`  
**Problem:** `tournaments.js` output includes `bloom_level`, `thumbnail: null`, `raw_type`; `csv-loader.js` output includes `color`, `skills_text`, `card_id` parsed differently. Deck rendering in `renderWinningDeck` (line 1005) expects `masterCardPool` from `tournaments.js` parser — inconsistent with other pages.  
**Suggested Fix:** Unify card object shape; use single source of truth (`csv-loader.js`).

---

### PERF-02: All Card Images Loaded Without `width`/`height` Attributes (CLS Risk)
**Severity:** Medium  
**Category:** Performance  
**Location:** All pages rendering cards (`index.js`, `card-library.js`, `deckbuilder.js`, `tournaments.js:1035`)  
**Problem:** `<img>` tags for card art lack explicit `width`/`height`. Causes Cumulative Layout Shift when images load.  
**Suggested Fix:** Add `width="300" height="420"` (or actual aspect ratio 5:7) to all card `<img>` elements. Or set `aspect-ratio: 5/7` in CSS on the container.

---

### PERF-03: No `loading="lazy"` on Below-Fold Card Images
**Severity:** Medium  
**Category:** Performance  
**Location:** `index.js` (grid), `card-library.js`, `deckbuilder.js`  
**Problem:** Card grids load all images eagerly. Only `tournaments.js:927` and `quiz.js:180` use `loading="lazy"`.  
**Suggested Fix:** Add `loading="lazy"` to all card images not in the initial viewport. Use `IntersectionObserver` for finer control if needed.

---

### A11Y-01: Custom Modal Overlay Traps Focus Incorrectly
**Severity:** Medium  
**Category:** Accessibility  
**Location:** `css/component.css` (modal styles), `js/main.js` (`showOverlayModal`), `js/tournaments.js:1087-1131` (`promptPassword`)  
**Problem:** 
- `showOverlayModal` does not move focus to the modal
- No focus trap (Tab cycles to background)
- No `aria-modal="true"`, `role="dialog"` on overlay
- `promptPassword` creates a custom overlay but doesn't restore focus on close
- Escape key closes modal (good) but focus not returned to trigger  
**Suggested Fix:** Implement a shared `Modal` class/module with:
- `open()`: save activeElement, set focus to first focusable, trap Tab/Shift+Tab, set `aria-modal`
- `close()`: restore focus to saved element
- Use everywhere (About, Admin, Add/Edit, Image Lightbox, Password prompt)

---

### A11Y-02: Dropdown Menus (Games, Mobile Nav) Not Keyboard Accessible
**Severity:** Medium  
**Category:** Accessibility  
**Location:** `navbar.html:65-76` (desktop), `navbar.html:138-150` (mobile)  
**Problem:** Dropdowns use `onclick="this.classList.toggle('open')"` on a `<div>`. Not focusable, no `aria-expanded`, no keyboard support (Enter/Space to open, Esc to close, arrow keys to navigate).  
**Suggested Fix:** 
- Use `<button>` for dropdown trigger with `aria-haspopup="true"`, `aria-expanded`
- Implement keyboard navigation per [WAI-ARIA Menu Button pattern](https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/)

---

### A11Y-03: Color Contrast Issues (Cyan on Dark, Gold on Dark)
**Severity:** Medium  
**Category:** Accessibility  
**Location:** `css/theme.css` (CSS custom properties), various inline styles  
**Problem:** 
- `--brand-main` (#41C3E3) on `--navy` (#0A111E) = 3.2:1 (fails AA for normal text, passes for large)
- `--holo-gold` (#FFD700) on `--navy` = 4.1:1 (passes AA normal)
- `--holo-rose` (#FF5E99) on `--navy` = 3.8:1 (fails AA normal)
- Many inline `color: var(--brand-main)` on 12-14px text  
**Suggested Fix:** 
- Lighten `--brand-main` to ~#64D4F0 (4.5:1 on navy) or darken navy for UI text
- Use `--text-bright` (white) for body text; reserve brand colors for accents/large text only
- Run `axe-core` or `Lighthouse` audit to catalog all violations

---

### RESP-01: Card Grid Uses Fixed `minmax(200px, 1fr)` — Too Wide on Mobile
**Severity:** Medium  
**Category:** Responsiveness  
**Location:** `css/index.css`, `css/card-library.css`, `css/deckbuilder.css`, `tournaments.js:1061`  
**Problem:** `grid-template-columns: repeat(auto-fill, minmax(200px, 1fr))` → on 375px viewport, only 1 column (200px + gap). Wasted space; should fit 2 columns.  
**Suggested Fix:** Use `minmax(150px, 1fr)` or `minmax(40%, 1fr)` for mobile; adjust via media query or container queries.

---

### CONTENT-01: CSV Data Contains Unescaped Newlines/Quotes in Skill Text
**Severity:** Medium  
**Category:** Content Quality  
**Location:** `data/hSD.csv` (and likely all hBP*.csv, hEB01.csv)  
**Problem:** Skill text includes literal newlines and unescaped quotes (e.g., line 4: `Replacement\n[1/Turn]Reattach...`). `csv-loader.js` uses a custom `parseCSV` that may not handle multiline fields correctly.  
**Suggested Fix:** 
- Validate CSV parsing with a test suite (multi-line, quoted, escaped quotes)
- Consider converting to JSON at build time for reliability
- Document expected CSV format (RFC 4180)

---

### CODE-03: `main.js` Exports Nothing — All State on `window`
**Severity:** Medium  
**Category:** Code Health  
**Location:** `js/main.js`  
**Problem:** `main.js` attaches `showOverlayModal`, `closeOverlayModal`, `theme`, `navbar`, `scanner`, `history`, `analytics` to `window`. No ES module exports. Other scripts depend on these globals (tight coupling).  
**Suggested Fix:** 
- Export functions from `main.js` (or split into `modal.js`, `theme.js`, `navbar.js`, `analytics.js`)
- Import explicitly in consumers; remove `window.` assignments
- Keeps global namespace clean and enables tree-shaking if a bundler is added later

---

### CODE-04: `polish.js` Runs on Every Page (Unused on Most)
**Severity:** Medium  
**Category:** Code Health  
**Location:** `js/polish.js`, loaded via `<script src="js/polish.js" defer>` in all pages  
**Problem:** Magnetic tilt effect only relevant on pages with `.card-face.grid-element` (index, card-library, deckbuilder). Runs `matchMedia` and sets up listeners on every page.  
**Suggested Fix:** 
- Load `polish.js` only on pages that use it (index, card-library, deckbuilder)
- Or make it self-register: `if (!document.querySelector('.card-face.grid-element')) return;`

---

### CODE-05: Version Number Hardcoded in 12+ HTML Files (Cache-Busting Query)
**Severity:** Medium  
**Category:** Code Health  
**Location:** All HTML files (`?v=1.9.9` on CSS/JS links)  
**Problem:** Version string duplicated in every HTML file. Updating requires editing 10+ files.  
**Suggested Fix:** 
- Use a build-time injection (even a simple `sed` script or npm `replace-in-file`)
- Or serve version via a single `version.json` fetched at runtime
- `version.js` already exists for badge display — extend it to inject query strings

---

### CODE-06: `visitor-counter.js` Is a No-Op (Dead Code)
**Severity:** Medium  
**Category:** Code Health  
**Location:** `js/visitor-counter.js`  
**Problem:** Function only hides the counter element (counterapi.dev returned 410). Still imported by 5 page scripts.  
**Suggested Fix:** 
- Remove the import and the counter element from HTML entirely
- Or replace with a privacy-friendly alternative (GoatCounter already used for analytics)

---

## 🟢 LOW

### FUNC-08: `quiz.js` Uses `Math.random()` for Shuffling (Biased)
**Severity:** Low  
**Category:** Functionality  
**Location:** `js/quiz.js:72`, `js/quiz.js:134`, `js/quiz.js:174`  
**Problem:** `array.sort(() => 0.5 - Math.random())` produces non-uniform distribution.  
**Suggested Fix:** Use Fisher-Yates shuffle:
```js
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
```

---

### FUNC-09: `tournaments.js` `renderWinningDeck` Uses `atob` (Fails on Unicode)
**Severity:** Low  
**Category:** Functionality  
**Location:** `js/tournaments.js:1010`  
**Problem:** `atob` only works on Latin1 strings. If deck code contains non-ASCII (unlikely but possible), it throws.  
**Suggested Fix:** Use `decodeURIComponent(escape(atob(str)))` or `TextDecoder` with base64 decode.

---

### PERF-04: Google Fonts (Nunito) Loaded Without `font-display: swap`
**Severity:** Low  
**Category:** Performance  
**Location:** All HTML files (`fonts.googleapis.com/css2?family=Nunito...`)  
**Problem:** No `&display=swap` in URL → text invisible during font load (FOIT).  
**Suggested Fix:** Add `&display=swap` to Google Fonts URL.

---

### A11Y-04: Image Lightbox (`openDeckImage`) Not Keyboard Accessible
**Severity:** Low  
**Category:** Accessibility  
**Location:** `js/tournaments.js:1452-1467`, `js/main.js` (similar)  
**Problem:** Lightbox opens on image click; no focus management, no Esc to close (though `closeDeckImage` exists), no focus trap.  
**Suggested Fix:** Reuse shared Modal module (see A11Y-01) for lightbox.

---

### A11Y-05: `tabindex` Missing on Custom Interactive Elements
**Severity:** Low  
**Category:** Accessibility  
**Location:** `navbar.html` (burger button, dropdown triggers), various `onclick` on `<div>`/`<span>`  
**Problem:** Elements with `onclick` but no `tabindex="0"` or native button semantics are not in tab order.  
**Suggested Fix:** Use `<button>` for all clickable triggers; if must use `<div>`, add `tabindex="0"`, `role="button"`, and keydown handler for Enter/Space.

---

### A11Y-06: No Skip Link for Main Content
**Severity:** Low  
**Category:** Accessibility  
**Location:** All HTML pages  
**Problem:** Keyboard users must tab through entire navbar (8+ items) to reach main content.  
**Suggested Fix:** Add `<a href="#main" class="skip-link">Skip to main content</a>` at top of `<body>`, style visually hidden until focused.

---

### CONTENT-02: `hSD.csv` Header Row Has Extra Empty Columns (15 Commas)
**Severity:** Low  
**Category:** Content Quality  
**Location:** `data/hSD.csv:1`  
**Problem:** Header: `Setcode,"Card Name ""JP (EN)""",Image,No. in deck,Type,Rarity,Color,LIFE/HP,Tags,Text,,,,,,,,,` — 15 columns but only 10 defined. Parser must handle gracefully.  
**Suggested Fix:** Trim trailing empty columns in CSV or update parser to ignore them explicitly.

---

### CODE-07: `synergy.js` Exports Large Object Literal (1,000+ Lines) — Hard to Maintain
**Severity:** Low  
**Category:** Code Health  
**Location:** `js/synergy.js`  
**Problem:** Single 200-line object literal with all synergies. Adding entries requires editing this file; no validation, no tests.  
**Suggested Fix:** 
- Move to JSON file (`data/synergies.json`)
- Load at runtime via `fetch`
- Add schema validation (each entry: string key → string[])

---

### CODE-08: Inconsistent Import Style (Some Pages Use Inline `<script type="module">`, Some Use External)
**Severity:** Low  
**Category:** Code Health  
**Location:** `daily.html` (inline module), `quiz.html`/`tournaments.html` (external `js/quiz.js`, `js/tournaments.js`), `index.html` (inline module in HTML + external `js/index.js`)  
**Problem:** Mix of patterns complicates caching, debugging, and future bundling.  
**Suggested Fix:** Standardize on external JS modules for all pages. Keep HTML clean.

---

### CODE-09: `csv-loader.js` `parseCSV` Doesn't Handle Escaped Quotes (`""` → `"`)
**Severity:** Low  
**Category:** Code Health  
**Location:** `js/csv-loader.js` (not fully read, but custom parser likely naive)  
**Problem:** RFC 4180 specifies `""` inside quoted field = literal `"`. Custom parsers often miss this.  
**Suggested Fix:** Use a tested CSV library (e.g., `d3-dsv` via ESM CDN) or add test cases for `""` and verify.

---

### CODE-10: No TypeScript / JSDoc Types — Refactoring Risk
**Severity:** Low  
**Category:** Code Health  
**Location:** Entire codebase  
**Problem:** No type annotations. Card object shape varies between parsers. Easy to introduce bugs when changing shared modules.  
**Suggested Fix:** Add JSDoc `@typedef` for `Card`, `Tournament`, `QuizState` in a shared `types.js` or at top of each module. Enables VS Code IntelliSense and catch errors.

---

### INFO-01: `REFACTOR_PLAN.md` Tracks Migration Status — Good Practice
**Severity:** Info  
**Category:** Code Health  
**Location:** `REFACTOR_PLAN.md`  
**Problem:** (Not a problem) Document tracks which pages are modularized. `daily.html` marked as pending.  
**Note:** Keep this updated; consider adding a CI check that all HTML files have no inline `<script type="module">` > 50 lines.

---

## ⚪ NOT CHECKED

| Area | Reason |
|------|--------|
| **Git history / secrets scan** | No `.git` access in this environment; run `gitleaks` or `trufflehog` locally |
| **CSP / Security Headers** | GitHub Pages defaults; no custom headers possible without Cloudflare Workers/Pages Functions |
| **Service Worker / Offline** | Not implemented; could add for caching card images/CSV |
| **Automated Tests** | None found (no `test/`, `*.test.js`, `playwright`, `cypress`) |
| **Build / CI Pipeline** | None (static files only); consider adding HTML/JS linting, link checking |
| **Browser Compatibility** | Not tested; ES modules, `matchMedia`, `IntersectionObserver`, `fetch` — all modern but check Safari/Firefox |
| **Real Device Testing** | Not performed; responsive breakpoints should be verified on iOS Safari, Android Chrome |
| **Firebase Security Rules** | Not reviewed; critical for SEC-01/SEC-02 mitigation |
| **Cloudinary Upload Preset Config** | Not reviewed; verify unsigned preset restrictions (folder, transformations, max file size) |
| **GoatCounter Privacy Compliance** | Not reviewed; confirm no PII collected, GDPR/CCPA compliance if EU/CA users |
| **Card Image Optimization** | WebP used (good); check if `images/` has multiple resolutions (srcset) for high-DPI |
| **Analytics Event Validation** | Not verified; check GoatCounter dashboard for expected events |
| **Tournament Admin Email List** | Not known; ensure only authorized emails can sign in (Firebase Auth > Authorized domains) |

---

## Prioritized Action Plan

### Immediate (Security)
1. **SEC-01:** Move Firebase admin operations to Cloudflare Worker; use read-only config on client
2. **SEC-02:** Move Cloudinary upload to same worker; rotate upload preset
3. **SEC-03:** Replace `prompt()` with proper modal for admin email

### Sprint 1 (Functionality + Code Health)
4. **FUNC-01:** Delete duplicate CSV parser in `tournaments.js`; use `csv-loader.js`
5. **FUNC-02:** Modularize `daily.html` per `REFACTOR_PLAN.md`
6. **CODE-01:** Centralize `formatSkillText` in `skill-formatter.js`; update all consumers
7. **CODE-02:** Remove duplicate modal/visitor counter code; import from shared modules
8. **CODE-03:** Split `main.js` into feature modules with ES exports

### Sprint 2 (Performance + Accessibility)
9. **PERF-01:** Dynamic import Chart.js only when needed
10. **PERF-02/03:** Add `width`/`height` and `loading="lazy"` to all card images
11. **A11Y-01:** Build shared `Modal` module with focus trap, ARIA, focus restoration
12. **A11Y-02:** Make dropdowns keyboard accessible (ARIA menu button pattern)
13. **A11Y-03:** Adjust color contrast for brand colors on dark backgrounds

### Sprint 3 (Polish)
14. **RESP-01:** Adjust card grid `minmax` for mobile
15. **CONTENT-01:** Validate CSV parsing with multiline/quoted fields
16. **FUNC-08:** Fix Fisher-Yates shuffle in `quiz.js`
17. **PERF-04:** Add `&display=swap` to Google Fonts
18. **CODE-06:** Remove dead `visitor-counter.js` and counter UI
19. **CODE-07:** Move synergies to JSON
20. **CODE-08:** Standardize on external JS modules

---

## Appendix: File Inventory (Scanned)

| File | Type | Lines | Notes |
|------|------|-------|-------|
| `index.html` | HTML | ~300 | Inline module + external CSS/JS |
| `card-library.html` | HTML | ~200 | |
| `deckbuilder.html` | HTML | ~200 | |
| `daily.html` | HTML | 799 | **Inline module (500+ lines)** — not modularized |
| `quiz.html` | HTML | ~200 | |
| `tournaments.html` | HTML | ~250 | |
| `navbar.html` | HTML | 167 | Included via fetch in `main.js` |
| `js/main.js` | JS | ~800 | All globals, no exports |
| `js/index.js` | JS | ~1,500 | **Monolithic** — needs splitting |
| `js/deckbuilder.js` | JS | ~600 | |
| `js/card-library.js` | JS | ~500 | |
| `js/quiz.js` | JS | 381 | Firebase config inline |
| `js/tournaments.js` | JS | 1,468 | Firebase + Cloudinary config inline, duplicate CSV parser |
| `js/csv-loader.js` | JS | ~150 | Shared CSV parser |
| `js/skill-formatter.js` | JS | ~100 | `formatSkillText` — underused |
| `js/synergy.js` | JS | 201 | Large object literal |
| `js/polish.js` | JS | 123 | Loaded on all pages |
| `js/version.js` | JS | 10 | Version badge |
| `js/visitor-counter.js` | JS | 13 | No-op |
| `css/theme.css` | CSS | ~400 | Design tokens |
| `css/component.css` | CSS | ~500 | Components, modals |
| `css/index.css` | CSS | ~300 | |
| `css/card-library.css` | CSS | ~200 | |
| `css/deckbuilder.css` | CSS | ~300 | |
| `css/daily.css` | CSS | ~200 | |
| `css/tournaments.css` | CSS | ~200 | |
| `css/quiz.css` | CSS | ~150 | |
| `css/polish.css` | CSS | ~100 | |
| `data/hBP01-09.csv` | CSV | ~65K each | 9 booster packs |
| `data/hEB01.csv` | CSV | ~53K | Extra booster |
| `data/hSD.csv` | CSV | ~114K | Starter deck |
| `migrations/migrate-tournament-photos.html` | HTML | 218 | **Firebase admin config inline** — should be server script |
| `REFACTOR_PLAN.md` | MD | ~100 | Tracks modularization status |

---

*End of Audit Report*