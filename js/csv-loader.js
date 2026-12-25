/**
 * CSV Loader - Shared module for parsing and loading CSV card data
 * Used by: index.js, card-library.js, deckbuilder.js, quiz.js, tournaments.js, daily.html
 */

import { handleCardImageError, getCardImageCandidates } from "./utils.js?v=1.11.10";

export { handleCardImageError, getCardImageCandidates };

export const csvFilesToLoad = [
  "data/PR_Birthday Cards.csv",
  "data/Promo Art 2024-2025.csv",
  "data/Promo Art 2026.csv",
  "data/Promo Art 2027.csv",
  "data/hBP01.csv",
  "data/hBP02.csv",
  "data/hBP03.csv",
  "data/hBP04.csv",
  "data/hBP05.csv",
  "data/hBP06.csv",
  "data/hBP07.csv",
  "data/hBP08.csv",
  "data/hBP09.csv",
  "data/hBP10.csv",
  "data/hEB01.csv",
  "data/hSD.csv",
];

/**
 * Parse CSV text into rows, handling quoted fields and escaped quotes
 */
export function parseCSV(text) {
  let result = [];
  let row = [];
  let inQuotes = false;
  let val = "";
  for (let i = 0; i < text.length; i++) {
    let char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          val += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        val += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(val.trim());
        val = "";
      } else if (char === "\n" || char === "\r") {
        row.push(val.trim());
        result.push(row);
        row = [];
        val = "";
        if (char === "\r" && i + 1 < text.length && text[i + 1] === "\n") i++;
      } else {
        val += char;
      }
    }
  }
  if (val !== "" || row.length > 0) {
    row.push(val.trim());
    result.push(row);
  }
  return result;
}

/**
 * Load and parse all CSV files, returning combined card database
 * @param {object} options - Optional configuration
 * @param {string[]} options.files - Custom CSV files to load (defaults to csvFilesToLoad)
 * @param {boolean} options.includeColor - Whether to include color column
 * @returns {Promise<Array>} Array of card objects
 */
