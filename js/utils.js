/**
 * Utility functions - Shared helpers
 */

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
 * Card image fallback helper.
 * Tries promo variants when a base card image path is missing (for example
 * "hBD24-001.webp" -> "hBD24-001_P.webp" -> "hBD24-001_P_02.webp"), then
 * falls back to the generated SVG placeholder.
 */
const CARD_IMAGE_FALLBACK_SUFFIXES = ["", "_P", "_P_01", "_P_02"];

export function getCardImageCandidates(cardId) {
  const raw = String(cardId || "").trim();
  if (!raw) return [];
  const setPrefix = raw.split("-")[0];
  const suffixList = raw.includes("_") ? [""] : CARD_IMAGE_FALLBACK_SUFFIXES;
  return suffixList.map((suffix) => `images/${setPrefix}/${raw}${suffix}.webp`);
}

export function handleCardImageError(img) {
  if (!img) return;
  const rawSrc = img.getAttribute("src") || "";
  if (rawSrc.startsWith("data:image/svg+xml")) {
    img.onerror = null;
    return;
  }
  const normalizedSrc = rawSrc
    .replace(/^https?:\/\/[^/]+/i, "")
    .replace(/^\.\//, "");
  let cardId = img.dataset.cardId || "";
  if (!cardId) {
    const match = normalizedSrc.match(/images\/[^/]+\/([^/?#]+)\.webp(?:[?#]|$)/i);
    if (match) cardId = decodeURIComponent(match[1]);
  }
  const candidates = getCardImageCandidates(cardId);
  const currentIndex = candidates.findIndex((candidate) => candidate === normalizedSrc);
  const nextSrc =
    currentIndex >= 0
      ? candidates[currentIndex + 1]
      : candidates.length > 1
        ? candidates[1]
        : null;
  if (nextSrc) {
    img.src = nextSrc;
    return;
  }
  img.onerror = null;
  img.src = fallbackImage;
}

if (typeof window !== "undefined") {
  window.handleCardImageError = handleCardImageError;
  window.getCardImageCandidates = getCardImageCandidates;
}
