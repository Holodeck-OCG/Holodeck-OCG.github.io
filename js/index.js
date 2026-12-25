// 👉 NEW: Hides the translation overlay until the user un-hovers
window.hideOverlay = function (btn) {
  const cardItem = btn.closest(".card-item");
  if (cardItem) {
    cardItem.classList.add("hide-translation");
  }
};
import {
  loadCardDatabase,
  getTypeClass,
  escapeHtml,
  fallbackImage,
  collectSetCodes,
  setLabel,
  setLibraryValue,
  sortSetsNewestFirst,
  normalizeSetPrefix,
  setSortKey,
} from "./csv-loader.js?v=1.11.4";
import { formatSkillText, buildCardHtml } from "./skill-formatter.js?v=1.11.4";

let masterCardPool = [];
let cardById = new Map();
let primaryCardPool = [];
let currentFilteredPool = [];
let renderedCount = 0;
const CHUNK_SIZE = 40;

let currentSetFilter = "all";
let currentChipFilter = "";
let currentSearchQuery = "";
let currentSort = "default";
let pendingResultsReveal = false;
let filterPanelOpener = null;

/* Card reader state */
let readerBaseId = null;
let readerCardId = null;
let readerVariantIndex = 0;
let readerOpener = null;
let readerScrollY = 0;
let readerHistoryActive = false;
let readerLastTap = 0;
let readerLastTapPos = { x: 0, y: 0 };
let readerZoom = { scale: 1, tx: 0, ty: 0 };

const synergyDictionary = {
  // ── GROUPS & GENERATIONS ──
  "gen 0": ["sora", "robocosan", "azki", "miko", "suisei", "gen 0", "0th gen"],
  "gen 1": ["mel", "fubuki", "matsuri", "aki", "haato", "gen 1", "1st gen"],
  "gen 2": ["aqua", "shion", "ayame", "choco", "subaru", "gen 2", "2nd gen"],
  "gamers": ["fubuki", "mio", "okayu", "korone", "gamers"],
  "fantasy": ["pekora", "flare", "noel", "marine", "fantasy"],
  "gen 4": ["kanata", "watame", "towa", "luna", "gen 4", "4th gen"],
  "nepolabo": ["lamy", "nene", "botan", "polka", "nepolabo", "gen 5", "5th gen"],
  "holox": ["la+", "lui", "koyori", "chloe", "iroha", "holox", "gen 6", "6th gen"],
  
  "holo id": ["moona", "risu", "iofi", "reine", "ollie", "anya", "kobo", "kaela", "zeta", "holo id", "#id"],
  "area 15": ["moona", "risu", "iofi", "area 15", "id gen 1"],
  "holoro": ["ollie", "anya", "reine", "holoro", "id gen 2"],
  "holoh3ro": ["zeta", "kaela", "kobo", "holoh3ro", "h3ro", "id gen 3"],
  
  "holo en": ["calliope", "kiara", "ina'nis", "gura", "amelia", "irys", "fauna", "kronii", "mumei", "baelz", "shiori", "bijou", "nerissa", "fuwawa", "mococo", "elizabeth", "gigi", "cecilia", "raora", "holo en", "#en"],
  "myth": ["calliope", "kiara", "ina'nis", "gura", "amelia", "myth", "en gen 1"],
  "promise": ["fauna", "kronii", "mumei", "baelz", "irys", "promise"],
  "justice": ["elizabeth", "gigi", "cecilia", "raora", "justice"],
  
  "regloss": ["ao", "kanade", "ririka", "raden", "hajime", "regloss"],
  "flow glow": ["riona", "niko", "su", "mizumiya", "chihaya", "vivi", "flow glow"],
  
  "holotori": ["kiara", "mumei", "lui", "subaru", "reine", "holotori"],
  "micomet": ["miko", "suisei", "micomet"],
  "soraz": ["sora", "azki", "soraz"],
  "miocomet": ["mio", "miko", "suisei", "miocomet"],
  "shiraken": ["flare", "polka", "suisei", "miko", "noel", "shiraken", "shiranui kensetsu"],

  // ── INDIVIDUAL MASCOTS & FANDOMS ──
  "sora": ["tokino sora", "sora", "ankimo", "nun-nun", "sora-tomo"],
  "robocosan": ["robocosan", "roboco", "roboser"],
  "miko": ["sakura miko", "miko", "35p", "micomet", "mikodanye"],
  "suisei": ["hoshimachi suisei", "suisei", "micomet", "hoshiyomi"],
  "azki": ["azki", "pioneers", "soraz"],

  "mel": ["yozora mel", "mel", "kapumin"],
  "fubuki": ["shirakami fubuki", "fubuki", "sukon-bu", "mitama", "fubura", "shirakami's"],
  "matsuri": ["natsuiro matsuri", "matsuri", "matsurisu", "ebifrion"],
  "aki": ["aki rosenthal", "aki", "rose-tai"],
  "haato": ["akai haato", "haato", "haachama", "haaton"],

  "aqua": ["minato aqua", "aqua", "akukin", "aqua crew"],
  "shion": ["murasaki shion", "shion", "shiokko"],
  "ayame": ["nakiri ayame", "ayame", "nakirigumi", "poyoyo"],
  "choco": ["yuzuki choco", "choco", "chocons"],
  "subaru": ["oozora subaru", "subaru", "subatomo", "subarudo duck"],

  "mio": ["ookami mio", "mio", "mio-fa", "pigeotaurus", "taurus", "fortune telling", "tarot", "hatotaurus"],
  "okayu": ["nekomata okayu", "okayu", "onigiriya", "temari"],
  "korone": ["inugami korone", "korone", "koronesuki", "hosoinu"],

  "pekora": ["usada pekora", "pekora", "nousagi", "don-chan", "carrot"],
  "flare": ["shiranui flare", "flare", "elfriend", "pero"],
  "noel": ["shirogane noel", "noel", "shirogane order", "gyudon"],
  "marine": ["houshou marine", "marine", "houshou pirate", "dokuro-kun"],

  "kanata": ["amane kanata", "kanata", "heimin", "gorilla"],
  "watame": ["tsunomaki watame", "watame", "watamates", "watame's hammer"],
  "towa": ["tokoyami towa", "towa", "kenzoku", "bbibi"],
  "luna": ["himemori luna", "luna", "luknight"],

  "lamy": ["yukihana lamy", "lamy", "yukimin", "daifuku", "maguchi", "lamy's"],
  "nene": ["momosuzu nene", "nene", "nekko", "beetle"],
  "botan": ["shishiro botan", "botan", "ssrb", "upao"],
  "polka": ["omaru polka", "polka", "za-in"],

  "la+": ["laplus darknesss", "la+", "laplus", "plusmate", "karasu"],
  "lui": ["takane lui", "lui", "lui-tomo", "kotori"],
  "koyori": ["hakui koyori", "koyori", "kokoro", "koyori's assistant", "joshu-kun", "koyo"],
  "chloe": ["sakamata chloe", "chloe", "shiikui", "baku", "chloe's"],
  "iroha": ["kazama iroha", "iroha", "kazama-tai", "pokobe"],

  "risu": ["ayunda risu", "risu", "risuners", "riscot"],
  "moona": ["moona hoshinova", "moona", "moonafic"],
  "iofi": ["airani iofifteen", "iofi", "ioforia", "cilus"],

  "ollie": ["kureiji ollie", "ollie", "zomrades", "udin"],
  "anya": ["anya melfissa", "anya", "melfriends"],
  "reine": ["pavolia reine", "reine", "merakyat", "otomo"],

  "zeta": ["vestia zeta", "zeta", "zecretary", "bazo"],
  "kaela": ["kaela kovalskia", "kaela", "pemaloe", "kaela's"],
  "kobo": ["kobo kanaeru", "kobo", "kobokerz", "bobo", "tatang"],

  "calliope": ["mori calliope", "calliope", "deadbeats", "death-sensei"],
  "kiara": ["takanashi kiara", "kiara", "kfp"],
  "ina'nis": ["ninomae ina'nis", "ina'nis", "takodachi"],
  "gura": ["gawr gura", "gura", "chumbuds", "bloop"],
  "amelia": ["watson amelia", "amelia", "teamates", "bubba"],

  "irys": ["irys", "irystocrat", "guyrys"],
  "fauna": ["ceres fauna", "fauna", "saplings", "nemu"],
  "kronii": ["ouro kronii", "kronii", "kronies", "boros"],
  "mumei": ["nanashi mumei", "mumei", "hoomans", "friend"],
  "baelz": ["hakos baelz", "baelz", "bratz", "mr. squeaks"],

  "shiori": ["shiori novella", "shiori", "novellite", "bookmark"],
  "bijou": ["koseki bijou", "bijou", "pebbles", "ruse"],
  "nerissa": ["nerissa ravencroft", "nerissa", "jailbird"],
  "fuwawa": ["fuwawa abyssgard", "fuwawa", "ruffians", "pero", "fuwamoco"],
  "mococo": ["mococo abyssgard", "mococo", "ruffians", "pero", "fuwamoco"],

  "elizabeth": ["elizabeth rose bloodflame", "elizabeth", "rose knights"],
  "gigi": ["gigi murin", "gigi", "chattino"],
  "cecilia": ["cecilia immergreen", "cecilia", "otomatons", "cilius"],
  "raora": ["raora panthera", "raora", "ragazzini", "thorn"],

  "ao": ["hiodoshi ao", "ao"],
  "kanade": ["otonose kanade", "kanade"],
  "ririka": ["ichijou ririka", "ririka"],
  "raden": ["juufuutei raden", "raden"],
  "hajime": ["todoroki hajime", "hajime"],

  "riona": ["isaki riona", "riona"],
  "niko": ["koganei niko", "niko"],
  "su": ["mizumiya su", "su", "mizumiya"],
  "chihaya": ["rindo chihaya", "chihaya"],
  "vivi": ["kikirara vivi", "vivi"]
};