export async function loadCardDatabase(options = {}) {
  const files = options.files || csvFilesToLoad;
  const includeColor = options.includeColor || false;
  let combinedDatabase = [];
  const cardById = new Map();

  // Fetch all files at once instead of one per round trip: the 11 sets used to
  // serialize behind each other, which is what kept the landing-page stats at
  // "0" for seconds on a slow connection. Parsing stays in file order so the
  // de-dupe below behaves exactly as before.
  const texts = await Promise.all(
    files.map(async (fileName) => {
      try {
        const response = await fetch(fileName);
        if (!response.ok) return null;
        const text = await response.text();
        if (
          text.trim().toLowerCase().startsWith("<!doctype html") ||
          text.trim().toLowerCase().startsWith("<html")
        )
          return null;
        return text;
      } catch (error) {
        console.warn(`Skipping ${fileName}:`, error);
        return null;
      }
    }),
  );

  for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
    try {
      const text = texts[fileIndex];
      if (!text) continue;
      const rows = parseCSV(text);
      if (rows.length < 2) continue;

      const sourceSet = String(files[fileIndex] || "")
        .split(/[\\/]/)
        .pop()
        .replace(/\.csv$/i, "");

      const headers = rows[0].map((h) =>
        h.replace(/"/g, "").trim().toLowerCase(),
      );
      let typeIdx = 3,
        hpIdx = 6,
        tagsIdx = -1,
        textIdx = 8,
        colorIdx = -1;
      for (let i = 0; i < headers.length; i++) {
        if (headers[i].includes("type")) typeIdx = i;
        if (headers[i].includes("life") || headers[i].includes("hp")) hpIdx = i;
        if (headers[i].includes("tag")) tagsIdx = i;
        if (headers[i].includes("text")) textIdx = i;
        if (headers[i].includes("color")) colorIdx = i;
      }

      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        if (cols.length < 3) continue;

        const setCode = cols[0];
        const nameRaw = cols[1];
        if (!setCode || !nameRaw || setCode.toLowerCase().includes("setcode"))
          continue;

        const finalCardId = setCode.trim();
        const existingCard = cardById.get(finalCardId);
        if (existingCard) {
          if (sourceSet && !existingCard.source_sets.includes(sourceSet)) {
            existingCard.source_sets.push(sourceSet);
          }
          continue;
        }

        let cardName = nameRaw;
        const match = nameRaw.match(/\((.*?)\)/);
        if (match) cardName = match[1].trim();

        const typeRaw = cols[typeIdx] || "";
        let cardType = "Unknown";
        let bloomLevel = null;

        if (typeRaw.toLowerCase().includes("holomem")) {
          if (typeRaw.includes("Oshi")) cardType = "Oshi";
          else {
            cardType = "Holomem";
            if (typeRaw.includes("Debut")) bloomLevel = "Debut";
            if (typeRaw.includes("1st")) bloomLevel = "1st";
            if (typeRaw.includes("2nd")) bloomLevel = "2nd";
            if (typeRaw.includes("Spot")) bloomLevel = "Spot";
            if (typeRaw.includes("Buzz")) bloomLevel = "Buzz";
            if (typeRaw.includes("PC")) bloomLevel = "PC";
          }
        } else if (typeRaw.includes("Support")) cardType = "Support";
        else if (typeRaw.includes("Cheer")) cardType = "Cheer";

        const hpRaw = cols[hpIdx];
        let hp = hpRaw ? parseInt(hpRaw.replace(/,/g, "")) : null;

        let rawSkills = cols[textIdx] || "None";
        let rawTags = tagsIdx !== -1 ? cols[tagsIdx] || "" : "";
        let finalSkillsText = rawTags ? `${rawTags} | ${rawSkills}` : rawSkills;

        const card = {
          card_name: cardName,
          card_type: cardType,
          bloom_level: bloomLevel,
          card_id: finalCardId,
          hp: isNaN(hp) ? null : hp,
          skills_text: finalSkillsText,
          thumbnail: null,
          raw_type: typeRaw.toLowerCase(),
          source_sets: sourceSet ? [sourceSet] : [],
        };

        if (includeColor && colorIdx !== -1) {
          card.card_color = (cols[colorIdx] || "").toLowerCase();
        }

        combinedDatabase.push(card);
        cardById.set(finalCardId, card);
      }
    } catch (error) {
      console.warn(`[CSV Loader] Failed to load or parse ${fileName}:`, error);
    }
  }

  // Build variant mapping dictionary (base IDs grouped case-insensitively)
  window.cardVariants = {};
  combinedDatabase.forEach((c) => {
    const baseId = c.card_id.split("_")[0].toLowerCase();
    if (!window.cardVariants[baseId]) window.cardVariants[baseId] = [];
    window.cardVariants[baseId].push(c.card_id);
  });
  Object.values(window.cardVariants).forEach((ids) => {
    ids.sort(
      (a, b) =>
        Number(a.includes("_")) - Number(b.includes("_")) ||
        a.localeCompare(b),
    );
  });

  // Sort database by Card ID order
  combinedDatabase.sort((a, b) => a.card_id.localeCompare(b.card_id));

  return combinedDatabase;
}

/**
 * Synergy dictionary for team/group filtering
 */
export const synergyDictionary = {
  holox: ["la+", "lui", "koyori", "chloe", "iroha", "holox"],
  myth: ["calliope", "kiara", "ina'nis", "gura", "amelia", "myth"],
  promise: ["fauna", "kronii", "mumei", "baelz", "irys", "promise"],
  advent: [
    "shiori",
    "bijou",
    "nerissa",
    "fuwawa",
    "mococo",
    "fuwamoco",
    "advent",
  ],
  justice: ["elizabeth", "gigi", "cecilia", "raora", "justice"],
  gamers: ["fubuki", "mio", "okayu", "korone", "gamers"],
  fantasy: ["pekora", "flare", "noel", "marine", "fantasy"],
  "gen 0": ["sora", "robocosan", "azki", "miko", "suisei"],
  "gen 1": ["mel", "fubuki", "matsuri", "aki", "haato"],
  "gen 2": ["aqua", "shion", "ayame", "choco", "subaru"],
};

/**
 * Get synergy terms for a search query
 * @param {string} query - Search query
 * @returns {string[]} Array of synergy terms
 */
export function getSynergyTerms(query) {
  const lowerQuery = query.toLowerCase().trim();
  for (const member in synergyDictionary) {
    if (member.includes(lowerQuery) || lowerQuery.includes(member)) {
      return synergyDictionary[member];
    }
  }
  return [lowerQuery];
}

/**
 * Get CSS class for card type
 * @param {string} type - Card type (Oshi, Holomem, Support, Cheer)
 * @returns {string} CSS class name
 */
export function getTypeClass(type) {
  if (type === "Oshi") return "oshi";
  if (type === "Holomem") return "member";
  if (type === "Support") return "support";
  if (type === "Cheer") return "cheer";
  return "support";
}

