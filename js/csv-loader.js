/**
 * CSV Loader - Shared module for parsing and loading CSV card data
 * Used by: index.js, card-library.js, deckbuilder.js, quiz.js, tournaments.js, daily.html
 */

export const csvFilesToLoad = [
  "data/hBP01.csv",
  "data/hBP02.csv",
  "data/hBP03.csv",
  "data/hBP04.csv",
  "data/hBP05.csv",
  "data/hBP06.csv",
  "data/hBP07.csv",
  "data/hBP08.csv",
  "data/hBP09.csv",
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
  let seenIds = new Set();

  for (const fileName of files) {
    try {
      const response = await fetch(fileName);
      if (!response.ok) continue;
      const text = await response.text();
      if (
        text.trim().toLowerCase().startsWith("<!doctype html") ||
        text.trim().toLowerCase().startsWith("<html")
      )
        continue;

      const rows = parseCSV(text);
      if (rows.length < 2) continue;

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
        if (seenIds.has(finalCardId)) continue;
        seenIds.add(finalCardId);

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
        };

        if (includeColor && colorIdx !== -1) {
          card.card_color = (cols[colorIdx] || "").toLowerCase();
        }

        combinedDatabase.push(card);
      }
    } catch (error) {
      console.warn(`[CSV Loader] Failed to load or parse ${fileName}:`, error);
    }
  }

  // Build variant mapping dictionary
  window.cardVariants = {};
  combinedDatabase.forEach((c) => {
    let baseId = c.card_id.split("_")[0];
    if (!window.cardVariants[baseId]) window.cardVariants[baseId] = [];
    window.cardVariants[baseId].push(c.card_id);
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
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 336'%3E%3Crect width='240' height='336' fill='%2315202B' rx='12'/%3E%3Crect x='10' y='10' width='220' height='316' fill='none' stroke='%2341C3E3' stroke-width='2' stroke-dasharray='6 6' rx='8'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='28' font-weight='bold' fill='%2341C3E3' opacity='0.3'%3EhOCG%3C/text%3E%3C/svg%3E";

/**
 * Get image path for a card
 * @param {string} cardId - Card ID (e.g., "hBP01-001")
 * @returns {string} Image path
 */
export function getImagePath(cardId) {
  const setPrefix = cardId.split("-")[0];
  return `images/${setPrefix}/${cardId}.webp`;
}