function getSynergyTerms(query) {
  const lowerQuery = query.toLowerCase().trim();

  // 1. Check exact Nicknames
  const nicknameMap = {
    ina: ["ina'nis", "ina's"],
    calli: ["calliope", "calli's"],
    bae: ["baelz", "bae's"],
    sui: ["suisei"],
    laplus: ["la+"],
    ame: ["amelia", "ame's"],
    roboco: ["robocosan"],
    kiwawa: ["kiara"],
    mei: ["mumei"],
    fwmc: ["fuwawa", "mococo", "fuwamoco"]
  };

  if (nicknameMap[lowerQuery]) {
    return nicknameMap[lowerQuery];
  }

  // 2. Check exact matches in Synergy Dictionary
  if (synergyDictionary[lowerQuery]) {
    return synergyDictionary[lowerQuery];
  }

  // 3. If no exact match is found, just return the word itself normally!
  return [lowerQuery];
}

// 👉 NEW: Map all alternative arts to their base card
window.cardVariants = {};

window.toggleAltArt = function (btn, baseId) {
  const variantKey = String(baseId || "").toLowerCase();
  let variants = window.cardVariants[variantKey] || [];
  if (!variants.length) return;
  let cardElement =
    btn.closest(".card-item") || btn.closest(".deck-history-item");
  let currentId =
    cardElement.getAttribute("data-id") ||
    cardElement.querySelector(".card-id, .proxy-stats").innerText.trim();

  let currentIndex = variants.indexOf(currentId);
  let nextIndex = (currentIndex + 1) % variants.length;
  let nextId = variants[nextIndex];
  let deck = getDeck();
  let deckIndex = deck.findIndex((c) => c.card_id === currentId);
  if (deckIndex > -1) {
    let nextCardData = masterCardPool.find((c) => c.card_id === nextId);
    if (nextCardData) {
      deck.splice(deckIndex, 1, nextCardData);
      // Save silently without triggering a re-render of the list
      localStorage.setItem("ocgCustomDeck", JSON.stringify(deck));
    }
  }

  let setPrefix = nextId.split("-")[0];
  let imagePath = `images/${setPrefix}/${nextId}.webp`;

  // 1. Update Images
  cardElement.querySelectorAll("img").forEach((img) => {
    if (!img.classList.contains("holo-logo-loader")) img.src = imagePath;
  });

  // 2. Update Text IDs
  cardElement
    .querySelectorAll(".card-id, .proxy-stats")
    .forEach((el) => (el.innerText = nextId));
  cardElement.querySelectorAll(".list-sub").forEach((el) => {
    const idSpan = el.querySelector(".list-card-id");
    if (idSpan) {
      idSpan.textContent = nextId;
      return;
    }
    let parts = el.innerText.split("•");
    if (parts.length > 1) el.innerText = `${parts[0].trim()} • ${nextId}`;
  });

  // 3. Update Data Attributes & Clicks
  if (cardElement.hasAttribute("data-id"))
    cardElement.setAttribute("data-id", nextId);
  if (
    cardElement.hasAttribute("onclick") &&
    cardElement.getAttribute("onclick").includes("addCardToDeck")
  ) {
    cardElement.setAttribute("onclick", `addCardToDeck('${nextId}')`);
  }

  // 4. Update Bookmark Buttons
  cardElement
    .querySelectorAll(".bookmark-btn, .btn-bookmark-toggle")
    .forEach((b) => {
      b.setAttribute("data-card-id", nextId);
      let oldClick = b.getAttribute("onclick");
      if (oldClick.includes("removeCardFromDeckByCardId"))
        b.setAttribute(
          "onclick",
          `event.stopPropagation(); window.removeCardFromDeckByCardId('${nextId}')`,
        );
      else if (oldClick.includes("handleAddClick"))
        b.setAttribute(
          "onclick",
          `event.stopPropagation(); window.handleAddClick('${nextId}')`,
        );
      else if (oldClick.includes("toggleBookmarkFromSheet"))
        b.setAttribute(
          "onclick",
          `event.stopPropagation(); window.toggleBookmarkFromSheet('${nextId}')`,
        );
    });

  // 5. Update Premium Border Class
  if (nextId.match(/_(OUR|SEC|UR|HR|SR)$/i))
    cardElement.classList.add("premium-alt-art");
  else cardElement.classList.remove("premium-alt-art");

  if (typeof updateBookmarkButtons === "function") updateBookmarkButtons();
};

/**
 * Build the set filter from the loaded pool so a new set CSV needs no HTML
 * edit. Options stay newest-first and only list sets that actually match at
 * least one card id (the filter is a prefix match).
 */
const CHIP_LABELS = {
  "": "All Cards",
  support: "Support",
  PC: "PC",
  oshi: "Oshi",
  cheer: "Cheer",
  "#debut": "Debut",
  "#1st": "1st",
  "#2nd": "2nd",
  "#buzz": "Buzz",
  _SR: "Premium SR",
  _HR: "Premium HR",
  _UR: "Premium UR",
  _OUR: "Premium OUR",
  _SEC: "Premium SEC",
};

const SORT_LABELS = {
  default: "Default",
  "name-asc": "Name A–Z",
  "name-desc": "Name Z–A",
  "set-newest": "Newest set",
  "set-oldest": "Oldest set",
};

function chipLabel(tag) {
  return CHIP_LABELS[tag] || tag;
}

function populateSetOptions(pool) {
  const selects = [
    document.getElementById("set-select"),
    document.getElementById("filter-set-select"),
  ].filter(Boolean);
  if (!selects.length) return;

  const options = sortSetsNewestFirst(collectSetCodes(pool))
    .map((code) => {
      const value = setLibraryValue(code);
      const hasCards = pool.some(
        (card) =>
          (card.card_id || "").startsWith(value) ||
          (card.source_sets || []).includes(value),
      );
      if (!hasCards) return "";
      const label = setLabel(code);
      const suffix = label && label !== code ? ` (${label})` : "";
      return `<option value="${escapeHtml(value)}">${escapeHtml(value)}${escapeHtml(suffix)}</option>`;
    })
    .filter(Boolean);

  if (!options.length) return; // keep the static fallback options
  const optionsHtml = `<option value="all">All Sets</option>${options.join("")}`;
  selects.forEach((select) => {
    select.innerHTML = optionsHtml;
  });
}

async function initializeDatabase() {
  masterCardPool = await loadCardDatabase();
  cardById = new Map(masterCardPool.map((card) => [card.card_id, card]));
  primaryCardPool = [];
  currentSearchQuery = "";
  currentChipFilter = "";
  currentSetFilter = "all";
  currentSort = "default";

  const searchInput = document.getElementById("search-db-input");
  if (searchInput) searchInput.value = "";
  updateSearchClearState();

  populateSetOptions(masterCardPool);

  // Preselect a set filter from ?set= (used by the landing page set cards)
  const params = new URLSearchParams(window.location.search);
  const requestedSet = params.get("set");
  if (requestedSet) {
    const setSelect = document.getElementById("set-select");
    const hasOption =
      setSelect &&
      Array.from(setSelect.options).some((o) => o.value === requestedSet);
    if (hasOption) currentSetFilter = requestedSet;
  }

  renderCardPool("");
}