/**
 * Get Tabler icon class for card type
 * @param {string} type - Card type
 * @returns {string} Icon class name
 */
export function getIconClass(type) {
  if (type === "Oshi") return "ti ti-star";
  if (type === "Holomem") return "ti ti-device-gamepad-2";
  if (type === "Support") return "ti ti-bolt";
  if (type === "Cheer") return "ti ti-heart";
  return "ti ti-cards";
}

/**
 * Get color CSS variable for card type
 * @param {string} type - Card type
 * @returns {string} CSS color variable
 */
export function getTypeColor(type) {
  if (type === "Oshi") return "var(--holo-rose)";
  if (type === "Holomem") return "var(--holo-blue)";
  if (type === "Support") return "var(--holo-teal)";
  if (type === "Cheer") return "var(--holo-orange)";
  return "var(--border-dim)";
}

/**
 * Escape HTML special characters
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
export function escapeHtml(str) {
  if (str == null) return "";
  return String(str).replace(/[&<>'"]/g, (match) => {
    const escapeMap = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };
    return escapeMap[match];
  });
}

/**
 * SVG Fallback for missing low-res images
 */
export const fallbackImage =
  "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 240 336%22%3E%3Crect width=%22240%22 height=%22336%22 fill=%22%2315202B%22 rx=%2212%22/%3E%3Crect x=%2210%22 y=%2210%22 width=%22220%22 height=%22316%22 fill=%22none%22 stroke=%22%2341C3E3%22 stroke-width=%222%22 stroke-dasharray=%226 6%22 rx=%228%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-family=%22sans-serif%22 font-size=%2228%22 font-weight=%22bold%22 fill=%22%2341C3E3%22 opacity=%220.3%22%3EhOCG%3C/text%3E%3C/svg%3E";

/**
 * Get image path for a card
 * @param {string} cardId - Card ID (e.g., "hBP01-001")
 * @returns {string} Image path
 */
export function getImagePath(cardId) {
  const setPrefix = cardId.split("-")[0];
  return `images/${setPrefix}/${cardId}.webp`;
}

/* ── SET REGISTRY ──
 * Sets are derived from the loaded card pool instead of a hand-written list,
 * so dropping in a new booster CSV is enough to make it show up in the
 * landing carousel, the library filter and the feature tags.
 * Card ids are messy: "hBP09-001" -> "HBP09", "hSD03-005" -> "HSD".
 */
const SET_FAMILY_STYLES = {
  HBP: { color: "#7dd3fc", icon: "ti ti-flower" },
  HEB: { color: "#fca5a5", icon: "ti ti-gift" },
  HSD: { color: "#fdba74", icon: "ti ti-box" },
  HY: { color: "#c4b5fd", icon: "ti ti-calendar-event" },
  HPR: { color: "#86efac", icon: "ti ti-sparkles" },
  HBD: { color: "#f9a8d4", icon: "ti ti-cake" },
};

// Release slots that break the "higher volume = newer" pattern.
// hEB01 shipped after Bloom Vol.8 and before Bloom Vol.9.
const SET_RELEASE_SLOTS = { HEB01: 185 };

/** Collapse a card id into its set code ("hSD03-005_SR" -> "HSD"). */
export function normalizeSetPrefix(cardId) {
  if (!cardId) return null;
  const prefix = cardId.split("-")[0].toUpperCase();
  if (/^HSD\d+$/.test(prefix)) return "HSD";
  if (/^HY\d+$/.test(prefix)) return "HY";
  return prefix;
}

/** Numeric release key; higher is newer. */
export function setSortKey(setId) {
  const code = String(setId || "").toUpperCase();
  if (SET_RELEASE_SLOTS[code] != null) return SET_RELEASE_SLOTS[code];
  const match = code.match(/^([A-Z]+)(\d+)$/);

  // Requested release-family order (oldest -> newest):
  // HBD -> HSD -> hY -> HPR -> HBP/HEB...
  if (!match) {
    if (code === "HBD") return 10;
    if (code === "HSD") return 20;
    if (code === "HY") return 30;
    if (code === "HPR") return 40;
    return 0;
  }

  const family = match[1];
  const num = Number(match[2]);
  if (family === "HBD") return 10 + num;
  if (family === "HSD") return 20 + num;
  if (family === "HY") return 30 + num;
  if (family === "HPR") return 40 + num;
  if (family === "HBP") return 100 + num * 10;
  if (family === "HEB") return 100 + num * 10 + 5;
  return 100 + num * 10;
}

