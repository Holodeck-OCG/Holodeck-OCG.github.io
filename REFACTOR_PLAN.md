# Refactor Plan & Progress

## Objective
Review and refactor the Holodeck-OCG.github.io codebase page by page (and shared assets) to be slimmer, cleaner, and more maintainable while preserving exact appearance, behavior, data formats, and functionality.

## Scope & Order
1. **Shared / Global Assets**: `js/main.js`, `js/utils.js`, `js/csv-loader.js`, `js/polish.js`, `js/version.js`, `css/theme.css`, `css/component.css`, `css/polish.css`
2. **`index.html`** & `js/index.js`, `css/index.css`
3. **`card-library.html`** & `js/card-library.js`
4. **`deckbuilder.html`** & `js/deckbuilder.js`
5. **`daily.html`** (and related daily scripts/styles)
6. **`quiz.html`** & `js/quiz.js`
7. **`tournaments.html`** & `js/tournaments.js`

## Rules & Constraints
- Remove unused variables, imports, dead code, commented-out blocks, debug logs, and redundant wrappers.
- Merge duplicated logic where clean and safe.
- Keep validation, security checks, accessibility attributes, and UI/UX exact behavior intact.
- Verify after changes.

## Progress
- [x] `js/csv-loader.js` — shared CSV parsing/loading, synergy, type helpers.
- [x] `js/index.js` — module; uses `csv-loader.js` + `skill-formatter.js`; removed inline duplicates (~465 lines).
- [x] `js/card-library.js` — uses shared loader; fixed missing `synergyDictionary` import.
- [x] `js/deckbuilder.js` — uses shared loader/type helpers; kept page-specific synergy + skill styling.
- [x] `js/tournaments.js` — imports `parseCSV`/`csvFilesToLoad`; kept Firebase loader.
- [x] `js/quiz.js` — uses `loadCardDatabase`; dropped unused import.
- [x] `js/navbar.js` — deleted (unused; `main.js` handles navbar).
- [x] `index.html` — `index.js` loaded as `type="module"`.
- [ ] `daily.html` — inline classic script left as-is (globals coupled to a second module script and inline handlers).
- [ ] CSS dead-code pass.

## Verification
- `node --check` passes on all ES modules.
- In-browser: index, card-library, deckbuilder, quiz, tournaments load; searches work; no JS errors (only blocked external counter/analytics).