document.getElementById("set-select").addEventListener("change", (e) => {
  currentSetFilter = e.target.value;
  syncFilterControls();
  renderCardPool(currentSearchQuery);
});

const filterSetSelect = document.getElementById("filter-set-select");
if (filterSetSelect) {
  filterSetSelect.addEventListener("change", (e) => {
    currentSetFilter = e.target.value;
    syncFilterControls();
    markFilterPanelChanged();
    renderCardPool(currentSearchQuery);
  });
}

const sortSelect = document.getElementById("sort-select");
if (sortSelect) {
  sortSelect.addEventListener("change", (e) => {
    currentSort = e.target.value || "default";
    syncFilterControls();
    markFilterPanelChanged();
    renderCardPool(currentSearchQuery);
  });
}

const desktopSortSelect = document.getElementById("sort-select-desktop");
if (desktopSortSelect) {
  desktopSortSelect.addEventListener("change", (e) => {
    currentSort = e.target.value || "default";
    syncFilterControls();
    renderCardPool(currentSearchQuery);
  });
}

function updateSearchClearState() {
  const input = document.getElementById("search-db-input");
  const bar = input?.closest(".search-bar");
  const clearBtn = document.getElementById("search-clear");
  const hasValue = Boolean(input && input.value.length);
  if (bar) bar.classList.toggle("has-value", hasValue);
  if (clearBtn) {
    clearBtn.hidden = !hasValue;
    clearBtn.disabled = !hasValue;
  }
}

/* ── FILTER CHIP + ACTIVE FILTER SYSTEM ── */
window.setChipFilter = function (tag) {
  currentChipFilter = tag || "";
  syncFilterControls();
  markFilterPanelChanged();
  renderCardPool(currentSearchQuery);
};

function syncFilterControls() {
  const setSelect = document.getElementById("set-select");
  if (setSelect) setSelect.value = currentSetFilter;
  const panelSetSelect = document.getElementById("filter-set-select");
  if (panelSetSelect) panelSetSelect.value = currentSetFilter;
  const panelSortSelect = document.getElementById("sort-select");
  if (panelSortSelect) panelSortSelect.value = currentSort;
  const desktopSort = document.getElementById("sort-select-desktop");
  if (desktopSort) desktopSort.value = currentSort;

  document.querySelectorAll(".chip[data-chip]").forEach((chip) => {
    const chipValue = chip.dataset.chip || "";
    const isActive =
      currentChipFilter === ""
        ? chipValue === ""
        : chipValue === currentChipFilter;
    chip.classList.toggle("active", isActive);
    chip.setAttribute("aria-pressed", String(isActive));
  });
}

function renderActiveFilterChips() {
  const container = document.getElementById("active-filters");
  if (!container) return;

  const chips = [];
  if (currentChipFilter) {
    chips.push({ key: "chip", label: chipLabel(currentChipFilter) });
  }
  if (currentSetFilter !== "all") {
    chips.push({ key: "set", label: `Set: ${getSetLabel(currentSetFilter)}` });
  }
  if (currentSort !== "default") {
    chips.push({ key: "sort", label: `Sort: ${SORT_LABELS[currentSort] || currentSort}` });
  }

  const hasSearch = Boolean(currentSearchQuery.trim());
  if (!chips.length && !hasSearch) {
    container.innerHTML = "";
    container.classList.remove("has-filters");
    return;
  }

  const count = currentFilteredPool.length;
  const countLabel = `${count.toLocaleString()} result${count === 1 ? "" : "s"}`;
  const rawQuery = currentSearchQuery.trim();
  const queryLabel = rawQuery.length > 26 ? `${rawQuery.slice(0, 25)}…` : rawQuery;
  const searchChip = hasSearch
    ? `<button type="button" class="active-filter-chip active-filter-chip-search" onclick="window.clearSearchOnly()" aria-label="Clear search ${escapeHtml(rawQuery)}"><i class="ti ti-search" aria-hidden="true"></i><span>${escapeHtml(queryLabel)}</span><i class="ti ti-x" aria-hidden="true"></i></button>`
    : "";
  container.innerHTML = `${searchChip}${chips
    .map(
      (chip) =>
        `<button type="button" class="active-filter-chip" onclick="window.removeActiveFilter('${chip.key}')" aria-label="Remove ${escapeHtml(chip.label)} filter">${escapeHtml(chip.label)}<i class="ti ti-x" aria-hidden="true"></i></button>`,
    )
    .join("")}<span class="active-filter-count" aria-live="polite">${countLabel}</span>`;
  container.classList.add("has-filters");
}

window.clearSearchOnly = function () {
  currentSearchQuery = "";
  const searchInput = document.getElementById("search-db-input");
  if (searchInput) searchInput.value = "";
  updateSearchClearState();
  renderCardPool("");
  searchInput?.focus({ preventScroll: true });
};

function markFilterPanelChanged() {
  if (document.getElementById("filter-panel")?.classList.contains("open")) {
    pendingResultsReveal = true;
  }
}

function isFilterPanelOpen() {
  return Boolean(document.getElementById("filter-panel")?.classList.contains("open"));
}

window.openFilterPanel = function () {
  const panel = document.getElementById("filter-panel");
  const overlay = document.getElementById("filter-overlay");
  if (!panel || !overlay) return;
  filterPanelOpener = document.activeElement;
  syncFilterControls();
  updateFilterUiMeta();
  panel.classList.add("open");
  overlay.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  document.body.classList.add("scroll-locked");
  panel.querySelector(".filter-panel-close")?.focus({ preventScroll: true });
};

window.closeFilterPanel = function () {
  const panel = document.getElementById("filter-panel");
  const overlay = document.getElementById("filter-overlay");
  if (!panel || !overlay || !panel.classList.contains("open")) return;
  panel.classList.remove("open");
  overlay.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  document.body.classList.remove("scroll-locked");
  if (filterPanelOpener && typeof filterPanelOpener.focus === "function") {
    filterPanelOpener.focus({ preventScroll: true });
  }
  filterPanelOpener = null;
  if (pendingResultsReveal) {
    pendingResultsReveal = false;
    requestAnimationFrame(scrollToResultsStart);
  }
};

window.toggleBookmarksPanel = function () {
  const panel = document.getElementById("bookmarks-panel");
  const btn = document.getElementById("bookmarks-toggle");
  if (!panel || !btn) return;
  const expanded = panel.classList.toggle("bookmarks-expanded");
  btn.setAttribute("aria-expanded", String(expanded));
  const label = btn.querySelector(".bookmarks-toggle-label");
  if (label) label.textContent = expanded ? "Hide" : "Show";
};

function updateFilterUiMeta() {
  const count = currentFilteredPool.length;
  renderActiveFilterChips();

  const panelCount = document.getElementById("filter-panel-count");
  if (panelCount) panelCount.textContent = String(count);

  const activeCount =
    (currentChipFilter ? 1 : 0) +
    (currentSetFilter !== "all" ? 1 : 0) +
    (currentSort !== "default" ? 1 : 0);
  const badge = document.getElementById("filter-count-badge");
  if (badge) {
    badge.textContent = String(activeCount);
    badge.hidden = activeCount === 0;
  }
  const trigger = document.getElementById("open-filters");
  if (trigger) {
    trigger.setAttribute(
      "aria-label",
      activeCount
        ? `Open filters and sorting (${activeCount} active)`
        : "Open filters and sorting",
    );
  }
}

window.removeActiveFilter = function (key) {
  if (key === "chip") currentChipFilter = "";
  else if (key === "set") currentSetFilter = "all";
  else if (key === "sort") currentSort = "default";
  syncFilterControls();
  renderCardPool(currentSearchQuery);
};

window.resetFilters = function () {
  currentChipFilter = "";
  currentSetFilter = "all";
  currentSort = "default";
  syncFilterControls();
  markFilterPanelChanged();
  renderCardPool(currentSearchQuery);
};

window.clearSearchAndFilters = function () {
  currentSearchQuery = "";
  currentChipFilter = "";
  currentSetFilter = "all";
  currentSort = "default";
  const searchInput = document.getElementById("search-db-input");
  if (searchInput) searchInput.value = "";
  updateSearchClearState();
  syncFilterControls();
  closeFilterPanel();
  renderCardPool("");
  searchInput?.focus({ preventScroll: true });
};