/** Human label for a set code, e.g. "HBP09" -> "Bloom Vol.9". */
export function setLabel(setId) {
  const code = String(setId || "").toUpperCase();
  const match = code.match(/^([A-Z]+)(\d+)$/);
  if (!match) {
    if (code === "HSD") return "Starter Decks";
    if (code === "HY") return "Year Promos";
    if (code === "HPR") return "Promo Cards";
    if (code === "HBD") return "Birthday Cards";
    return code;
  }
  const num = Number(match[2]);
  if (match[1] === "HBP") return `Bloom Vol.${num}`;
  if (match[1] === "HEB") return `Extra Booster ${num}`;
  if (match[1] === "HBD") return `Birthday ${String(num).padStart(2, "0")}`;
  return code;
}

/** Accent colour + icon for a set code. */
export function setStyle(setId) {
  const code = String(setId || "").toUpperCase();
  const family = code.replace(/\d+$/, "");
  return SET_FAMILY_STYLES[family] || { color: "#0097b2", icon: "ti ti-database" };
}

/** Value used by the library's #set-select (matched with startsWith). */
export function setLibraryValue(setId) {
  const code = String(setId || "");
  return code.charAt(0).toLowerCase() + code.slice(1); // "HBP09" -> "hBP09"
}

/** Unique set codes present in a card pool. */
export function collectSetCodes(cards) {
  const codes = new Set();
  (cards || []).forEach((card) => {
    const code = normalizeSetPrefix(card.card_id || "");
    if (code) codes.add(code);
  });
  return Array.from(codes);
}

/** Set codes, newest release first. */
export function sortSetsNewestFirst(codes) {
  return [...(codes || [])].sort((a, b) => {
    const diff = setSortKey(b) - setSortKey(a);
    return diff !== 0 ? diff : String(b).localeCompare(String(a));
  });
}

/** Extract the Oshi card ID from a deck code ("<oshiId>|<main>|<cheer>"). */
export function decodeDeckCodeOshiId(deckCode) {
  if (!deckCode) return null;
  try {
    const first = String(atob(String(deckCode).trim()))
      .split("|")[0]
      .trim();
    const oshiId = first.split(",")[0].split(":")[0].trim();
    return oshiId || null;
  } catch {
    return null;
  }
}

/**
 * Resolve the Oshi card for a deck or tournament entry.
 * Deck codes carry the exact printing's card ID, so they win when present.
 * Without one, name matching prefers the newest set, then the base printing
 * over alternate-art suffixes ("_OUR", "_SEC", ...).
 */
export function resolveOshiCard(cards, deckName, deckCode) {
  const oshiCards = (cards || []).filter(
    (c) => (c.card_type || "").toLowerCase() === "oshi",
  );

  const oshiId = decodeDeckCodeOshiId(deckCode);
  if (oshiId) {
    const fromCode = oshiCards.find(
      (c) => String(c.card_id || "").toLowerCase() === oshiId.toLowerCase(),
    );
    if (fromCode) return fromCode;
  }

  if (!deckName) return null;
  const q = String(deckName).toLowerCase().trim();
  if (!q) return null;
  const byName = (c) => String(c.card_name || "").toLowerCase();

  let matches = oshiCards.filter((c) => byName(c) === q);
  if (!matches.length) {
    matches = oshiCards.filter(
      (c) => byName(c).includes(q) || q.includes(byName(c)),
    );
  }
  if (!matches.length) {
    // Token fallback for deck names like "Koyori Summer" -> Hakui Koyori.
    const tokens = q.split(/\s+/).filter(Boolean);
    let bestScore = 0;
    for (const card of oshiCards) {
      const name = byName(card);
      const score = tokens.reduce(
        (sum, tok) => sum + (name.includes(tok) ? 1 : 0),
        0,
      );
      if (score > bestScore) {
        bestScore = score;
        matches = [card];
      } else if (score > 0 && score === bestScore) {
        matches.push(card);
      }
    }
  }
  if (!matches.length) return null;

  const rank = (c) => {
    const id = String(c.card_id || "");
    const setKey = setSortKey(normalizeSetPrefix(id));
    const isBase = id.includes("_") ? 0 : 1;
    const cardNum = parseInt(id.split("-")[1], 10) || 0;
    return [setKey, isBase, cardNum];
  };
  matches.sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] !== rb[i]) return rb[i] - ra[i];
    }
    return String(a.card_id).localeCompare(String(b.card_id));
  });
  return matches[0] || null;
}