function getSetLabel(setValue) {
  const select =
    document.getElementById("filter-set-select") ||
    document.getElementById("set-select");
  const option = select
    ? Array.from(select.options).find((opt) => opt.value === setValue)
    : null;
  return option && option.value !== "all" ? option.textContent : setValue;
}

function buildEmptyStateHtml() {
  const parts = [];
  const query = currentSearchQuery.trim();
  if (query) parts.push(`the search “${escapeHtml(query)}”`);
  if (currentChipFilter) parts.push(`the ${escapeHtml(chipLabel(currentChipFilter))} filter`);
  if (currentSetFilter !== "all") parts.push(`set ${escapeHtml(getSetLabel(currentSetFilter))}`);
  const matchText = parts.length
    ? `Nothing matches ${parts.join(" + ")} with the current filters.`
    : "No cards match the current filters.";

  return `<div class="empty-state empty-state-rich" role="status">
    <div class="empty-state-icon"><i class="ti ti-filter-off" aria-hidden="true"></i></div>
    <h3>No cards found</h3>
    <p>${matchText} Try a shorter name, a card ID, a type, or a #tag.</p>
    <button type="button" class="btn-action primary" onclick="window.clearSearchAndFilters()">
      <i class="ti ti-refresh" aria-hidden="true"></i> Clear search &amp; filters
    </button>
  </div>`;
}

function scrollToResultsStart() {
  if (window.innerWidth > 1199) return;
  const tools = document.querySelector(".db-tools");
  const pool = document.getElementById("scanned-pool");
  if (!tools || !pool) return;
  const toolsRect = tools.getBoundingClientRect();
  const poolRect = pool.getBoundingClientRect();
  const desiredTop = toolsRect.bottom + 8;
  if (poolRect.top < desiredTop || poolRect.top > window.innerHeight * 0.65) {
    window.scrollBy({ top: poolRect.top - desiredTop, behavior: "auto" });
  }
}

window.setView = function (mode) {
  const dbGrid = document.getElementById("scanned-pool");
  const gridBtn = document.getElementById("btn-grid-view");
  const listBtn = document.getElementById("btn-list-view");
  const isList = mode === "list";
  if (!dbGrid) return;

  dbGrid.classList.toggle("list-view", isList);
  if (gridBtn) {
    gridBtn.classList.toggle("active", !isList);
    gridBtn.setAttribute("aria-pressed", String(!isList));
  }
  if (listBtn) {
    listBtn.classList.toggle("active", isList);
    listBtn.setAttribute("aria-pressed", String(isList));
  }
  document.querySelectorAll(".filter-view-toggle [data-view]").forEach((btn) => {
    const active = btn.dataset.view === mode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
};

window.toggleAccordion = function (element) {
  const cardItem = element.closest(".card-item");
  const allExpanded = document.querySelectorAll(".card-item.expanded");
  allExpanded.forEach((acc) => {
    if (acc !== cardItem) {
      acc.classList.remove("expanded");
      acc.querySelector(".list-content").style.maxHeight = null;
    }
  });

  cardItem.classList.toggle("expanded");
  const content = cardItem.querySelector(".list-content");

  if (cardItem.classList.contains("expanded")) {
    content.style.maxHeight = content.scrollHeight + 50 + "px";
    setTimeout(() => {
      cardItem.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 250);
  } else {
    content.style.maxHeight = null;
  }
};

function getDeck() {
  return localStorage.getItem("ocgCustomDeck")
    ? JSON.parse(localStorage.getItem("ocgCustomDeck"))
    : [];
}

function saveDeck(deckArray) {
  localStorage.setItem("ocgCustomDeck", JSON.stringify(deckArray));
  renderDeck();
  updateBookmarkButtons();
}

function addCardToDeck(cardData) {
  let deck = getDeck();
  if (!deck.some((card) => card.card_id === cardData.card_id)) {
    deck.push(cardData);
    saveDeck(deck);
  }
}

function updateBookmarkButtons() {
  const savedCardIds = new Set(getDeck().map((c) => c.card_id));
  document.querySelectorAll(".bookmark-btn").forEach((btn) => {
    const cardId = btn.getAttribute("data-card-id");
    if (savedCardIds.has(cardId)) {
      btn.className = "bookmark-btn saved";
      btn.innerHTML = "<i class='ti ti-star-filled'></i>";
      btn.onclick = (e) => {
        e.stopPropagation();
        removeCardFromDeckByCardId(cardId);
      };
    } else {
      btn.className = "bookmark-btn unsaved";
      btn.innerHTML = "<i class='ti ti-star'></i>";
      btn.onclick = (e) => {
        e.stopPropagation();
        window.handleAddClick(cardId);
      };
    }
  });
}

function removeCardFromDeckByCardId(cardId) {
  let deck = getDeck();
  const index = deck.findIndex((c) => c.card_id === cardId);
  if (index > -1) {
    deck.splice(index, 1);
    saveDeck(deck);
  }
}

function createCardMatcher(searchQuery) {
  const raw = String(searchQuery || "").trim().toLowerCase();
  if (!raw) return () => true;

  let rawQuery = raw;
  const queryWords = [];

  // Extract multi-word synergy keys first so they don't get split.
  Object.keys(synergyDictionary).forEach((key) => {
    if (key.includes(" ") && rawQuery.includes(key)) {
      queryWords.push(key);
      rawQuery = rawQuery.replace(key, "").trim();
    }
  });

  // Split whatever is left into individual words.
  if (rawQuery) {
    queryWords.push(
      ...rawQuery.split(/\s+/).map((word) => {
        if (["sr", "hr", "ur", "our", "sec"].includes(word)) return "_" + word;
        return word;
      }),
    );
  }

  if (queryWords.length === 0) return () => true;

  const fullPhrase = raw;
  const isMultiWordSearch =
    fullPhrase.includes(" ") &&
    !Object.keys(synergyDictionary).includes(fullPhrase);
  const hasDirectNameMatch = isMultiWordSearch
    ? masterCardPool.some(
        (c) => c.card_name && c.card_name.toLowerCase().includes(fullPhrase),
      )
    : false;

  return (card) => {
    const nameSafe = card.card_name ? card.card_name.toLowerCase() : "";
    const idSafe = card.card_id ? card.card_id.toLowerCase() : "";
    const typeSafe = card.raw_type
      ? card.raw_type
      : card.card_type
        ? card.card_type.toLowerCase()
        : "";
    const skillSafe = card.skills_text ? card.skills_text.toLowerCase() : "";
    const bloomSafe = card.bloom_level ? card.bloom_level.toLowerCase() : "";

    // Prioritize exact multi-word phrase matches in the card name.
    if (isMultiWordSearch) {
      if (nameSafe.includes(fullPhrase)) return true;
      if (hasDirectNameMatch) return false;
    }

    // The card must match EVERY word typed. Search is case-insensitive.
    return queryWords.every((word) => {
      const synergyTerms = getSynergyTerms(word);

      return synergyTerms.some((term) => {
        const strictTypes = [
          "oshi",
          "holomem",
          "support",
          "cheer",
          "tool",
          "event",
          "mascot",
          "fan",
          "staff",
          "item",
          "limited",
          "debut",
          "1st",
          "2nd",
          "spot",
        ];
        if (strictTypes.includes(term))
          return typeSafe.includes(term) || bloomSafe.includes(term);
        if (term.startsWith("#"))
          return (
            skillSafe.includes(term) ||
            nameSafe.includes(term) ||
            bloomSafe.includes(term.substring(1))
          );

        const strictHolomemNames = [
          "sora", "robocosan", "miko", "suisei", "azki",
          "mel", "fubuki", "matsuri", "aki", "haato", "haachama",
          "aqua", "shion", "ayame", "choco", "subaru",
          "mio", "okayu", "korone",
          "pekora", "flare", "noel", "marine",
          "kanata", "watame", "towa", "luna",
          "lamy", "nene", "botan", "polka",
          "la+", "lui", "koyori", "chloe", "iroha",
          "moona", "risu", "iofi",
          "ollie", "anya", "reine",
          "zeta", "kaela", "kobo",
          "calliope", "kiara", "ina'nis", "gura", "amelia",
          "irys", "fauna", "kronii", "mumei", "baelz",
          "shiori", "bijou", "nerissa", "fuwawa", "mococo", "fuwamoco",
          "elizabeth", "gigi", "cecilia", "raora",
          "ao", "kanade", "ririka", "raden", "hajime",
          "riona", "niko", "su", "chihaya", "vivi",
          "kyoko", "mela", "sophia", "tsuzuri",
        ];

        if (strictHolomemNames.includes(term)) {
          const isDirectMatch =
            nameSafe.split(" ").includes(term) ||
            nameSafe === term ||
            skillSafe.includes(`#${term}`);
          const isSupportMatch =
            (card.card_type === "Support" || card.card_type === "Cheer") &&
            (nameSafe.includes(term) || skillSafe.includes(term));

          return isDirectMatch || isSupportMatch;
        }

        return (
          nameSafe.includes(term) ||
          idSafe.includes(term) ||
          typeSafe.includes(term) ||
          skillSafe.includes(term) ||
          bloomSafe.includes(term)
        );
      });
    });
  };
}

function getVariantCardsForBase(baseId) {
  const ids = window.cardVariants?.[String(baseId).toLowerCase()] || [baseId];
  return ids
    .map((id) => cardById.get(id) || masterCardPool.find((c) => c.card_id === id))
    .filter(Boolean);
}

function getPrimaryCardPool() {
  if (primaryCardPool.length) return primaryCardPool;
  const seen = new Set();
  const baseCards = [];
  masterCardPool.forEach((card) => {
    const baseId = card.card_id.split("_")[0];
    const variantKey = baseId.toLowerCase();
    if (seen.has(variantKey)) return;
    seen.add(variantKey);
    const primaryId = window.cardVariants?.[variantKey]?.[0] || baseId;
    baseCards.push(cardById.get(primaryId) || cardById.get(baseId) || card);
  });
  primaryCardPool = baseCards.sort((a, b) => a.card_id.localeCompare(b.card_id));
  return primaryCardPool;
}

function sortCardPool(pool) {
  const sorted = [...pool];
  const byName = (a, b) =>
    (a.card_name || "").localeCompare(b.card_name || "", undefined, {
      sensitivity: "base",
    }) || a.card_id.localeCompare(b.card_id);
  const bySetKey = (card) => setSortKey(normalizeSetPrefix(card.card_id));

  if (currentSort === "name-asc") sorted.sort(byName);
  else if (currentSort === "name-desc") sorted.sort((a, b) => byName(b, a));
  else if (currentSort === "set-newest") {
    sorted.sort((a, b) => bySetKey(b) - bySetKey(a) || a.card_id.localeCompare(b.card_id));
  } else if (currentSort === "set-oldest") {
    sorted.sort((a, b) => bySetKey(a) - bySetKey(b) || a.card_id.localeCompare(b.card_id));
  } else {
    sorted.sort((a, b) => a.card_id.localeCompare(b.card_id));
  }
  return sorted;
}

function renderCardPool(searchQuery) {
  const poolContainer = document.getElementById("scanned-pool");
  const countDisplay = document.getElementById("cardCount");
  if (masterCardPool.length === 0 || !poolContainer) return;

  if (typeof searchQuery === "string") currentSearchQuery = searchQuery;

  const searchMatcher = createCardMatcher(currentSearchQuery);
  const chipMatcher = createCardMatcher(currentChipFilter);
  const hasSearch = Boolean(currentSearchQuery.trim());
  const hasChip = Boolean(currentChipFilter);

  const filtered = getPrimaryCardPool().filter((card) => {
    const matchesSetFilter =
      currentSetFilter === "all" ||
      (card.card_id ? card.card_id.startsWith(currentSetFilter) : false) ||
      (card.source_sets || []).includes(currentSetFilter);
    if (!matchesSetFilter) return false;

    // Match against every version of the card, but show the base card once.
    const variants = getVariantCardsForBase(card.card_id.split("_")[0]);
    if (hasSearch && !variants.some((variant) => searchMatcher(variant))) {
      return false;
    }
    if (hasChip && !variants.some((variant) => chipMatcher(variant))) {
      return false;
    }
    return true;
  });

  currentFilteredPool = sortCardPool(filtered);
  poolContainer.innerHTML = "";
  renderedCount = 0;
  if (countDisplay) countDisplay.textContent = currentFilteredPool.length;
  syncFilterControls();
  updateFilterUiMeta();

  if (currentFilteredPool.length === 0) {
    poolContainer.innerHTML = buildEmptyStateHtml();
    resetChunkSentinel();
  } else {
    resetChunkSentinel();
    loadNextChunk();
  }

  const filterPanelOpen = document
    .getElementById("filter-panel")
    ?.classList.contains("open");
  if (filterPanelOpen) {
    pendingResultsReveal = true;
  } else if (!document.body.classList.contains("scroll-locked")) {
    scrollToResultsStart();
  }
}

function loadNextChunk() {
  const poolContainer = document.getElementById("scanned-pool");
  const currentBookmarks = getDeck();
  const savedCardIds = new Set(currentBookmarks.map((c) => c.card_id));

  const endIndex = Math.min(
    renderedCount + CHUNK_SIZE,
    currentFilteredPool.length,
  );
  let htmlBuilder = "";

  for (let i = renderedCount; i < endIndex; i++) {
    const card = currentFilteredPool[i];
    const isSaved = savedCardIds.has(card.card_id);
    htmlBuilder += buildCardHtml(card, isSaved); // 👉 Uses the helper
  }
  poolContainer.insertAdjacentHTML("beforeend", htmlBuilder);
  renderedCount = endIndex;

  const targetUnrevealed = poolContainer.querySelectorAll(
    ".card-item:not(.fade-in)",
  );
  targetUnrevealed.forEach((card, index) => {
    setTimeout(() => {
      card.classList.add("fade-in");
    }, index * 20);
  });

  ensureChunkSentinel();
}

// Desktop: the database pane scrolls on its own
let chunkQueued = false;
function queueChunk() {
  if (chunkQueued) return;
  chunkQueued = true;
  requestAnimationFrame(() => {
    chunkQueued = false;
    if (renderedCount < currentFilteredPool.length) loadNextChunk();
  });
}

/* ── INFINITE SCROLL SENTINEL ──
   One IntersectionObserver handles both layouts: the desktop pane and the
   full-page scroll on tablets/phones. It also survives the case where a
   scroll event never fires (e.g. short lists, momentum scrolling). */
let chunkObserver = null;

function ensureChunkSentinel() {
  const pool = document.getElementById("scanned-pool");
  if (!pool) return;

  if (!chunkObserver && "IntersectionObserver" in window) {
    chunkObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) queueChunk();
      },
      { rootMargin: "600px 0px" },
    );
  }

  let sentinel = document.getElementById("chunk-sentinel");
  if (!sentinel) {
    sentinel = document.createElement("div");
    sentinel.id = "chunk-sentinel";
    sentinel.setAttribute("aria-hidden", "true");
  }
  // Re-append so the sentinel always trails the newest chunk of cards.
  pool.appendChild(sentinel);
  if (chunkObserver) chunkObserver.observe(sentinel);
}

function resetChunkSentinel() {
  if (chunkObserver) chunkObserver.disconnect();
  const sentinel = document.getElementById("chunk-sentinel");
  if (sentinel) sentinel.remove();
}

document.getElementById("scanned-pool").addEventListener("scroll", function () {
  if (window.innerWidth <= 1199) return;
  if (this.scrollTop + this.clientHeight >= this.scrollHeight - 600) {
    queueChunk();
  }
});

// Tablet + phone: the page itself scrolls
window.addEventListener(
  "scroll",
  function () {
    if (window.innerWidth > 1199) return;
    const nearBottom =
      window.innerHeight + window.scrollY >=
      document.documentElement.scrollHeight - 800;
    if (nearBottom) queueChunk();
  },
  { passive: true },
);

/* ── CARD READER (full-screen on phones, side panel on tablets) ── */
function getReaderCard(cardId) {
  return cardById.get(cardId) || masterCardPool.find((c) => c.card_id === cardId);
}

function getReaderVariantIds(baseId) {
  const raw = window.cardVariants?.[String(baseId || "").toLowerCase()];
  const ids = Array.isArray(raw) ? raw.filter(Boolean) : [];
  const ordered = [];
  if (cardById.has(baseId)) ordered.push(baseId);
  ids.forEach((id) => {
    if (!ordered.includes(id)) ordered.push(id);
  });
  return ordered.filter((id) => cardById.has(id));
}

function resetReaderZoomState() {
  readerZoom = { scale: 1, tx: 0, ty: 0 };
}

function clampReaderZoom() {
  const stage = document.getElementById("reader-image-stage");
  if (!stage) return;
  const rect = stage.getBoundingClientRect();
  const scale = readerZoom.scale;
  if (scale <= 1) {
    readerZoom = { scale: 1, tx: 0, ty: 0 };
    return;
  }
  const minTx = -(scale - 1) * rect.width;
  const minTy = -(scale - 1) * rect.height;
  readerZoom.tx = Math.min(0, Math.max(minTx, readerZoom.tx));
  readerZoom.ty = Math.min(0, Math.max(minTy, readerZoom.ty));
}

function applyReaderZoom() {
  const stage = document.getElementById("reader-image-stage");
  const layer = document.getElementById("reader-image-layer");
  const level = document.getElementById("reader-zoom-level");
  if (layer) {
    layer.style.transform = `translate3d(${readerZoom.tx}px, ${readerZoom.ty}px, 0) scale(${readerZoom.scale})`;
  }
  if (stage) stage.classList.toggle("zoomed", readerZoom.scale > 1.01);
  if (level) level.textContent = `${Math.round(readerZoom.scale * 100)}%`;
}

function resetReaderZoom() {
  resetReaderZoomState();
  applyReaderZoom();
}

function zoomReaderAt(newScale, pointX, pointY) {
  const scale = Math.min(4, Math.max(1, newScale));
  const previousScale = readerZoom.scale;
  if (Math.abs(scale - previousScale) < 0.001) return;
  const ratio = scale / previousScale;
  readerZoom.scale = scale;
  readerZoom.tx = pointX - (pointX - readerZoom.tx) * ratio;
  readerZoom.ty = pointY - (pointY - readerZoom.ty) * ratio;
  if (scale <= 1) resetReaderZoomState();
  else clampReaderZoom();
  applyReaderZoom();
}

function initReaderInteractions(stage) {
  if (!stage) return;
  const pointers = new Map();
  let gesture = null;

  const zoomButtons = [
    ["reader-zoom-out", -0.5],
    ["reader-zoom-in", 0.5],
  ];
  zoomButtons.forEach(([id, delta]) => {
    document.getElementById(id)?.addEventListener("click", () => {
      const rect = stage.getBoundingClientRect();
      zoomReaderAt(readerZoom.scale + delta, rect.width / 2, rect.height / 2);
    });
  });
  document.getElementById("reader-zoom-reset")?.addEventListener("click", () => {
    resetReaderZoom();
  });

  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      gesture = {
        type: readerZoom.scale > 1.01 ? "pan" : "swipe",
        startX: e.clientX,
        startY: e.clientY,
        startTx: readerZoom.tx,
        startTy: readerZoom.ty,
        startTime: Date.now(),
      };
    } else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const rect = stage.getBoundingClientRect();
      const dist =
        Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      gesture = {
        type: "pinch",
        startDist: dist,
        startScale: readerZoom.scale,
        startTx: readerZoom.tx,
        startTy: readerZoom.ty,
        midStart: {
          x: (pts[0].x + pts[1].x) / 2 - rect.left,
          y: (pts[0].y + pts[1].y) / 2 - rect.top,
        },
      };
    }
  });

  stage.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (gesture.type === "pinch" && pointers.size >= 2) {
      const pts = [...pointers.values()];
      const rect = stage.getBoundingClientRect();
      const dist =
        Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const mid = {
        x: (pts[0].x + pts[1].x) / 2 - rect.left,
        y: (pts[0].y + pts[1].y) / 2 - rect.top,
      };
      const target = Math.min(
        4,
        Math.max(1, gesture.startScale * (dist / gesture.startDist)),
      );
      const ratio = target / gesture.startScale;
      readerZoom.scale = target;
      readerZoom.tx =
        gesture.midStart.x -
        (gesture.midStart.x - gesture.startTx) * ratio +
        (mid.x - gesture.midStart.x);
      readerZoom.ty =
        gesture.midStart.y -
        (gesture.midStart.y - gesture.startTy) * ratio +
        (mid.y - gesture.midStart.y);
      if (target <= 1.001) resetReaderZoomState();
      else clampReaderZoom();
      applyReaderZoom();
      return;
    }

    if (gesture.type === "pan" && pointers.size === 1) {
      readerZoom.tx = gesture.startTx + (e.clientX - gesture.startX);
      readerZoom.ty = gesture.startTy + (e.clientY - gesture.startY);
      clampReaderZoom();
      applyReaderZoom();
    }
  });

  const finishPointer = (e, cancelled) => {
    if (!pointers.has(e.pointerId)) return;
    const finishedGesture = gesture;
    const pointersBefore = pointers.size;
    pointers.delete(e.pointerId);

    if (pointers.size === 1) {
      const remaining = [...pointers.values()][0];
      gesture = {
        type: readerZoom.scale > 1.01 ? "pan" : "swipe",
        startX: remaining.x,
        startY: remaining.y,
        startTx: readerZoom.tx,
        startTy: readerZoom.ty,
        startTime: Date.now(),
      };
      return;
    }
    if (pointers.size > 0) return;

    gesture = null;
    if (
      cancelled ||
      !finishedGesture ||
      finishedGesture.type !== "swipe" ||
      pointersBefore !== 1
    ) {
      return;
    }

    const dx = e.clientX - finishedGesture.startX;
    const dy = e.clientY - finishedGesture.startY;
    const elapsed = Date.now() - finishedGesture.startTime;

    // Horizontal swipe navigates between results while the art is not zoomed.
    if (
      Math.abs(dx) >= 56 &&
      Math.abs(dx) > Math.abs(dy) * 1.4 &&
      elapsed < 800
    ) {
      if (dx < 0) window.readerNext();
      else window.readerPrev();
      return;
    }

    // Double-tap toggles zoom at the tapped point.
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && elapsed < 350) {
      const now = Date.now();
      const isDoubleTap =
        now - readerLastTap < 320 &&
        Math.hypot(
          e.clientX - readerLastTapPos.x,
          e.clientY - readerLastTapPos.y,
        ) < 42;
      if (isDoubleTap) {
        readerLastTap = 0;
        if (readerZoom.scale > 1.01) {
          resetReaderZoom();
        } else {
          const rect = stage.getBoundingClientRect();
          zoomReaderAt(2.4, e.clientX - rect.left, e.clientY - rect.top);
        }
      } else {
        readerLastTap = now;
        readerLastTapPos = { x: e.clientX, y: e.clientY };
      }
    }
  };

  stage.addEventListener("pointerup", (e) => finishPointer(e, false));
  stage.addEventListener("pointercancel", (e) => finishPointer(e, true));
}

function buildReaderContentHtml(card) {
  const variantIds = getReaderVariantIds(readerBaseId);
  const altCount = Math.max(0, variantIds.length - 1);
  const isAlt = readerVariantIndex > 0;
  const altNumber = Math.min(readerVariantIndex, altCount);
  const { formattedTagsHtml, formattedSkillHtml, formattedArtsHtml } =
    formatSkillText(card);
  const typeClass = getTypeClass(card.card_type);
  const type = escapeHtml(card.card_type || "Type");
  const safeBloom = escapeHtml(card.bloom_level || "");
  const level = safeBloom ? `[${safeBloom}] ` : "";
  const safeName = escapeHtml(card.card_name);
  const safeId = escapeHtml(card.card_id);
  const setPrefix = card.card_id.split("-")[0];
  const imagePath = card.thumbnail
    ? card.thumbnail
    : `images/${setPrefix}/${card.card_id}.webp`;
  const versionLabel = isAlt
    ? `Alt art${altCount > 1 ? ` ${altNumber}/${altCount}` : ""}`
    : "Standard art";
  const hpHtml = card.hp
    ? `<div class="reader-hp">HP: ${escapeHtml(String(card.hp))}</div>`
    : "";

  return `<article class="reader-card" data-card-id="${safeId}">
    <div class="reader-media">
      <div class="reader-image-stage" id="reader-image-stage" aria-label="Card image. Pinch or double-tap to zoom.">
        <div class="reader-image-layer" id="reader-image-layer">
          <img id="sheet-card-img" src="${imagePath}" width="800" height="1120" alt="${safeName}" draggable="false" loading="eager" decoding="async" onerror="this.onerror=null; this.src='${fallbackImage}'" />
        </div>
      </div>
      <div class="reader-zoom-controls" role="group" aria-label="Image zoom">
        <button type="button" class="reader-zoom-btn" id="reader-zoom-out" aria-label="Zoom out">−</button>
        <span class="reader-zoom-level" id="reader-zoom-level" aria-live="polite">100%</span>
        <button type="button" class="reader-zoom-btn" id="reader-zoom-in" aria-label="Zoom in">+</button>
        <button type="button" class="reader-zoom-btn" id="reader-zoom-reset" aria-label="Reset zoom" title="Reset zoom"><i class="ti ti-refresh" aria-hidden="true"></i></button>
      </div>
      <p class="reader-zoom-hint">Pinch or double-tap to zoom · Swipe left/right for prev/next</p>
    </div>
    <div class="reader-info">
      <div class="reader-card-head">
        <span class="badge ${typeClass}">${type.toUpperCase()}</span>
        <span class="reader-version-pill${isAlt ? " is-alt" : ""}">${versionLabel}</span>
        <span class="reader-card-id">${safeId}</span>
      </div>
      <h2 class="reader-title" id="reader-title">${level}${safeName}</h2>
      <div class="reader-details">
        ${formattedTagsHtml}
        ${formattedSkillHtml}
        ${formattedArtsHtml}
        ${hpHtml}
      </div>
    </div>
  </article>`;
}

function renderReaderContent({ scroll = "top" } = {}) {
  const card = getReaderCard(readerCardId);
  const container = document.getElementById("sheet-content");
  if (!card || !container) return;
  const previousScroll = container.scrollTop;
  resetReaderZoomState();
  container.innerHTML = buildReaderContentHtml(card);
  container.scrollTop = scroll === "preserve" ? previousScroll : 0;
  initReaderInteractions(document.getElementById("reader-image-stage"));
  applyReaderZoom();
}

function updateReaderBookmarkButton() {
  const btn = document.getElementById("reader-bookmark");
  if (!btn || !readerCardId) return;
  const saved = getDeck().some((c) => c.card_id === readerCardId);
  btn.classList.toggle("saved", saved);
  btn.setAttribute("aria-pressed", String(saved));
  btn.setAttribute("aria-label", saved ? "Remove bookmark" : "Add bookmark");
  btn.setAttribute("title", saved ? "Remove bookmark" : "Bookmark card");
  const icon = btn.querySelector("i");
  if (icon) icon.className = saved ? "ti ti-star-filled" : "ti ti-star";
}

function syncReaderChrome() {
  if (!readerBaseId) return;
  const variantIds = getReaderVariantIds(readerBaseId);
  const altCount = Math.max(0, variantIds.length - 1);
  const isAlt = readerVariantIndex > 0;
  const standardBtn = document.getElementById("reader-version-standard");
  const altBtn = document.getElementById("reader-version-alt");
  if (standardBtn) {
    standardBtn.classList.toggle("active", !isAlt);
    standardBtn.setAttribute("aria-pressed", String(!isAlt));
    standardBtn.setAttribute("aria-label", "Show standard art");
    standardBtn.title = "Show standard art";
  }
  if (altBtn) {
    altBtn.classList.toggle("active", isAlt);
    altBtn.setAttribute("aria-pressed", String(isAlt));
    altBtn.disabled = altCount === 0;
    const altNumber = Math.min(Math.max(readerVariantIndex, 1), Math.max(altCount, 1));
    const altLabel =
      altCount === 0
        ? "No alternate art for this card"
        : altCount === 1
          ? "Switch to alternate art"
          : `Switch alternate art (${altNumber} of ${altCount})`;
    altBtn.setAttribute("aria-label", altLabel);
    altBtn.title = altLabel;
    const countEl = document.getElementById("reader-alt-count");
    if (countEl) {
      countEl.textContent = altCount > 1 ? String(altCount) : "";
      countEl.hidden = altCount <= 1;
    }
  }

  const positionEl = document.getElementById("reader-position");
  if (positionEl) {
    const index = currentFilteredPool.findIndex(
      (c) => c.card_id.split("_")[0] === readerBaseId,
    );
    const total = currentFilteredPool.length;
    if (index >= 0 && total) positionEl.textContent = `${index + 1} / ${total}`;
    else if (total) positionEl.textContent = "Saved card";
    else positionEl.textContent = "Card viewer";
  }

  const prevBtn = document.getElementById("reader-prev");
  const nextBtn = document.getElementById("reader-next");
  const canNavigate = currentFilteredPool.length > 1;
  [prevBtn, nextBtn].forEach((btn) => {
    if (btn) btn.disabled = !canNavigate;
  });

  updateReaderBookmarkButton();
}

window.setReaderVersion = function (mode) {
  const variantIds = getReaderVariantIds(readerBaseId);
  if (!variantIds.length) return;
  let nextIndex = readerVariantIndex;
  if (mode === "standard") {
    nextIndex = 0;
  } else if (mode === "alt") {
    if (variantIds.length < 2) return;
    if (readerVariantIndex === 0) nextIndex = 1;
    else {
      nextIndex = readerVariantIndex + 1;
      if (nextIndex >= variantIds.length) nextIndex = 1;
    }
  }
  if (nextIndex === readerVariantIndex) return;
  readerVariantIndex = nextIndex;
  readerCardId = variantIds[nextIndex];
  renderReaderContent({ scroll: "preserve" });
  syncReaderChrome();
};

function openReaderResultAt(index) {
  const baseCard = currentFilteredPool[index];
  if (!baseCard) return;
  const baseId = baseCard.card_id.split("_")[0];
  const variantIds = getReaderVariantIds(baseId);
  if (!variantIds.length) return;
  readerBaseId = baseId;
  readerVariantIndex = 0;
  readerCardId = variantIds[0];
  renderReaderContent({ scroll: "top" });
  syncReaderChrome();
}

window.readerNext = function () {
  const total = currentFilteredPool.length;
  if (!total) return;
  const index = currentFilteredPool.findIndex(
    (c) => c.card_id.split("_")[0] === readerBaseId,
  );
  const nextIndex = index < 0 ? 0 : (index + 1) % total;
  openReaderResultAt(nextIndex);
};

window.readerPrev = function () {
  const total = currentFilteredPool.length;
  if (!total) return;
  const index = currentFilteredPool.findIndex(
    (c) => c.card_id.split("_")[0] === readerBaseId,
  );
  const prevIndex = index <= 0 ? total - 1 : index - 1;
  openReaderResultAt(prevIndex);
};

window.toggleReaderBookmark = function () {
  if (!readerCardId) return;
  window.toggleBookmarkFromSheet(readerCardId);
};

function openBottomSheet(cardId) {
  const card = getReaderCard(cardId);
  const sheet = document.getElementById("mobile-bottom-sheet");
  const overlay = document.getElementById("sheet-overlay");
  if (!card || !sheet || !overlay) return;

  const isOpen = sheet.classList.contains("open");
  const baseId = card.card_id.split("_")[0];
  const variantIds = getReaderVariantIds(baseId);
  if (!variantIds.includes(card.card_id)) variantIds.push(card.card_id);
  readerBaseId = baseId;
  readerVariantIndex = Math.max(0, variantIds.indexOf(card.card_id));
  readerCardId = variantIds[readerVariantIndex];

  if (!isOpen) {
    readerOpener = document.activeElement;
    readerScrollY = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add("reader-open");
    try {
      const previousState =
        history.state && typeof history.state === "object"
          ? history.state
          : {};
      history.pushState({ ...previousState, holodeckReader: true }, "");
      readerHistoryActive = true;
    } catch {
      readerHistoryActive = false;
    }
  }

  renderReaderContent({ scroll: isOpen ? "preserve" : "top" });
  syncReaderChrome();
  sheet.classList.add("open");
  overlay.classList.add("open");
  sheet.setAttribute("aria-hidden", "false");
  document.getElementById("reader-close")?.focus({ preventScroll: true });
}

function closeBottomSheet(fromPopstate = false) {
  const sheet = document.getElementById("mobile-bottom-sheet");
  const overlay = document.getElementById("sheet-overlay");
  if (!sheet || !sheet.classList.contains("open")) return;

  sheet.classList.remove("open");
  overlay?.classList.remove("open");
  sheet.setAttribute("aria-hidden", "true");
  document.body.classList.remove("reader-open");
  resetReaderZoom();

  if (!fromPopstate && readerHistoryActive) {
    readerHistoryActive = false;
    try {
      if (history.state && history.state.holodeckReader) history.back();
    } catch {
      /* history API unavailable */
    }
  } else {
    readerHistoryActive = false;
  }

  const restoreY = readerScrollY;
  requestAnimationFrame(() => {
    if (!sheet.classList.contains("open")) window.scrollTo(0, restoreY);
  });

  if (
    readerOpener &&
    typeof readerOpener.focus === "function" &&
    document.contains(readerOpener)
  ) {
    readerOpener.focus({ preventScroll: true });
  }
  readerOpener = null;
}

function tapToggle(el) {
  if (el.closest(".card-grid")?.classList.contains("list-view")) return;

  const cardId = el.getAttribute("data-id");
  if (cardId) openBottomSheet(cardId);
}

window.toggleAltArtInSheet = function (currentCardId) {
  const baseId = String(currentCardId || readerCardId || "").split("_")[0];
  const variants = getReaderVariantIds(baseId);
  if (variants.length < 2) return;
  const currentIndex = variants.indexOf(currentCardId || readerCardId);
  const nextId = variants[(currentIndex + 1) % variants.length];
  openBottomSheet(nextId);
};

window.toggleBookmarkFromSheet = function (cardId) {
  const savedCardIds = new Set(getDeck().map((c) => c.card_id));
  if (savedCardIds.has(cardId)) {
    removeCardFromDeckByCardId(cardId);
  } else {
    window.handleAddClick(cardId);
  }
  if (readerCardId === cardId) updateReaderBookmarkButton();
};

/* ── ABOUT MODAL LOGIC ── */
window.openAboutModal = function () { window.showOverlayModal("about-overlay"); };
window.closeAboutModal = function () { window.closeOverlayModal("about-overlay"); };

// BOOKMARKS GRID RENDERING
function renderDeck() {
  const deckContainer = document.getElementById("current-deck");
  const countDisplay = document.getElementById("deck-count");
  const deck = getDeck();
  if (countDisplay) countDisplay.innerText = deck.length;

  if (deck.length === 0) {
    deckContainer.innerHTML = `<div class="empty-state">You haven't bookmarked any cards yet. Search below and tap the star icon!</div>`;
    return;
  }

  let htmlBuilder = "";
  deck.forEach((card) => {
    htmlBuilder += buildCardHtml(card, true); // 👉 Uses the helper
  });
  deckContainer.innerHTML = htmlBuilder;

  const targetDeckUnrevealed = deckContainer.querySelectorAll(
    ".card-item:not(.fade-in)",
  );
  targetDeckUnrevealed.forEach((card, index) => {
    setTimeout(() => {
      card.classList.add("fade-in");
    }, index * 25);
  });
}

window.exportDecklist = function () {
  const deck = getDeck();
  if (deck.length === 0) return;
  let exportText = "My Bookmarked Cards:\n\n";
  deck.forEach((card) => {
    const level = card.bloom_level ? `[${card.bloom_level}] ` : "";
    const { skillText, artsText, isLimited } = formatSkillText(card);
    exportText += `Code: ${card.card_id}\nName: ${level}${card.card_name}\n`;
    if (
      skillText !== "None" &&
      skillText !== "No skills listed." &&
      skillText.trim() !== ""
    ) {
      let limitedLabel = isLimited ? "[LIMITED] " : "";
      exportText += `Skill:\n${limitedLabel}${skillText.replace(/<br>/g, "\n")}\n`;
    }
    if (artsText !== "-" && artsText !== "")
      exportText += `Arts:\n${artsText.replace("Arts:", "").trim().replace(/<br>/g, "\n")}\n`;
    exportText += `\n`;
  });

  navigator.clipboard.writeText(exportText.trim()).then(() => {
    // Visual Feedback
    const copyBtn = document.getElementById("btn-copy-deck");
    if (copyBtn) {
      const originalHTML = copyBtn.innerHTML;
      copyBtn.innerHTML = `<i class="ti ti-check"></i> <span>Copied!</span>`;
      copyBtn.style.color = "var(--brand-main)";
      copyBtn.style.borderColor = "var(--brand-main)";
      setTimeout(() => {
        copyBtn.innerHTML = originalHTML;
        copyBtn.style.color = "";
        copyBtn.style.borderColor = "";
      }, 2000);
    }
  });
};

window.clearAllBookmarks = function () {
  if (confirm("Are you sure you want to remove ALL bookmarked cards?"))
    saveDeck([]);
};

let searchTimeout;
const searchInput = document.getElementById("search-db-input");
const searchClearBtn = document.getElementById("search-clear");

function clearSearchNow({ focus = false, render = true } = {}) {
  clearTimeout(searchTimeout);
  currentSearchQuery = "";
  if (searchInput) searchInput.value = "";
  updateSearchClearState();
  if (render) renderCardPool("");
  if (focus) searchInput?.focus({ preventScroll: true });
}

if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    updateSearchClearState();
    const value = e.target.value;
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      renderCardPool(value);
    }, 120);
  });
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && searchInput.value) {
      e.preventDefault();
      e.stopPropagation();
      clearSearchNow({ focus: true });
    }
  });
}

if (searchClearBtn) {
  searchClearBtn.addEventListener("click", () => {
    clearSearchNow({ focus: true });
  });
}

window.handleAddClick = function (cardId) {
  const cardToCopy = masterCardPool.find((c) => c.card_id === cardId);
  if (cardToCopy) addCardToDeck(cardToCopy);
};

/* ── GLOBAL KEYS + HISTORY BACK FOR OVERLAYS ── */
document.addEventListener("keydown", (e) => {
  const sheet = document.getElementById("mobile-bottom-sheet");
  const readerOpen = Boolean(sheet?.classList.contains("open"));
  if (e.key === "Escape") {
    if (isFilterPanelOpen()) {
      e.preventDefault();
      closeFilterPanel();
      return;
    }
    if (readerOpen) {
      e.preventDefault();
      closeBottomSheet();
    }
    return;
  }
  if (!readerOpen || e.altKey || e.ctrlKey || e.metaKey) return;
  const target = e.target;
  if (target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    window.readerPrev();
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    window.readerNext();
  }
});

window.addEventListener("popstate", () => {
  const sheet = document.getElementById("mobile-bottom-sheet");
  if (sheet?.classList.contains("open")) {
    readerHistoryActive = false;
    closeBottomSheet(true);
  }
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 1199 && isFilterPanelOpen()) {
    closeFilterPanel();
  }
});

initializeDatabase();
renderDeck();

/* ── VISITOR COUNTER (counterapi.dev retired — endpoint returns 410) ── */
function updateVisitorCounter() {
  const counterEl = document.getElementById("visitor-count");
  if (counterEl?.parentElement) {
    counterEl.parentElement.style.display = "none";
  }
}

updateVisitorCounter();

window.toggleMobileFullView = function (btn) {
  const panel = btn?.closest(".panel-col");
  if (!panel) return;
  const isOpen = panel.classList.toggle("mobile-full-view");
  const icon = btn?.querySelector("i");
  if (icon) icon.className = isOpen ? "ti ti-arrows-minimize" : "ti ti-arrows-maximize";
  btn?.setAttribute("aria-label", isOpen ? "Exit full view" : "Full view");
  btn?.setAttribute("title", isOpen ? "Exit full view" : "Full view");
  document.body.style.overflow = document.querySelector(".panel-col.mobile-full-view") ? "hidden" : "";
};

window.addEventListener("resize", () => {
  if (window.innerWidth > 1024) {
    document.querySelectorAll(".panel-col.mobile-full-view").forEach((panel) => {
      panel.classList.remove("mobile-full-view");
      const btn = panel.querySelector(".btn-mobile-fullview");
      if (btn) {
        const icon = btn.querySelector("i");
        if (icon) icon.className = "ti ti-arrows-maximize";
        btn.setAttribute("aria-label", "Full view");
        btn.setAttribute("title", "Full view");
      }
    });
    if (!document.querySelector(".panel-col.mobile-full-view")) document.body.style.overflow = "";
  }
});

// ── LAYOUT TOGGLE LOGIC ──
window.toggleLayout = function (mode) {
  const mainPanel = document.querySelector(".main-panel");
  const bookmarkGrid = document.getElementById("current-deck"); // The bookmarks container

  // 1. Remove both layout classes to reset to the default split view
  mainPanel.classList.remove("layout-left-full", "layout-right-full");

  // 2. Always safely reset the Bookmarks back to List View by default
  if (bookmarkGrid) {
    bookmarkGrid.classList.add("list-view");
  }

  // 3. Apply the requested full-screen class
  if (mode === "left") {
    mainPanel.classList.add("layout-left-full");

    // 👉 NEW: Remove the list-view class so the Bookmarks become a Grid!
    if (bookmarkGrid) {
      bookmarkGrid.classList.remove("list-view");
    }
  } else if (mode === "right") {
    mainPanel.classList.add("layout-right-full");
  }
};

// Expose functions referenced by inline HTML/onclick handlers.
// (Module scope is not global, so these must be attached explicitly.)
window.tapToggle = tapToggle;
window.addCardToDeck = addCardToDeck;
window.closeBottomSheet = closeBottomSheet;
